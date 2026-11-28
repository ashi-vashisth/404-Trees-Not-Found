"""Verify Mapillary coverage and cache street scans for a list of clicks."""

import argparse
import asyncio
import sys

import httpx

from .cache import save_cache, spots_file
from .fetch import nearest_photo
from .scan import scan_events, settings
from .street import resolve_street


async def prescan(clicks: list[list[float]], coverage_only: bool) -> int:
    credentials = settings("MAPILLARY_TOKEN") if coverage_only else settings()
    token = credentials[0]
    successful = set()
    async with httpx.AsyncClient(timeout=10) as http:
        for lng, lat in clicks:
            try:
                street = await resolve_street(http, lng, lat)
                if street.id in successful:
                    raise RuntimeError(f"Duplicate street {street.id}; choose a different click")
                covered = 0
                for start in range(0, len(street.samples), 8):
                    photos = await asyncio.gather(*(
                        nearest_photo(http, point, token)
                        for point in street.samples[start:start + 8]
                    ), return_exceptions=True)
                    if any(isinstance(photo, Exception) for photo in photos):
                        raise RuntimeError("Mapillary coverage request failed")
                    covered += sum(isinstance(photo, str) for photo in photos)
                print(f"{street.id} {street.name}: {covered}/{len(street.samples)} samples covered", flush=True)
                if covered < 3:
                    raise RuntimeError("Fewer than three samples have nearby Mapillary photos")
                if not coverage_only:
                    spots = []
                    async for event in scan_events(street, *credentials):
                        if event["type"] == "error":
                            raise RuntimeError(event["message"])
                        if event["type"] == "spot":
                            spots.append(event["spot"])
                    if sum(spot["size"] != "none" for spot in spots) < 3:
                        raise RuntimeError("Fewer than three plantable spots scanned")
                    save_cache(street, spots_file(street, spots))
                successful.add(street.id)
            except (RuntimeError, ValueError) as exc:
                print(f"Click ({lng}, {lat}): {exc}", file=sys.stderr)
    return int(len(successful) != len(clicks))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--click", nargs=2, type=float, action="append", required=True,
                        metavar=("LNG", "LAT"))
    parser.add_argument("--coverage-only", action="store_true")
    args = parser.parse_args()
    try:
        return asyncio.run(prescan(args.click, args.coverage_only))
    except RuntimeError as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
