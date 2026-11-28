"""Illustrate the three highest-priority planting spots in each cached street."""

import argparse
import asyncio
import base64
import json
import sys
from pathlib import Path

import httpx
from dotenv import dotenv_values
from openai import AsyncOpenAI, OpenAIError

from .cache import CACHE, write_json
from .scan import REPO_ROOT


async def illustrate(path: Path, http: httpx.AsyncClient, ai: AsyncOpenAI, model: str) -> bool:
    file = json.loads(path.read_text())
    species = {item["id"]: item for item in file["species"]}
    top = sorted(
        (spot for spot in file["spots"] if spot["speciesId"] is not None),
        key=lambda spot: (-spot["priority"], spot["id"]),
    )[:3]
    success = len(top) == 3
    for spot in top:
        filename = f"{path.stem}-{spot['id']}.webp"
        target = CACHE / "images" / filename
        reference = f"data/cache/images/{filename}"
        if spot.get("futureImage") == reference and target.is_file():
            continue
        try:
            source = spot["streetPhoto"]
            if source.startswith("https://"):
                response = await http.get(source, timeout=10)
                response.raise_for_status()
                media = response.headers.get("content-type", "").split(";")[0]
                photo = response.content
            else:
                local = REPO_ROOT / source
                media = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
                         ".png": "image/png"}.get(local.suffix.lower())
                photo = local.read_bytes()
            extension = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[media]
            tree = species[spot["speciesId"]]
            result = await ai.images.edit(
                model=model,
                image=(f"street.{extension}", photo, media),
                prompt=(
                    "Illustrate this Bangkok planting spot ten years after planting one "
                    f"{tree['latin']} ({tree['thaiName']}) tree. Keep the original camera "
                    "position, sidewalk, buildings and traffic layout. Show plausible tree "
                    "growth and shade, with pedestrian access and any wires kept clear."
                ),
                output_format="webp", size="1024x1024", quality="medium", timeout=120,
            )
            image = base64.b64decode(result.data[0].b64_json or "", validate=True)
            if image[:4] != b"RIFF" or image[8:12] != b"WEBP":
                raise ValueError("Invalid WebP result")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(image)
            spot["futureImage"] = reference
            write_json(path, file)
            print(f"{file['streetId']}: {reference}", flush=True)
        except (httpx.HTTPError, OpenAIError, OSError, ValueError, KeyError, IndexError, TypeError):
            print(f"{file['streetId']}/{spot['id']}: image generation failed", file=sys.stderr)
            success = False
    return success


async def generate(street_ids: list[str], model: str) -> int:
    key = dotenv_values(REPO_ROOT / ".env").get("OPENAI_API_KEY")
    if not key or not key.strip():
        raise RuntimeError("Set OPENAI_API_KEY in .env")
    paths = sorted(CACHE.glob("*.json"))
    if street_ids:
        paths = [path for path in paths if path.stem in street_ids]
    if not paths or set(street_ids) - {path.stem for path in paths}:
        raise RuntimeError("No cache file for one or more requested streets")
    success = True
    async with httpx.AsyncClient(timeout=10) as http, AsyncOpenAI(api_key=key, max_retries=0) as ai:
        for path in paths:
            success = await illustrate(path, http, ai, model) and success
    return int(not success)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street_ids", nargs="*")
    parser.add_argument("--model", default="gpt-image-1.5")
    args = parser.parse_args()
    try:
        return asyncio.run(generate(args.street_ids, args.model))
    except RuntimeError as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
