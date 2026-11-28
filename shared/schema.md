# Shared schema (Python view of `shared/types.ts`)

`shared/types.ts` is the source of truth. This file describes the same shapes for the Python pipeline.
All JSON keys are **camelCase**, exactly as below, so the browser can read pipeline output without mapping.
Coordinates are WGS84 `[lng, lat]`.

## SpotConditions
| key | type | notes |
|---|---|---|
| `pavementWidthM` | float \| null | estimated from the street photo |
| `overheadWires` | bool | |
| `driveway` | bool | driveway or vehicle entrance at the spot |
| `floodRisk` | `"low"` \| `"medium"` \| `"high"` | |
| `nearBusStopM` | float \| null | metres to nearest bus stop (OSM) |
| `nearStationM` | float \| null | metres to nearest BTS/MRT entrance (OSM) |

## Species (`data/species.json`, also embedded in every SpotsFile)
| key | type |
|---|---|
| `id` | str, e.g. `"inthanin"` |
| `thaiName` | str, e.g. `"อินทนิล"` |
| `latin` | str |
| `native` | bool |
| `matureHeightM` | float (approximate) |
| `canopyRadiusM` | float (approximate, at maturity) |
| `floodTolerant` | bool |
| `underWiresOk` | bool |

## Spot
| key | type | notes |
|---|---|---|
| `id` | str | `"spot-001"` … |
| `lng`, `lat` | float | |
| `size` | `"large"` \| `"medium"` \| `"small"` \| `"none"` | from the rules in AGENTS.md §8 |
| `conditions` | SpotConditions | |
| `speciesId` | str \| null | `null` only when `size == "none"` |
| `reason` | str | 1–2 sentences, written by the AI from the facts |
| `priority` | int 0–100 | higher = plant first |
| `streetPhoto` | str | repo-relative path or URL |
| `futureImage` | str, optional | omit the key if there isn't one |

## SpotsFile (`data/cache/<streetId>.json`, `data/mock/spots.json`)
`{ streetId, streetName, generatedAt (ISO 8601), spots: [Spot], species: [Species] }`

## Live scan
- `POST /scan` body `ScanRequest`: `{ lng, lat, maxLengthM? = 800 }`
- returns `ScanStarted`: `{ scanId, streetId, streetName, line: {type:"LineString", coordinates}, totalPoints, cached }`
- `GET /scan/{scanId}/events` is SSE. Each message has `event: <type>` and `data: <json of the whole event>`.

`ScanEvent` variants (the `type` field decides the shape):
| type | other keys |
|---|---|
| `progress` | `done`, `total`, `stage` (`"fetching"` \| `"scanning"`) |
| `spot` | `spot` (Spot) |
| `no_photo` | `lng`, `lat` |
| `done` | `file` (SpotsFile) |
| `error` | `message` |

## Survival
`POST /survival` (multipart: `photo` file + `spotId` field) → `{ spotId, verdict: "alive"|"stressed"|"dead"|"unclear", advice, confidence 0–1 }`

## Mock data
- `data/mock/spots.json`: a SpotsFile with 15 spots along a ~800 m stretch of Sukhumvit Road near BTS On Nut. **Fake values for development only.**
- `data/mock/events.jsonl`: one ScanEvent per line, in stream order (`progress` → `spot`/`no_photo` … → `done`). B replays it with ~1 s delays in `?mock=1` mode.
- The `streetPhoto` paths in mock data point to `data/mock/photos/…`, which **doesn't exist**. The UI must show a placeholder when an image fails to load.
