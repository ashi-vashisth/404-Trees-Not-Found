"""Serve the site survey reviewer alongside the existing street API."""

import asyncio
import base64
import json
import math
from collections import Counter
from io import BytesIO
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import File, HTTPException, UploadFile
from PIL import Image, ImageOps
from web.examples.inspect_tree import analyze_frame
from openai import (APIConnectionError, APITimeoutError, AsyncOpenAI, AuthenticationError,
                    NotFoundError, OpenAIError, PermissionDeniedError, RateLimitError)
from pydantic import BaseModel, Field, StringConstraints, model_validator

from dotenv import dotenv_values

from pipeline.api import SurvivalVerdict, app
from pipeline.scan import REPO_ROOT

SITES = Path(__file__).parent / "src/flight/sites"
Row = Annotated[str, StringConstraints(pattern=r"^[CB?]{40}$", min_length=40, max_length=40)]


class Planting(BaseModel):
    row: int = Field(ge=0, lt=25)
    col: int = Field(ge=0, lt=40)


class Survey(BaseModel):
    site: Literal["R01", "R02", "R03", "R04", "C"]
    center: tuple[Annotated[float, Field(ge=-180, le=180)], Annotated[float, Field(gt=-85.0511, lt=85.0511)]] | None = None
    rows: list[Row] = Field(min_length=25, max_length=25)
    planting: list[Planting] = Field(max_length=1000)


    @model_validator(mode="after")
    def require_custom_center(self):
        if self.site == "C" and self.center is None:
            raise ValueError("Custom surveys require a longitude and latitude.")
        return self


class Advice(BaseModel):
    # Aerial concerns are provisional. Cell occupancy is calculated below.
    aerial_concern: Literal["none", "possible obstruction", "unclear boundary"]
    field_check: Literal["clearance", "boundary", "soil", "access"]


FIELD_CHECKS = {
    "clearance": "Measure planting clearance and locate utilities before marking tree pits.",
    "boundary": "Confirm the survey boundary and permission to plant with the land manager.",
    "soil": "Check soil depth, drainage and compaction at the proposed planting positions.",
    "access": "Walk the site and confirm that planting would keep paths and entrances clear.",
}


def grid_assessment(survey):
    occupied = Counter(survey.rows[p.row][p.col] for p in survey.planting)
    if not survey.planting:
        return "No planting proposed", "The survey contains no proposed planting positions."
    if occupied["B"] or occupied["?"]:
        return "Revisit the plan", (
            f'Of {len(survey.planting)} proposed positions, {occupied["C"]} fall on candidate '
            f'ground, {occupied["B"]} on blocked cells and {occupied["?"]} on uncertain cells.'
        )
    return "Verify planting locations", (
        f'Every proposed position falls on mapped candidate ground ({occupied["C"]} of {len(survey.planting)}).'
    )


async def aerial_image(center):
    lng, lat = center
    dx = 80 / (111320 * math.cos(math.radians(lat)))
    dy = 50 / 110574
    params = dict(bbox=f"{lng-dx:.6f},{lat-dy:.6f},{lng+dx:.6f},{lat+dy:.6f}", bboxSR=4326,
                  imageSR=3857, size="512,320", format="jpg", f="image")
    endpoint = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export"
    try:
        async with httpx.AsyncClient(timeout=5) as http:
            response = await http.get(endpoint, params=params)
            response.raise_for_status()
            if response.headers.get("content-type", "").startswith("image/jpeg") and response.content.startswith(b"\xff\xd8"):
                return "data:image/jpeg;base64," + base64.b64encode(response.content).decode()
    except httpx.HTTPError:
        pass
    return None


@app.post("/vision/frame")
async def inspect_frame(photo: UploadFile = File()):
    data = await photo.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Use a photo under 10 MiB.")
    try:
        return await asyncio.to_thread(analyze_frame, data, True)
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Use a readable photo of 32 megapixels or less.") from None


def vision_settings():
    config = dotenv_values(REPO_ROOT / ".env", interpolate=False)
    key = (config.get("OPENAI_API_KEY") or "").strip()
    model = (config.get("OPENAI_MODEL") or "").strip() or "gpt-4.1-mini"
    if not key:
        raise HTTPException(503, "Set OPENAI_API_KEY in the repository .env, then retry.")
    return model, key


async def vision_result(model, key, instructions, content, schema):
    try:
        async with asyncio.timeout(35), AsyncOpenAI(api_key=key, max_retries=0) as client:
            result = await client.chat.completions.create(model=model, messages=[
                {"role": "system", "content": instructions}, {"role": "user", "content": content},
            ], response_format={"type": "json_object"})
            return schema.model_validate_json(result.choices[0].message.content or "")
    except (AuthenticationError, PermissionDeniedError, NotFoundError):
        raise HTTPException(502, "OpenAI rejected the key or model. Check the server configuration.") from None
    except RateLimitError:
        raise HTTPException(429, "OpenAI reached a usage limit. Check API billing or retry later.") from None
    except (TimeoutError, APITimeoutError):
        raise HTTPException(504, "OpenAI timed out. Retry the review.") from None
    except APIConnectionError:
        raise HTTPException(502, "The server could not reach OpenAI. Retry the review.") from None
    except (OpenAIError, ValueError, IndexError):
        raise HTTPException(502, "OpenAI returned an unusable review. Retry the review.") from None

class PhotoHealth(SurvivalVerdict):
    observation: str = Field(min_length=1, max_length=450)


def prepare_health_photo(data):
    with Image.open(BytesIO(data)) as image:
        if image.format not in {"JPEG", "PNG", "WEBP", "GIF"} or image.width * image.height > 32_000_000:
            raise ValueError("Unsupported photo")
        image.thumbnail((1500, 1500))
        frame = ImageOps.exif_transpose(image).convert("RGB")
        encoded = BytesIO()
        frame.save(encoded, format="JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(encoded.getvalue()).decode()


@app.post("/tree/health", response_model=PhotoHealth)
async def tree_health(photo: UploadFile = File()):
    data = await photo.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Choose a photo of 10 MiB or less.")
    try:
        image = await asyncio.to_thread(prepare_health_photo, data)
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Choose a readable JPEG, PNG, WebP or GIF of 32 megapixels or less.") from None
    model, key = vision_settings()
    instructions = (
        "Assess the visible condition of the main tree in the photo for its caretaker. "
        "Return JSON with verdict (alive for apparently healthy, stressed for visible signs of stress, "
        "dead only with strong visible evidence, or unclear), observation (what is visible), "
        "advice (one practical next step), and confidence (0 to 1). "
        "Use unclear if there is no identifiable tree, the image is too distant or poor, or dormancy "
        "cannot be distinguished from death. Explain what new view would help. Do not diagnose a "
        "specific disease without clear evidence. Use plain language."
    )
    return await vision_result(model, key, instructions, [
        {"type": "image_url", "image_url": {"url": image}},
    ], PhotoHealth)


@app.post("/survey/review")
async def review(survey: Survey):
    model, key = vision_settings()

    center = survey.center if survey.site == "C" else json.loads((SITES / f"{survey.site}.json").read_text())["center"]
    verdict, assessment = grid_assessment(survey)
    evidence = {
        "site": survey.site, "center": center, "grid_assessment": assessment,
        "proposals": [{"row": p.row, "col": p.col, "mapped_class": survey.rows[p.row][p.col]}
                      for p in survey.planting],
    }
    image = await aerial_image(center)
    frame = None
    if image:
        try:
            frame = await asyncio.to_thread(analyze_frame, base64.b64decode(image.split(",", 1)[1]))
        except (OSError, ValueError, Image.DecompressionBombError):
            image = None
        else:
            evidence["frame_metrics"] = frame
    content = [{"type": "text", "text": json.dumps(evidence)}]
    if image:
        content.append({"type": "image_url", "image_url": {"url": image}})
    instructions = (
        "Review a simulated tree planting plan in Thailand. The server has checked every proposed "
        "cell. The optional north-up aerial image covers the same 25-row, 40-column grid, "
        "indexed from zero at the NW corner. Return a JSON object with aerial_concern "
        "(none, possible obstruction, or unclear boundary) and field_check (clearance, boundary, "
        "soil, or access). Only flag an aerial concern when visible evidence affects a proposed "
        "position. Frame metrics describe green pixels, brightness and edge strength only. Without an image or proposals use none. Choose the most useful on-site check."
    )
    advice = await vision_result(model, key, instructions, content, Advice)

    if image and survey.planting and advice.aerial_concern != "none":
        verdict = "Revisit the plan"
        assessment += f" Aerial imagery suggests the site needs inspection ({advice.aerial_concern})."
    return {"verdict": verdict, "assessment": assessment, "field_check": FIELD_CHECKS[advice.field_check],
            "model": model, "aerial": bool(image), "frame": frame}
