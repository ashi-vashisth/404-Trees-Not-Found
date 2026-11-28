"""FastAPI entry point for live scans, offline replay and photo checks."""

import asyncio
import base64
import json
import logging
import os
from dataclasses import dataclass, field
from typing import Literal
from uuid import uuid4

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, Field

from .cache import CACHE, cache_at_click, read_cache, replay_cache, save_cache, spots_file
from .scan import REPO_ROOT, scan_events, settings
from .street import Street, resolve_street

app = FastAPI()
app.add_middleware(
    CORSMiddleware, allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST"], allow_headers=["*"],
)
app.mount("/data/cache/images", StaticFiles(directory=CACHE / "images", check_dir=False),
          name="future_images")
logger = logging.getLogger(__name__)


class ScanRequest(BaseModel):
    lng: float = Field(ge=-180, le=180)
    lat: float = Field(gt=-90, lt=90)
    maxLengthM: float = Field(default=800, gt=0, le=800)


@dataclass
class Scan:
    events: list[dict] = field(default_factory=list)
    changed: asyncio.Event = field(default_factory=asyncio.Event)
    finished: bool = False
    task: asyncio.Task | None = None

    def append(self, event: dict) -> None:
        self.events.append(event)
        self.changed.set()


scans: dict[str, Scan] = {}


async def run_scan(scan: Scan, street: Street) -> None:
    spots = []
    failed = False
    try:
        async for event in scan_events(street, *settings()):
            scan.append(event)
            if event["type"] == "spot":
                spots.append(event["spot"])
            elif event["type"] == "error":
                failed = True
        file = spots_file(street, spots)
        scan.append({"type": "done", "file": file})
        await asyncio.sleep(0)
        if not failed:
            await asyncio.to_thread(save_cache, street, file)
    except Exception:
        logger.warning("Scan failed for street %s", street.id)
        scan.append({"type": "error", "message": "Street scan or cache write failed"})
    finally:
        scan.finished = True
        scan.changed.set()


@app.post("/scan")
async def start_scan(request: ScanRequest) -> dict:
    scan = Scan()
    scan_id = uuid4().hex
    cached = False
    if os.getenv("MOCK") == "1":
        events = [json.loads(line) for line in (REPO_ROOT / "data/mock/events.jsonl").read_text().splitlines()]
        file = events[-1]["file"]
        points = [
            (sample["lng"], sample["lat"])
            for event in events if event["type"] in {"spot", "no_photo"}
            for sample in (event.get("spot", event),)
        ]
        street = Street(file["streetId"], file["streetName"], points, points)
        total = events[0]["total"]
        scan.events = events
        scan.finished = True
    else:
        match = await asyncio.to_thread(cache_at_click, request.lng, request.lat)
        if match is None:
            try:
                async with httpx.AsyncClient(timeout=8) as http, asyncio.timeout(8):
                    street = await resolve_street(http, request.lng, request.lat, request.maxLengthM)
            except (RuntimeError, ValueError, TimeoutError):
                # The contract has no unresolved-street variant. Keep the SSE endpoint
                # usable and use an empty identifier and degenerate line for this case.
                click = (request.lng, request.lat)
                street = Street("", "", (click, click), ())
                scan.append({"type": "error", "message": "Could not resolve a street for this click"})
                scan.finished = True
            path = CACHE / f"{street.id}.json"
            if street.id and path.is_file():
                match = await asyncio.to_thread(read_cache, path)
        if match is not None:
            street, file = match
            cached = True
            scan.events = list(replay_cache(street, file))
            scan.finished = True
        elif not scan.finished:
            scan.task = asyncio.create_task(run_scan(scan, street))
        total = len(street.samples)
    scans[scan_id] = scan
    return {
        "scanId": scan_id, "streetId": street.id, "streetName": street.name,
        "line": {"type": "LineString", "coordinates": street.line},
        "totalPoints": total, "cached": cached,
    }


@app.get("/scan/{scan_id}/events")
async def stream_scan(scan_id: str) -> StreamingResponse:
    scan = scans.get(scan_id)
    if scan is None:
        raise HTTPException(404, "Unknown scanId")

    async def events():
        offset = 0
        while True:
            while offset < len(scan.events):
                event = scan.events[offset]
                offset += 1
                yield f"event: {event['type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
            if scan.finished:
                return
            scan.changed.clear()
            await scan.changed.wait()

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


class SurvivalVerdict(BaseModel, extra="forbid", strict=True):
    verdict: Literal["alive", "stressed", "dead", "unclear"]
    advice: str = Field(min_length=1, max_length=500)
    confidence: float = Field(ge=0, le=1)


class SurvivalCheck(SurvivalVerdict):
    spotId: str


@app.post("/survival", response_model=SurvivalCheck)
async def survival(photo: UploadFile = File(), spotId: str = Form(min_length=1)) -> dict:
    if photo.content_type not in {"image/jpeg", "image/png", "image/webp", "image/gif"}:
        raise HTTPException(415, "Upload a JPEG, PNG, WebP or GIF image")
    max_bytes = 10 * 1024 * 1024
    image = await photo.read(max_bytes + 1)
    if not image or len(image) > max_bytes:
        raise HTTPException(400, "Upload a nonempty photo up to 10 MiB")
    if os.getenv("MOCK") == "1":
        return {"spotId": spotId, "verdict": "unclear",
                "advice": "Mock mode has no photo assessment.", "confidence": 0.0}
    try:
        model, key = settings("OPENAI_MODEL", "OPENAI_API_KEY")
    except RuntimeError:
        raise HTTPException(503, "Vision model credentials are missing") from None

    encoded = base64.b64encode(image).decode("ascii")
    content = [
        {"type": "text", "text": "Assess the visible tree. Return JSON only with verdict "
         "(alive, stressed, dead, or unclear), short advice, and confidence (0 to 1). "
         "Use unclear when the photo is insufficient."},
        {"type": "image_url", "image_url": {"url": f"data:{photo.content_type};base64,{encoded}"}},
    ]
    try:
        async with asyncio.timeout(9):
            async with AsyncOpenAI(api_key=key, max_retries=0) as ai:
                for _ in range(2):
                    try:
                        result = await ai.chat.completions.create(
                            model=model, messages=[{"role": "user", "content": content}],
                            response_format={"type": "json_object"}, timeout=4.3,
                        )
                        verdict = SurvivalVerdict.model_validate_json(result.choices[0].message.content or "")
                        return {"spotId": spotId, **verdict.model_dump()}
                    except (OpenAIError, ValueError, IndexError):
                        continue
    except TimeoutError:
        raise HTTPException(504, "Vision model timed out") from None
    raise HTTPException(502, "Vision model did not return a valid survival check")
