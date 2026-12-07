# RootMap

**Find where a new tree in Bangkok will survive, then keep checking that it does.**

Built in one day at the TSIN × OpenAI Codex Hackathon, Imperial College London, 28 November 2026 (Smart Cities track, finalist). This README was added after the hackathon. The code is as submitted.

## The problem

Bangkok has planted over 2 million trees in recent years, but tree cover still fell 10.5% between 2018 and 2022. Many new trees are small saplings planted wherever there is space, and nobody is sure how many survive. The city's tree inventory covers trees that already exist. Nothing decides where the next tree should go, which species it should be, or whether it is still alive a year later.

## What RootMap does

**Before planting**

1. **Pick a site.** A map of Thailand shows open ground from OpenStreetMap, ranked by an impact score. Bangkok's 1,568 candidate sites are precomputed, and other cities are searched live.
2. **Survey it.** A simulated drone fleet flies the site or street on real satellite imagery and 3D buildings, and maps which ground is plantable, blocked or needs review.
3. **Choose the trees.** Each spot gets a native species and the reason it was picked, after checking pavement width, overhead wires, driveways and flood risk.
4. **Check the shade.** Trees are placed one mature crown apart, and their shadows follow the real Bangkok sun through the day.

**After planting**

5. **Tree Doctor.** Someone uploads a monthly photo of a planted tree, and AI says whether it is alive, needs care or should be replaced, with a next step.
6. **Sponsor dashboard.** Companies that sponsor trees see survival over 12 months by site and species, check-in history, costs and estimated CO2.

## How it works

### Impact score

Each candidate site gets a score from 0 to 100, which is shown on screen next to the ranking:

```
score = 100 × (0.45 × people + 0.35 × room + 0.20 × transit)
```

- `people`: mapped buildings within 300 m (capped at 60)
- `room`: how many trees fit at mature canopy spacing (capped at 50)
- `transit`: 1 within 300 m of a BTS/MRT station, falling to 0 at 1.5 km

### Street scan (AI)

`pipeline/` takes a click on the map and scans up to ~800 m of that street:

1. Resolves the street from OpenStreetMap (Overpass) and samples points along it.
2. For each point, fetches the aerial tile (Esri World Imagery), the nearest street photo (Mapillary) and nearby context (bus stops, stations, buildings).
3. Sends the images to an OpenAI vision model, which returns structured fields such as pavement width, wires, driveways and existing trees. About 8 calls run at once.
4. **Fixed rules pick the species first** (`pipeline/recommend.py`): no recommendation when the width or a driveway is unknown, flood-tolerant species where flood risk is high, small species under wires, and, where the options allow, no three of the same species in a row. The model then explains the decision. It does not make it.
5. Streams each spot to the browser as it finishes over Server-Sent Events, so pins appear one by one. Finished scans are cached in `data/cache/` so they replay instantly and offline.

### Site survey and shade

- Drone flight, 3D buildings and trees are rendered with MapLibre GL and three.js.
- Trees go only on open-ground cells, largest canopy first, at least 6 m apart (one mature crown), with the root zone fully on open ground.
- SunCalc gives the real sun position for Bangkok. Turf.js turns each canopy into a shadow polygon, so you can see shade at each hour and as the tree grows.
- At the end of a survey, the server checks every proposed tree against the surveyed grid, and an AI model reviews the plan using the aerial image.

### Survival check

`POST /survival` and `POST /tree/health` take a tree photo and return a verdict (`alive`, `stressed`, `dead` or `unclear`), what the model saw and a care step. OpenCV also measures the photo's green-pixel share, brightness and sharpness. These describe the image only; the health verdict comes from the model.

### Species

`data/species.json` holds 10 native or well-adapted Bangkok street trees (for example yang na, pradu, tamarind, inthanin, ratchaphruek and jik), with mature height, canopy radius, flood tolerance and whether each can grow under wires.

## What is real and what is simulated

| Real | Simulated or sample data |
|---|---|
| OpenStreetMap sites, streets, buildings and stations | The drone flight (in production, drones would refresh the imagery) |
| Esri satellite imagery and Mapillary street photos | Planted-tree records in Tree Doctor |
| AI vision scans of 3 Bangkok streets (cached in `data/cache/`) | Survival, cost and CO2 figures on the sponsor dashboard |
| Real sun position and shade | |
| Species rules | |

## Tech stack

- **Frontend:** TypeScript, React, Vite, MapLibre GL, three.js, SunCalc, Turf.js
- **Backend and pipeline:** Python 3.11, FastAPI, Server-Sent Events, asyncio and httpx, OpenCV
- **AI:** OpenAI vision models for street scans, survey review and tree health
- **Data:** OpenStreetMap (Overpass) and OpenFreeMap tiles, Esri World Imagery, Mapillary
- **Built with:** Codex (see `docs/CODEX_LOG.md` for the prompts and results)

## Run it locally

You need Python 3.11 and Node.js 20 or later.

**1. Backend**, from the repository root:

```sh
python3.11 -m venv pipeline/.venv
source pipeline/.venv/bin/activate
python -m pip install -r web/requirements.txt
cp -n .env.example .env
```

Fill in `.env`:

- `OPENAI_API_KEY`: needed for AI scans, survey review and tree health
- `OPENAI_MODEL`: a vision model (survey review defaults to `gpt-4.1-mini`)
- `MAPILLARY_TOKEN`: needed for live street scans

```sh
python -m uvicorn web.survey_api:app --host 127.0.0.1 --port 8000
```

Without keys, start it with `MOCK=1` in front to replay cached scans and mock survival checks.

**2. Frontend**, in a second terminal:

```sh
cd web
npm ci
npm run dev
```

Open the URL Vite prints. Vite forwards `/api/*` to the Python server.

### Pages

| URL | Page |
|---|---|
| `/` | Thailand map of candidate sites |
| `?site=R01` … `?site=R04` | Drone survey of a site, with the planting report |
| `?street` | Street scan |
| `?fleet` | Drone fleet over Bangkok |
| `?doctor` | Tree Doctor |
| `?sponsor` | Sponsor dashboard |

### Public demo (no API keys)

This build turns off the paid AI calls and serves everything from one Python process:

```sh
cd web && VITE_FREE_DEMO=1 npm run build && cd ..
python -m uvicorn web.public_demo:app --host 0.0.0.0 --port 8000
```

### Tests

```sh
cd web && npm test                      # frontend: survey, geography, shade and growth
pip install pytest && python -m pytest pipeline web   # species rules and survey API
```

## Repository layout

```
web/        React app, survey API (survey_api.py) and public demo server (public_demo.py)
pipeline/   Street scan: fetch imagery, AI vision, species rules, FastAPI + SSE, cache
shared/     TypeScript types shared by the pipeline and the app
data/       Species list, mock fixtures and cached street scans
docs/       CODEX_LOG.md, a record of what Codex built and how it was checked
```
