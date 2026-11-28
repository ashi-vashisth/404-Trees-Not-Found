"""Fetch street imagery and nearby OSM features."""

from dataclasses import dataclass
from math import asinh, hypot, isfinite, pi, radians, tan

import httpx

from .street import Coord, METRES_PER_DEGREE, Street, longitude_scale, overpass

MAPILLARY = "https://graph.mapillary.com/images"
PHOTO_RADIUS_M = 20
CONTEXT_RADIUS_M = 250


@dataclass(frozen=True)
class StreetContext:
    bus_stops: tuple[Coord, ...]
    stations: tuple[Coord, ...]
    buildings: tuple[tuple[tuple[Coord, ...], float | None], ...]


def distance_m(a: Coord, b: Coord) -> float:
    return hypot(
        (a[0] - b[0]) * longitude_scale((a[1] + b[1]) / 2),
        (a[1] - b[1]) * METRES_PER_DEGREE,
    )


async def nearest_photo(client: httpx.AsyncClient, point: Coord, token: str) -> str | None:
    lng, lat = point
    dx = PHOTO_RADIUS_M / longitude_scale(lat)
    dy = PHOTO_RADIUS_M / METRES_PER_DEGREE
    bbox = f"{lng-dx},{lat-dy},{lng+dx},{lat+dy}"
    try:
        response = await client.get(
            MAPILLARY,
            headers={"Authorization": f"OAuth {token}"},
            params={
                "bbox": bbox,
                "fields": "geometry,computed_geometry,thumb_1024_url",
                "limit": 100,
            },
            timeout=10,
        )
        response.raise_for_status()
        images = response.json()["data"]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise RuntimeError("Mapillary request failed") from exc

    nearest = None
    best_distance = PHOTO_RADIUS_M
    for image in images:
        geometry = image.get("computed_geometry") or image.get("geometry") or {}
        coordinates = geometry.get("coordinates", [])
        url = image.get("thumb_1024_url")
        if len(coordinates) != 2 or not url:
            continue
        distance = distance_m(point, tuple(coordinates))
        if distance <= best_distance:
            nearest, best_distance = url, distance
    return nearest


def aerial_tile(point: Coord) -> str:
    """Return the Esri zoom-19 aerial tile containing the sample."""
    lng, lat = point
    zoom = 19
    tiles = 2**zoom
    lat = max(-85.051128, min(85.051128, lat))
    column = int((lng + 180) / 360 * tiles) % tiles
    row = int((1 - asinh(tan(radians(lat))) / pi) / 2 * tiles)
    return (
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/"
        f"MapServer/tile/{zoom}/{row}/{column}"
    )


def building_height(tags: dict) -> float | None:
    for key, multiplier in (("height", 1), ("building:levels", 3)):
        raw = tags.get(key, "").strip().removesuffix("m").strip()
        try:
            height = float(raw) * multiplier
        except ValueError:
            continue
        if isfinite(height) and height > 0:
            return height
    return None


async def fetch_context(client: httpx.AsyncClient, street: Street) -> StreetContext:
    path = ",".join(f"{lat},{lng}" for lng, lat in street.line)
    nearby = f"(around:{CONTEXT_RADIUS_M},{path})"
    elements = await overpass(
        client,
        f'(node{nearby}["highway"="bus_stop"];'
        f'node{nearby}["public_transport"="platform"]["bus"="yes"];'
        f'node{nearby}["railway"="subway_entrance"];'
        f'nwr{nearby}["railway"="station"]["station"~"^(subway|light_rail|monorail)$"];'
        f'nwr{nearby}["railway"="station"]["network"~"BTS|MRT",i];'
        f'way{nearby}["building"];);out geom;',
    )
    stops, stations, buildings = [], [], []
    for element in elements:
        tags = element.get("tags", {})
        geometry = element.get("geometry", [])
        if "building" in tags and geometry:
            footprint = tuple((node["lon"], node["lat"]) for node in geometry)
            buildings.append((footprint, building_height(tags)))
            continue
        location = element
        if "lon" not in location:
            nodes = geometry or [
                node for member in element.get("members", [])
                for node in member.get("geometry", []) if "lon" in node
            ]
            if not nodes:
                continue
            location = {
                "lon": sum(node["lon"] for node in nodes) / len(nodes),
                "lat": sum(node["lat"] for node in nodes) / len(nodes),
            }
        point = (location["lon"], location["lat"])
        if tags.get("highway") == "bus_stop" or tags.get("bus") == "yes":
            stops.append(point)
        else:
            stations.append(point)
    return StreetContext(tuple(stops), tuple(stations), tuple(buildings))
