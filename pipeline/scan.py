"""Scan one street and print a JSON array of provisional Spots."""

import argparse
import asyncio
import base64
import json
import sys
from collections.abc import AsyncIterator
from math import isfinite
from pathlib import Path

import httpx
from dotenv import dotenv_values
from openai import AsyncOpenAI, OpenAIError

from .fetch import aerial_tile, distance_m, fetch_context, nearest_photo
from .recommend import recommend, write_reason
from .street import Coord, Street, resolve_street

REPO_ROOT = Path(__file__).resolve().parents[1]
DISTANCE_KEYS = ("nearBusStopM", "nearStationM")
CONDITION_KEYS = {
    "pavementWidthM", "overheadWires", "driveway", "floodRisk", *DISTANCE_KEYS,
}


def validate_conditions(raw: str) -> dict:
    conditions = json.loads(raw)
    if not isinstance(conditions, dict) or conditions.keys() != CONDITION_KEYS:
        raise ValueError("Expected the six SpotConditions fields")
    for key in ("pavementWidthM", *DISTANCE_KEYS):
        value = conditions[key]
        if value is not None and (type(value) not in (int, float) or not 0 <= value < float("inf")):
            raise ValueError(f"Invalid {key}")
    for key in ("overheadWires", "driveway"):
        if type(conditions[key]) is not bool:
            raise ValueError(f"Invalid {key}")
    if conditions["floodRisk"] not in ("low", "medium", "high"):
        raise ValueError("Invalid floodRisk")
    return conditions


async def scan_photo(
    client: AsyncOpenAI, model: str, photo: str, aerial: str | None, distances: dict
) -> dict:
    prompt = (
        "Return only one JSON object with exactly these fields: "
        "pavementWidthM (estimated sidewalk width in metres or null if uncertain), "
        "overheadWires (boolean), driveway (boolean), "
        "floodRisk ('low', 'medium', or 'high', a rough visual estimate only). "
        "Assess the roadside visible in the first image. The second image, if supplied, "
        "is aerial context. Copy these OSM distance fields verbatim into the object: "
        + json.dumps(distances)
    )
    content = [{"type": "text", "text": prompt}]
    for url in filter(None, (photo, aerial)):
        content.append({"type": "image_url", "image_url": {"url": url}})

    for attempt in range(2):
        try:
            result = await client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": content}],
                response_format={"type": "json_object"},
                timeout=12,
            )
            conditions = validate_conditions(result.choices[0].message.content or "")
            conditions.update(distances)
            return conditions
        except (OpenAIError, ValueError, IndexError) as exc:
            if attempt == 1:
                raise RuntimeError("Vision scan failed after two attempts") from exc
    raise AssertionError("Unreachable")


def repeated_neighbors(assigned: dict[int, str | None], index: int) -> set[str]:
    repeated = set()
    for left, right in ((-2, -1), (-1, 1), (1, 2)):
        species = assigned.get(index + left)
        if species is not None and species == assigned.get(index + right):
            repeated.add(species)
    return repeated


async def scan_events(street: Street, token: str, model: str, api_key: str) -> AsyncIterator[dict]:
    slots = asyncio.Semaphore(8)
    total = len(street.samples)
    yield {"type": "progress", "done": 0, "total": total, "stage": "fetching"}
    async with httpx.AsyncClient(timeout=10) as http, AsyncOpenAI(api_key=api_key, max_retries=0) as ai:
        context_task = asyncio.create_task(fetch_context(http, street))

        assigned = {}

        async def scan_point(index: int, point: Coord) -> dict:
            async with slots:
                try:
                    photo = await nearest_photo(http, point, token)
                    if photo is None:
                        return {"type": "no_photo", "lng": point[0], "lat": point[1]}

                    aerial = None
                    try:
                        response = await http.get(aerial_tile(point), timeout=6)
                        response.raise_for_status()
                        media_type = response.headers.get("content-type", "").split(";")[0]
                        if media_type in ("image/jpeg", "image/png", "image/webp"):
                            encoded = base64.b64encode(response.content).decode("ascii")
                            aerial = f"data:{media_type};base64,{encoded}"
                    except httpx.HTTPError:
                        print(f"Sample {index}: aerial imagery unavailable", file=sys.stderr)

                    context = await context_task
                    distances = {
                        key: min((distance_m(point, candidate) for candidate in candidates), default=None)
                        for key, candidates in zip(DISTANCE_KEYS, (context.bus_stops, context.stations))
                    }
                    conditions = await scan_photo(ai, model, photo, aerial, distances)
                    avoid = repeated_neighbors(assigned, index)
                    decision = recommend(conditions, avoid)
                    assigned[index] = decision["speciesId"]
                    spot = {
                        "id": f"spot-{index:03d}",
                        "lng": point[0],
                        "lat": point[1],
                        **decision,
                        "conditions": conditions,
                        "streetPhoto": photo,
                    }
                    spot["reason"] = await write_reason(ai, model, spot)
                    return {"type": "spot", "spot": spot}
                except RuntimeError as exc:
                    return {"type": "error", "message": f"Sample {index}: {exc}"}

        tasks = [
            asyncio.create_task(scan_point(index, point))
            for index, point in enumerate(street.samples, start=1)
        ]
        try:
            for done, task in enumerate(asyncio.as_completed(tasks), start=1):
                yield await task
                yield {"type": "progress", "done": done, "total": total, "stage": "scanning"}
        finally:
            for task in [context_task, *tasks]:
                task.cancel()
            await asyncio.gather(context_task, *tasks, return_exceptions=True)


def settings(*keys: str) -> tuple[str, ...]:
    env = dotenv_values(REPO_ROOT / ".env", interpolate=False)
    keys = keys or ("MAPILLARY_TOKEN", "OPENAI_MODEL", "OPENAI_API_KEY")
    missing = [key for key in keys if not (env.get(key) or "").strip()]
    if missing:
        raise RuntimeError("Set these variables in .env: " + ", ".join(missing))
    return tuple(env[key].strip() for key in keys)


async def scan_street(lng: float, lat: float, token: str, model: str, api_key: str) -> list[dict]:
    async with httpx.AsyncClient(timeout=10) as http:
        street = await resolve_street(http, lng, lat)
    spots = []
    async for event in scan_events(street, token, model, api_key):
        if event["type"] == "spot":
            spots.append(event["spot"])
        elif event["type"] == "error":
            print(event["message"], file=sys.stderr)
    return sorted(spots, key=lambda spot: spot["id"])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lng", required=True, type=float)
    parser.add_argument("--lat", required=True, type=float)
    args = parser.parse_args()
    if not (isfinite(args.lng) and isfinite(args.lat) and -180 <= args.lng <= 180 and -90 < args.lat < 90):
        parser.error("Provide a longitude in [-180, 180] and a latitude in (-90, 90)")

    try:
        spots = asyncio.run(scan_street(args.lng, args.lat, *settings()))
    except (RuntimeError, ValueError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(json.dumps(spots, ensure_ascii=False, allow_nan=False, indent=2))
    return 0 if spots else 1


if __name__ == "__main__":
    raise SystemExit(main())
