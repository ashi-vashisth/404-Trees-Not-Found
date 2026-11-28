"""Resolve a click to a sampled OSM street segment."""

from dataclasses import dataclass
from math import cos, radians

import httpx
from shapely.geometry import LineString, Point
from shapely.ops import substring

Coord = tuple[float, float]
METRES_PER_DEGREE = 111_195
OVERPASS = "https://overpass-api.de/api/interpreter"
OSM_API = "https://api.openstreetmap.org/api/0.6/map.json"
MAX_LENGTH_M = 800
SAMPLE_INTERVAL_M = 25


@dataclass(frozen=True)
class Street:
    id: str
    name: str
    line: tuple[Coord, ...]
    samples: tuple[Coord, ...]


def longitude_scale(lat: float) -> float:
    return METRES_PER_DEGREE * cos(radians(lat))


async def overpass(client: httpx.AsyncClient, query: str) -> list[dict]:
    try:
        response = await client.post(
            OVERPASS, data={"data": f"[out:json][timeout:15];{query}"}, timeout=8
        )
        response.raise_for_status()
        payload = response.json()
        if payload.get("remark"):
            raise RuntimeError("Overpass returned incomplete results")
        return payload["elements"]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise RuntimeError("Overpass request failed") from exc


async def osm_map(client: httpx.AsyncClient, west: float, south: float, east: float, north: float) -> list[dict]:
    """Fallback when Overpass is down: the main OSM API's map call for a small bbox,
    returned in Overpass's shape (ways carry `geometry` as [{lat, lon}], nodes keep tags)."""
    try:
        response = await client.get(
            OSM_API, params={"bbox": f"{west},{south},{east},{north}"},
            headers={"User-Agent": "rom-hackathon-demo"}, timeout=25,
        )
        response.raise_for_status()
        raw = response.json()["elements"]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise RuntimeError("OSM API request failed") from exc
    nodes = {e["id"]: e for e in raw if e["type"] == "node"}
    out = [e for e in raw if e["type"] == "node" and e.get("tags")]
    for e in raw:
        if e["type"] != "way":
            continue
        geometry = [{"lat": nodes[n]["lat"], "lon": nodes[n]["lon"]} for n in e.get("nodes", []) if n in nodes]
        out.append({**e, "geometry": geometry})
    return out


async def resolve_street(
    client: httpx.AsyncClient, lng: float, lat: float, max_length_m: float = MAX_LENGTH_M
) -> Street:
    if not (-180 <= lng <= 180 and -90 < lat < 90 and 0 < max_length_m <= MAX_LENGTH_M):
        raise ValueError("Expected valid coordinates and a scan length of 1–800 m")
    x_scale = longitude_scale(lat)
    try:
        ways = await overpass(client, f'way(around:20,{lat},{lng})["highway"];out geom;')
    except RuntimeError:
        d = 0.003
        ways = [w for w in await osm_map(client, lng - d, lat - d, lng + d, lat + d)
                if w["type"] == "way" and "highway" in w.get("tags", {})]
        click = Point(0, 0)
        ways = [w for w in ways if len(w["geometry"]) > 1 and LineString([
            ((n["lon"] - lng) * x_scale, (n["lat"] - lat) * METRES_PER_DEGREE) for n in w["geometry"]
        ]).distance(click) <= 20]

    def unproject(x: float, y: float) -> Coord:
        return lng + x / x_scale, lat + y / METRES_PER_DEGREE

    candidates = []
    for way in ways:
        geometry = way.get("geometry", [])
        if len(geometry) < 2:
            continue
        line = LineString([
            ((node["lon"] - lng) * x_scale, (node["lat"] - lat) * METRES_PER_DEGREE)
            for node in geometry
        ])
        if line.length > 0:
            candidates.append((way, line))

    if not candidates:
        raise ValueError("No OSM highway way found within 20 m")
    click = Point(0, 0)
    way, line = min(candidates, key=lambda candidate: (candidate[1].distance(click), candidate[0]["id"]))
    center = line.project(click)
    start = max(0, center - max_length_m / 2)
    end = min(line.length, center + max_length_m / 2)
    clipped = substring(line, start, end)
    points = [
        clipped.interpolate(offset)
        for offset in range(0, int(clipped.length) + 1, SAMPLE_INTERVAL_M)
    ]
    tags = way.get("tags", {})
    return Street(
        str(way["id"]),
        tags.get("name:en") or tags.get("name") or tags.get("ref") or "Unnamed street",
        tuple(unproject(x, y) for x, y in clipped.coords),
        tuple(unproject(point.x, point.y) for point in points),
    )
