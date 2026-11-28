# Rom (ร่ม): shade where Bangkok walks

> TSIN x OpenAI Codex Hackathon, Imperial College London, 28 Nov 2026
> Track: **Smart Cities & Global Connectivity**. Sub-challenge: **(b) Smart Urban Services**
> Code freeze **17:30**. Submit the pitch deck and this repo.

This file is the project brief **and** the instructions Codex reads. Keep it up to date.

## 0. Repo and pushing (read first)

**All work goes to: https://github.com/ashi-vashisth/404-Trees-Not-Found** (default branch `main`, public).

- Clone: `git clone https://github.com/ashi-vashisth/404-Trees-Not-Found.git`
- Folders are split by person (§5), so everyone can push to `main` without conflicts:
  1. `git pull --rebase origin main`
  2. commit **only files inside your own folder** (plus `docs/CODEX_LOG.md`)
  3. `git push origin main`
- Push **small and often**, at least every 30–45 min. The commit history is evidence for the Codex score, and a pushed commit is the only safe backup.
- **Codex cloud tasks** open a pull request on this repo. The folder owner reviews it and merges it the same hour. Don't leave PRs open.
- `shared/types.ts` and this file: change them only after all 3 agree, in **their own commit** (`contract: …`), then tell the group.
- **Never commit secrets.** `.env` is in `.gitignore`, and only `.env.example` (with empty values) is committed. The repo is public.
- Don't commit large raw downloads. `data/raw/` is gitignored. Do commit `data/cache/*.json` for the prescanned demo streets.
- Before the 17:30 freeze: everything is pushed, `main` runs from a fresh clone, and the README links the demo video.

---

## 1. What Rom is

**Rom finds the places in Bangkok where a new tree will fit, survive and shade people when they need it. Then it tracks every tree after it's planted.**

A drone (simulated on 3D map data for this demo) flies along any street you pick on the map. AI reads the aerial and street-level images to find plantable spots. For each spot it checks pavement width, overhead wires, driveways and flood risk, then picks a suitable native species and explains why. A shade simulation shows where each tree's shadow will fall at each hour of the hot season, so spots on walking routes and at bus stops rank first. After planting, a monthly photo on LINE or the web gets an AI verdict (alive / needs water / replace). Companies can sponsor trees and get an ESG report.

### The problem
- Bangkok has planted **2M+ trees** (One Million Trees campaign, doubled to 2M), but many are small non-native saplings. Researchers say their survival is uncertain, and they'll take 10 to 20 years to give real shade.
- Tree cover **fell 10.5% between 2018 and 2022**. The heat-island effect is one of Bangkok's most pressing climate problems.
- The city's new AI+LiDAR Smart Tree Inventory checks **existing** trees. Nothing decides **where the next tree goes, which species, and whether it survived**.

### Users
| User | What they get |
|---|---|
| District office / BMA Environment Dept | Ranked planting plan per corridor, with species and reasons |
| Residents & district staff | LINE / web survival check-ins for planted trees |
| Companies & condos (paying customer) | Sponsor specific trees and get an ESG report (survival, shade-hours, est. carbon) |

### Why Rom isn't a copy of existing tools
Google Tree Canopy Lab only covers US cities. WRI's "plantable areas" layer is a fixed geometric rule and not a planting tool. Bangkok's inventory only covers existing trees. **Rom is the only one that combines species choice, shade timing and survival tracking for Bangkok.**

### Pitch line
*"We find spots where a tree fits, survives and shades people when they need it, then track every tree after planting."*

### The demo: click any street and Rom scans it live
1. The judge sees Bangkok in 3D. Streets that have Mapillary street photos are highlighted, since those are the streets Rom can scan.
2. **They click a street.** Rom takes up to ~800 m of it around the click.
3. The "drone" flies along it while **pins pop in one by one**, each as soon as its AI scan finishes (about 20–40 s for the whole stretch).
4. Click a pin to see the species and the reason, drag the time slider to see the shade, upload a photo for the survival check.

### Honest scope
- The drone flight is **simulated** on 3D map data. Say so in the pitch: "In production, drones refresh this data."
- A live scan is capped at **~800 m** per click so it finishes while the judges watch. Any street in Bangkok with photo coverage works.
- **Safety net:** 3–5 streets are **prescanned and cached**, so clicking one of them loads instantly. If wifi or the API fails during judging, demo those. Never rely only on the live path.

---

## 2. Tech stack, and why each piece

| Layer | Choice | Why |
|---|---|---|
| Frontend language | **TypeScript** | The shared types in `shared/types.ts` are the contract between the 3 workstreams, and TS catches mismatches at compile time, which matters when 3 people (and Codex) build in parallel |
| Frontend framework | **React + Vite** | Fast dev server, simple component model. Everyone (and Codex) knows it. No routing or SSR needed |
| 3D map + drone flight | **MapLibre GL JS** with OpenStreetMap 3D building extrusions | Free with no billing key, built-in `flyTo` / camera animation for the "drone", and it can draw GeoJSON pins and shadow polygons. *Optional upgrade:* `3d-tiles-renderer` + Google Photorealistic 3D Tiles for realism, only if time allows (needs a billing-enabled key) |
| Sun position | **SunCalc** (JS) | Gives the sun's direction and altitude for Bangkok at any date and time in one call. The shade simulation is built on it |
| Geo maths | **Turf.js** | Offsetting and buffering circles into shadow polygons, distances to bus stops and stations |
| Data + AI pipeline language | **Python 3.11** | Best ecosystem for this one-off data work: `requests`, `shapely`, the OpenAI SDK, and quick scripts. Runs once before the demo, not in the browser |
| AI | **OpenAI API, vision-capable model** (set `OPENAI_MODEL` in `.env`) | Reads aerial and street photos into structured fields, writes the reason text, judges survival photos. Use the image model for the "10 years later" pictures. It's OpenAI's event, so use OpenAI models |
| Live API | **FastAPI** (Python) + **Server-Sent Events** | `POST /scan` starts a scan, and `GET /scan/{id}/events` streams each `Spot` as it's ready, which is what makes the pins pop in live. SSE is one-way, plain HTTP and needs no extra library in the browser (`EventSource`). `POST /survival` for photo checks. Reuses the pipeline code, so there's no second backend language |
| Concurrency | Python `asyncio` + `httpx` | Runs ~8 AI calls at once so an 800 m street finishes in well under a minute |
| Storage | **JSON + GeoJSON files in `data/`**, plus `data/cache/` (one file per scanned street) | No database needed. The cache makes repeat clicks instant and is the offline safety net |
| Base map | **OpenFreeMap** vector tiles (no API key) | Free, includes the road layer we click on |
| Imagery sources | Esri World Imagery tiles (aerial), **Mapillary API** (street photos + its coverage tiles for the "scannable streets" layer), **OSM Overpass** (full street geometry, buildings, bus stops, BTS/MRT stations) | Free. Fetched live per scan. Prescanned streets are cached in advance |
| Coding agent | **Codex** (CLI / IDE / cloud tasks) | Required, and worth 20% of the score. See §7 |

---

## 3. Repo layout

```
rom/
├── AGENTS.md                  ← this file
├── .env.example               ← OPENAI_API_KEY, OPENAI_MODEL, MAPILLARY_TOKEN
├── shared/
│   ├── types.ts               ← THE CONTRACT (TS). Change only with all 3 agreeing
│   └── schema.md              ← same contract in words, for the Python side
├── data/
│   ├── species.json           ← species knowledge base (A owns)
│   ├── mock/spots.json        ← fake output so B and C can start immediately
│   ├── mock/events.jsonl      ← fake scan event stream, replayable by B
│   └── cache/<streetId>.json  ← one SpotsFile per scanned street (prescanned demo streets committed)
├── pipeline/                  ← Person A (Python)
│   ├── street.py              ← click point → full OSM way → clip to ~800 m → sample every 25 m
│   ├── fetch.py               ← per point: nearest Mapillary photo, aerial crop; per street: buildings, stops, stations
│   ├── scan.py                ← vision model → SpotConditions (async, ~8 at once)
│   ├── recommend.py           ← rules → size, species, priority; AI writes reason
│   ├── future_images.py       ← "10 years later" for top spots of prescanned streets
│   ├── prescan.py             ← CLI: scan the 3–5 demo streets into data/cache/
│   └── api.py                 ← FastAPI: POST /scan, GET /scan/{id}/events (SSE), POST /survival
├── web/                       ← Person B owns the shell; Person C owns web/src/sim + web/src/features
│   ├── src/map/               ← B: Map3D, DroneFlight, Pins, InfoCard, layout
│   ├── src/sim/               ← C: shade.ts, growth.ts (+ tests)
│   └── src/features/          ← C: SurvivalCheck, SponsorReport, sliders
└── docs/
    ├── CODEX_LOG.md           ← every meaningful Codex task (see §7)
    └── DECK_NOTES.md
```

---

## 4. The contract (`shared/types.ts`)

All three workstreams code against this. **Person A creates `data/mock/spots.json` matching it in the first 20 minutes** so B and C never wait.

```ts
export type SpotSize = "large" | "medium" | "small" | "none";

export interface SpotConditions {
  pavementWidthM: number | null;   // estimated from street photo
  overheadWires: boolean;
  driveway: boolean;
  floodRisk: "low" | "medium" | "high";
  nearBusStopM: number | null;     // distance to nearest bus stop
  nearStationM: number | null;     // distance to nearest BTS/MRT entrance
}

export interface Species {
  id: string;                      // "inthanin"
  thaiName: string;                // "อินทนิล"
  latin: string;                   // "Lagerstroemia speciosa"
  native: boolean;
  matureHeightM: number;           // approximate
  canopyRadiusM: number;           // approximate, at maturity
  floodTolerant: boolean;
  underWiresOk: boolean;
}

export interface Spot {
  id: string;                      // "spot-014"
  lng: number;
  lat: number;
  size: SpotSize;
  conditions: SpotConditions;
  speciesId: string | null;        // null when size === "none"
  reason: string;                  // AI-written, 1–2 sentences, English (+ optional Thai)
  priority: number;                // 0–100, higher = plant first
  streetPhoto: string;             // path under data/raw/photos/
  futureImage?: string;            // "10 years later" illustration
}

export interface SpotsFile {
  streetId: string;                // OSM way id
  streetName: string;
  generatedAt: string;             // ISO time
  spots: Spot[];
  species: Species[];
}

// ---- Live scan ----
export interface ScanRequest {
  lng: number;                     // where the user clicked
  lat: number;
  maxLengthM?: number;             // default 800
}

export interface ScanStarted {
  scanId: string;
  streetId: string;                // OSM way id, used as the cache key
  streetName: string;              // "Soi Sukhumvit 71"
  line: GeoJSON.LineString;        // the clipped stretch, so B can fly the drone along it
  totalPoints: number;             // for the progress bar
  cached: boolean;                 // true = events will arrive instantly from cache
}

// Events streamed on GET /scan/{scanId}/events (SSE, `event:` name = `type`)
export type ScanEvent =
  | { type: "progress"; done: number; total: number; stage: "fetching" | "scanning" }
  | { type: "spot"; spot: Spot }
  | { type: "no_photo"; lng: number; lat: number }   // point skipped, no Mapillary image nearby
  | { type: "done"; file: SpotsFile }
  | { type: "error"; message: string };

export interface SurvivalCheck {
  spotId: string;
  verdict: "alive" | "stressed" | "dead" | "unclear";
  advice: string;                  // "Water twice a week until the rains"
  confidence: number;              // 0–1
}
```

---

## 5. The 3-way split

Each person owns one folder. **Don't edit another person's folder.** If you need something from it, ask in the group chat. Each person runs their own Codex sessions on their own folder.

### Person A: Data & AI pipeline + live scan API (Python) → `pipeline/`, `data/`
Goal: click point in, a stream of `Spot`s out, fast and reliable.

1. **First 20 min:** write `shared/schema.md`, a realistic `data/mock/spots.json` (about 15 spots, all sizes) and `data/mock/events.jsonl` (the same spots as a `ScanEvent` sequence) → push.
2. `street.py`: Overpass `way(around:20,lat,lng)[highway]` → pick the nearest way → take ~400 m either side of the click (max `maxLengthM`) → sample a point every 25 m.
3. `fetch.py`: per point, the nearest Mapillary image within ~20 m (`graph.mapillary.com/images?bbox=…`). Per street, buildings (`height` or `building:levels` × 3 m), bus stops and stations from Overpass, once per scan.
4. `scan.py`: async, ~8 at once. Send the street photo (+ aerial crop) to the vision model and ask for **JSON only**, matching `SpotConditions`. Validate it, and retry once.
5. `species.json` + `recommend.py`: rules in §8 → `size`, `speciesId`, `priority`. Then the AI writes `reason` from the facts (the rules pick the species, never the AI).
6. `api.py`:
   - `POST /scan` (`ScanRequest`) → `ScanStarted`. If `data/cache/<streetId>.json` exists, replay it instantly (`cached: true`).
   - `GET /scan/{id}/events`: SSE stream of `ScanEvent`s. Emit each `spot` the moment it's ready, then `done`, and write the cache file.
   - `POST /survival` (multipart photo + `spotId`) → `SurvivalCheck`.
   - CORS for the Vite dev port.
7. `prescan.py`: scan the 3–5 demo streets into `data/cache/` and commit them. Add `future_images.py` output for their top 3 spots.
8. **Done =** clicking a new street streams its first pin in under 10 s and the full 800 m in under 60 s. Prescanned streets replay instantly. `/survival` responds in under 10 s.

### Person B: 3D map, street picking & demo shell (TypeScript/React) → `web/` (except `src/sim`, `src/features`)
Goal: the part judges see first. It must look great and never break.

1. Vite + React + TS app and a MapLibre map on Bangkok (OpenFreeMap style) with 3D buildings extruded by height.
2. **"Scannable streets" layer:** Mapillary coverage tiles drawn as a subtle overlay, so judges click streets that have photos.
3. **Click to scan:** on a road click, show a "Scan this street" popup, then `POST /scan`. Draw `ScanStarted.line` as a glowing line and add a progress bar using `totalPoints`.
4. `DroneFlight`: the camera follows the line (pitch about 60°) **in step with incoming events**: keep it just ahead of the newest pin. For cached scans, play a smooth fixed-speed flight.
5. `Pins`: added live on each `spot` event, coloured by `size` (green large / yellow medium / orange small / grey none) and sized by `priority`, with a small "pop" animation.
6. `InfoCard`: the street photo, species (Thai + Latin), conditions, reason, priority and the future image if any.
7. Left panel: street name, counts per size, ranked list, a **"Demo streets"** shortcut list (the cached ones), and slots for C's sliders and survival panel.
8. **Mock mode** (`?mock=1`): replay `data/mock/events.jsonl` with delays, so B can build all of this before A's API exists.
9. **Done =** click a street, live pins, drone follow, card and ranked list all work against the real API. Demo-street shortcuts work offline. **Backup video** recorded by 17:00.

### Person C: Simulation & product features (TypeScript) → `web/src/sim/`, `web/src/features/`
Goal: the parts that make Rom more than a map. This is where the innovation score comes from.

1. `sim/shade.ts`: `shadowPolygon(spot, species, date, ageYears) → GeoJSON Polygon`.
   - SunCalc gives `{azimuth, altitude}` for the spot's lat/lng at that date and time.
   - Tree height at that age is taken from `growth.ts`. Shadow length = height / tan(altitude), pointing opposite the sun.
   - Canopy circle (Turf `circle`) moved by the shadow offset. Return nothing when the sun is below the horizon.
   - **Unit tests** for noon (short shadow), late afternoon (long shadow pointing east) and night (none).
2. `sim/growth.ts`: `heightAt(species, years)` and `canopyAt(species, years)`. Simple saturating curve to the mature size.
3. `features/TimeSlider` (06:00–18:30, default date 15 April) and `features/YearsSlider` (0–15). Both redraw the shadow layer through a map layer B exposes (`setShadeGeoJSON(fc)`).
4. **Shade-hours score:** for each spot, count the hours between 09:00 and 17:00 when its shadow overlaps a 15 m buffer around the nearest bus stop or station path. Show it in the InfoCard slot B provides.
5. `features/SurvivalCheck`: upload a photo, call `POST /survival`, show the verdict badge and advice. Mock the response until A's API is up.
6. `features/SponsorReport`: pick 3 spots, then a printable page showing sponsor name, trees, species, shade-hours/day, survival status and est. CO₂/yr (state the factor used and label it "estimate").
7. **Done =** sliders move real shadows, tests pass, survival check works live, sponsor report renders.

### Shared, at the end (all 3)
- **16:30:** feature freeze. Only fixes from here.
- **16:30–17:15:** deck (§9). A writes impact/data slides, B records the demo video, C writes the Codex slide from `docs/CODEX_LOG.md`.
- **17:15:** final push, check repo README, submit by **17:30**.

---

## 6. Timeline

| Time | A (pipeline) | B (map) | C (sim/features) |
|---|---|---|---|
| Start, 20 min | Pick the demo streets together. Mock `spots.json` + `events.jsonl`, `schema.md` | Vite app, Bangkok map, 3D buildings | Repo `web/src/sim` skeleton, test runner |
| +20 min to +2 h | street.py + fetch + scan for one point end to end | Click-to-scan UI + pins + card on mock replay | shade.ts + tests, growth.ts |
| +2 h to +3.5 h | recommend + reasons, `/scan` + SSE streaming, cache | Coverage layer, drone follow, ranked list, switch to real API | Sliders wired to the map, shade-hours |
| +3.5 h to 16:30 | `/survival`, prescan demo streets, future images, speed tuning | Demo-street shortcuts, polish, backup video | SurvivalCheck live, SponsorReport |
| 16:30 to 17:30 | Deck + submit (all) | | |

**Order matters:** get **one street fully working end to end first** (click → pins → card → shade). Then make it fast and add the prescans.

**Choosing the 3–5 demo streets:** streets with a BTS/MRT station, bus stops, mixed pavement widths and some known flooding. Check Mapillary coverage first, because a street with no photos can't be scanned.

---

## 7. Using Codex (20% of the score)

Judges score **how** we used Codex, so make it visible:

1. **Codex builds the code.** Each person drives Codex on their own folder. Give it whole tasks (e.g. "Implement `sim/shade.ts` to match `shared/types.ts`, with vitest tests for noon, 17:00 and night"), not single lines.
2. **Parallel cloud tasks:** run independent tasks at the same time (e.g. A: `fetch.py`, B: `InfoCard`, C: `growth.ts`), then review and merge.
3. **Codex writes the tests,** at least for `shade.ts`, `growth.ts` and `recommend.py` rules.
4. **Commit convention:** commits mostly written by Codex start with `codex:`, e.g. `codex: add shadow polygon + tests`. Human fixes start with `fix:` / `feat:`.
5. **Log every meaningful task** in `docs/CODEX_LOG.md`:

   ```
   ## 11:40 · C · shade.ts
   Prompt: <short summary or paste>
   Result: worked first try / needed 2 fixes
   What we changed: <e.g. Codex used degrees, SunCalc returns radians>
   ```
6. **Deck slide "How we built with Codex":** % of commits by Codex, 2–3 screenshots, one example where it went wrong and how we caught it.

### Rules for Codex in this repo
- Read `shared/types.ts` before writing code that produces or consumes spots. **Never change it** unless the task explicitly says so.
- Stay inside the folder the task names.
- Python: 3.11, type hints, `requests`, `shapely`, `openai`, `fastapi`. Read keys from `.env`, never hard-code them.
- Web: TypeScript strict, React function components, MapLibre GL JS, SunCalc, Turf. No other map libraries.
- AI calls must ask for **JSON only**, validate the result, and retry once on failure.
- Don't add a database, auth, or new frameworks.
- The prescanned streets in `data/cache/` must always replay without network or AI calls. The live scan is extra on top of that.
- Every external call (Overpass, Mapillary, OpenAI) has a timeout. On failure it emits an `error` / `no_photo` event instead of crashing the stream.

---

## 8. Species rules (A implements, C uses sizes)

Apply them in this order. Natives first, and mix species along a street (avoid more than 2 of the same species in a row).

| Condition | Result |
|---|---|
| pavement < ~1.5 m | `size: "none"`. Suggest a planter or climbing plant |
| overhead wires | `small` only → **jik** (จิก, flood-tolerant) or **sok** (โสก) |
| floodRisk high | prefer flood-tolerant → **jik**, **inthanin** (อินทนิล), **wa** (หว้า) |
| pavement ≥ ~3 m, no wires | `large` → **yang na** (ยางนา), **pradu** (ประดู่), **yom hin** (ยมหิน), **tamarind** (มะขาม) |
| otherwise | `medium` → **inthanin**, **pikul** (พิกุล), **wa**, **ratchaphruek** (ราชพฤกษ์) |
| near bus stop / station | raise `priority` and pick the largest canopy that fits |
| avoid | Ficus next to pavements, rain tree / yang na under wires, invasive *Leucaena* |

Heights and canopy sizes in `species.json` are **approximate**. Say "to be verified with the BMA Environment Dept / Royal Forest Dept and MEA wire clearances" in the deck.

---

## 9. Submission checklist (deck + repo by 17:30)

- [ ] Problem statement (Bangkok heat, tree cover −10.5%, survival unknown)
- [ ] Target users (district offices, residents, sponsors)
- [ ] Solution + live demo (judge clicks a street → live pins + drone → pin card → shade slider → survival upload; fall back to a prescanned street if wifi fails)
- [ ] Working prototype link / video backup
- [ ] **Use of Codex** slide (§7)
- [ ] Potential impact (shade-hours on walking routes, survival tracking)
- [ ] Scalability (any district → any Thai city → SE Asia; drones refresh the data; sponsors fund it)
- [ ] Prior work named honestly (Google Tree Canopy Lab, WRI, BMA Smart Tree Inventory) and how Rom differs
- [ ] What's simulated vs real, stated clearly

## 10. Setup

```bash
cp .env.example .env          # add OPENAI_API_KEY, OPENAI_MODEL, MAPILLARY_TOKEN
# Person A
cd pipeline && python -m venv .venv && source .venv/bin/activate
pip install requests shapely openai fastapi uvicorn python-multipart python-dotenv
uvicorn api:app --reload --port 8000
# Person B / C
cd web && npm install && npm run dev
```
