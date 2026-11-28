"""Read and write the offline street cache."""

import json
from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile

from shapely.geometry import LineString, Point

from .recommend import SPECIES
from .scan import REPO_ROOT
from .street import Street, longitude_scale, METRES_PER_DEGREE

CACHE = REPO_ROOT / "data/cache"


def spots_file(street: Street, spots: list[dict]) -> dict:
    return {
        "streetId": street.id,
        "streetName": street.name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "spots": sorted(spots, key=lambda spot: spot["id"]),
        "species": SPECIES,
    }


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as output:
        temporary = Path(output.name)
        try:
            json.dump(data, output, ensure_ascii=False, allow_nan=False, indent=2)
            output.write("\n")
            output.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def save_cache(street: Street, file: dict) -> None:
    write_json(CACHE / "geometry" / f"{street.id}.json", {
        "line": street.line, "samples": street.samples,
    })
    write_json(CACHE / f"{street.id}.json", file)


def read_cache(path: Path) -> tuple[Street, dict]:
    file = json.loads(path.read_text())
    geometry_path = CACHE / "geometry" / path.name
    samples = [(spot["lng"], spot["lat"]) for spot in file["spots"]]
    geometry = json.loads(geometry_path.read_text()) if geometry_path.exists() else {
        "line": samples, "samples": samples,
    }
    line = geometry["line"]
    if len(line) == 1:
        line = line * 2
    return Street(file["streetId"], file["streetName"], line, geometry["samples"]), file


def cache_at_click(lng: float, lat: float) -> tuple[Street, dict] | None:
    closest = None
    limit = 20
    for path in CACHE.glob("*.json"):
        street, file = read_cache(path)
        if not street.line:
            continue
        line = LineString([
            ((x - lng) * longitude_scale(lat), (y - lat) * METRES_PER_DEGREE)
            for x, y in street.line
        ])
        distance = line.distance(Point(0, 0))
        if distance < limit:
            closest, limit = (street, file), distance
    return closest


def replay_cache(street: Street, file: dict) -> Iterator[dict]:
    indexed = {(spot["lng"], spot["lat"]): spot for spot in file["spots"]}
    for lng, lat in street.samples:
        spot = indexed.pop((lng, lat), None)
        if spot is None:
            yield {"type": "no_photo", "lng": lng, "lat": lat}
        else:
            yield {"type": "spot", "spot": spot}
    for spot in indexed.values():
        yield {"type": "spot", "spot": spot}
    yield {"type": "done", "file": file}
