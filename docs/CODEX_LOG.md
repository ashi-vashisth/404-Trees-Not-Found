## 28 Nov 2026 · A · One-street vision scan

- Prompt — Implement Person A steps 2–4 and a CLI that prints Spots.
- Result — Added street resolution and sampling, imagery and OSM context fetching, and bounded asynchronous vision analysis. Compilation and mocked scan checks passed.
- What we changed — The CLI emits provisional Spots with neutral planting fields pending step 5. Live verification remains pending because dependencies could not be installed. GitHub DNS resolution blocked the push of 47b3366.

## Person B · Bangkok 3D map and mock replay

**Prompt** Build §5 steps 1, 3, 5, 6, 7, and 8 in mock mode using the shared TypeScript contract.

**Result** Added the Vite app, OpenFreeMap buildings, click-to-replay and progress, priority-sized pins, the InfoCard, and the ranked sidebar. The sidebar discovers committed cache files for demo shortcuts. Person C can call `setShadeGeoJSON` in `web/src/map/Map3D.tsx` and use the slider, survival, and shade-hours slots.

**What we changed** The event fixture supplies sample points, so the mock corridor follows those points. The InfoCard uses a placeholder for missing or failed photos.

**Verification** `npm run build` passed. Headless Chrome loaded the OpenFreeMap style and replayed all 34 events to 16/16 progress, displayed 15 pins, opened a species card with the photo placeholder, verified priority ordering, and restarted the replay.
A separate Chrome check verified the 3D extrusion layer, shade source updates, and the route click-to-replay popup.

## Person A · Step 5 · species rules

Applied the §8 rules using the existing ten species. Unknown widths and driveways receive no planting recommendation. For high flood risk, the rules prefer a flood-tolerant species, with wires limiting the choice to jik. Diversity avoids triples where the eligible species allow it. The model explains the fixed decision. All 16 rule tests passed.

## Person A · Step 6 · API

Added live and fixture SSE, offline cache lookup by street geometry, atomic cache file writes, CORS, and validated survival uploads. The mock API returned all 15 spot events, a no_photo event, done, and an unclear survival response without credentials. The 16 recommendation tests still pass.

## Person A · Step 7 · prescan and future images

Added a coverage-first prescan CLI and image editing for each cache's three highest-priority planting spots. Selected candidate clicks near BTS On Nut, Phra Khanong and Ekkamai. The coverage command stopped before contacting Mapillary because the root .env is absent. The image command stopped for the missing OpenAI key. No verified cache files or illustrations were produced.

## Person A · Step 8 · latency verification

Measured local Uvicorn over loopback on ten requests per path. Scan timings start before POST /scan and end at the first spot or done event. Cache lookup used a temporary copy of the mock SpotsFile, with MOCK=0 and no credentials. Times are median / maximum.

| Path | First pin | Full scan or response |
|---|---:|---:|
| Mock SSE | 1.15 / 7.85 ms | 1.58 / 8.44 ms |
| Offline cache SSE | 1.24 / 5.04 ms | 1.36 / 5.17 ms |
| Mock survival | — | 0.63 / 0.95 ms |
| Live scan, up to 800 m | Unmeasured | Unmeasured |
| Live survival | — | Unmeasured |

The real first-pin, 800 m and survival targets remain unverified because the root .env is absent. Coverage checks now need only the Mapillary token. Survival checks need only the OpenAI key and vision model. All 16 rule tests passed in the available Python 3.14 environment.

## Person A · API and cache follow-up

Verified all 16 rule tests and checked the FastAPI responses against the exact
mock fixture. Updated cache replay to preserve skipped samples as no_photo events.
Verified that a temporary cached fixture emits 15 spot events, one no_photo,
and done with the street resolver disabled. The three candidate coverage checks
and image generation remain blocked by the missing root .env credentials.

## Person B · Drone animation and scan guidance

**Prompt** Show the drone flying and scanning, and make the demo easier to follow.

**Result** The mock drone follows scan progress along the sampled route, with four animated rotors, a scan beam, and a pulsing footprint. The sidebar highlights the active step, and the map explains when to inspect the pins.

**Verification** The strict build passed. Chrome verified the drone moved, the active stage advanced to review, all 15 pins appeared, and replay reset the scan.

## 28 Nov 2026 · C · growth and shade simulation

- Prompt — Implement Person C §5 steps 1–2 under `web/src/sim`, with growth and shade-hour helpers plus fixture-based Vitest checks.
- Result — Added a saturating growth curve, SunCalc/Turf canopy shadows, an hourly Bangkok footpath shade estimate, a typed species catalog, and tests using `data/mock/spots.json`.
- What we changed — Shade hours use eight hourly samples from 09:00 through 16:00 Bangkok time; each checks overlap with a 15 m circle around the planting point as the footpath approximation.
- Verification — Test execution is pending: dependencies are not installed, the npm registry connection stalled, and the offline npm cache does not contain Turf. `npm install` could not complete in this environment.

## Person B · Make the scan interface easier to read

**Prompt** Rework the mock UI so viewers can understand the scan and results at a glance.

**Result** Moved the street and replay control into a persistent header, consolidated the live status on the map, and put pin colors and counts beside the ranked results. Spot details now lead with the recommendation and its reason. The phone layout puts the map ahead of the results.

**Verification** The strict build and simulation tests passed. Chrome verified the full replay, opening details from the map and ranked list, and the phone layout without horizontal overflow.

## Person B · Dark map workspace

**Prompt** Use the Hive demo as a visual reference for Rom.

**Result** Made the 3D Bangkok scene the focus, with a dark basemap, bright scan route, a scan status strip, and a compact planting results panel. The phone layout puts the scan scene ahead of the results.

**Verification** The strict build and four simulation tests passed. Chrome verified desktop replay, the phone layout, 3D building extrusions, route click-to-replay, and shade updates. Inspected the in-flight screenshot.

## Person B · 3D aircraft and street-level context

**Prompt** Replace the flat drone graphic with a 3D scan demo and show Street View for specific locations.

**Result** The quadcopter, scan cone, and ground footprint render in MapLibre's 3D scene. The aircraft is enlarged for visibility at corridor zoom. Added a low-angle camera control, clickable findings during replay, and a Google Street View link for each spot's coordinates. The panorama opens separately, and the scan findings still come from the mock fixture.

**Verification** The strict build and all four simulation tests passed. Chrome verified the 3D layer, low-angle control, nearby Street View URL, full replay, and phone layout. Inspected the in-flight render.

## Person B · Two Bangkok demo corridors

Added an illustrated corridor selector and a second, explicitly simulated scan on Rama I near Siam BTS. Siam uses a daylight map and three illustrative conditions. On Nut retains the night map and original fixture. Chrome verified Siam completion and switching to On Nut. Build and simulation tests passed.

## Person B · Standalone Siam diorama

Replaced live map styles and tiles with a bundled, illustrative Rama I streetscape. Three local fixtures drive the flight and findings. Chrome completed all three assessments and replayed the scene with external HTTP blocked. Production build and simulation tests passed.

## Person B · Street-level flight simulator

Built a new Three.js scene and chase camera for the default entry point. A simulated quadcopter inspects three planting sites over a 21-second flight. Textured shophouses, elevated rail, traffic, utilities, and the aircraft render locally. Scene-anchored findings, pause/resume, replay, and a final report are included. The map overview remains available at `?overview=1`.

Verified the rendered scene in desktop Chrome, including the controls and all three findings. The production build and four simulation tests passed.

## Person B · Bangkok fleet and satellite overview

Added four selectable simulated patrols across Bangkok. Select a marker to zoom to its route, then follow it into a street or open-land survey. The city view uses Google Maps hybrid imagery when Vite receives VITE_GOOGLE_MAPS_API_KEY for the Maps JavaScript API. Without that key it uses Esri World Imagery. Survey terrain and findings are illustrative.

Verified the Esri imagery, four markers, both flight types, findings and return-to-fleet in Chrome. Build and simulation tests passed. Google rendering remains unverified without a configured key.

## Person B · Formation surveys and planting zones

Replaced single-aircraft species recommendations in the flight demo with a five-drone formation, color-coded zone footprints and modeled planting capacities. Candidate totals assume 4–6 m spacing; review and exclusion zones have no counted capacity. Verified field and street estimates in Chrome, production build and simulation tests.

## Person B · Visible swarm coverage

Made the open-parcel survey the entry point and added street and city navigation. Five simulated aircraft sweep assigned lanes. Their footprints reveal survey cells once, and candidate area is accumulated from those cells. Findings use the modeled zone dimensions and classifications. Chrome verified pause, resume, 432 m² completion and replay. Six tests passed, including street and parcel coverage and reset checks.

## Person B · Real site geometry and full-boundary screening

Replaced repeated procedural terrain in the primary flight demo with four local OSM extracts and georeferenced Esri imagery. The eastern field now uses a mapped Lat Krabang meadow. Five parallel swaths cover a 160 × 100 m boundary, evaluating each 4 m cell as it is reached. Conservative map-based rules distinguish potential planting ground, mapped obstructions, and land needing inspection.

Verified all four complete surveys and per-cell explanations in Chrome. Candidate areas for R01 through R04 were 96, 0, 4512 and 96 square metres respectively. Production build and 12 tests passed. No live drone or image diagnosis was involved.

## Person B · Survey layout and street API connection

Moved flight controls below the map, grouped the site report into ground and shade views, and made site navigation scroll on small screens. The whole-site survey uses local mapped geometry. Street scan now submits the selected site's coordinates to FastAPI and renders its named SSE events, including skipped photos and errors. An offline replay remains selectable.

Verified the Lat Krabang survey and shade slider in Chrome. At 390 px both views fit without horizontal page overflow. With the real FastAPI server in mock mode, the browser received 15 assessed points and one skipped photo. Also exercised API failure and offline replay. The production build and 17 frontend tests passed.

## Person B · AI review of completed drone surveys

Added a combined FastAPI entry point under web/ that preserves the street pipeline and reviews a completed whole-site plan using a server-side OpenAI model. It submits the north-up classification grid, proposed positions and optional Esri aerial image, then displays the model's assessment and field check. The UI handles missing credentials and supports retry. Setup is in web/README.md.

Chrome verified that a Lat Krabang flight sent 1,000 cells and 31 positions to the running server. Checked the missing-key response, retry UI and review validation with a stub model. The production build and 17 frontend tests passed. No live OpenAI inference was run.

## Person B · Report layout balance

Widened the desktop report by up to 36 px and increased the size of the planting totals. On phones the map gives a little more vertical room to the first findings. Verified the split at 1440 px and 1152 px and that both headline metrics fit in the first screen on a 390 × 844 px phone. The production build passed.

## Person B · Highlight live planting findings

Grouped planned trees, potential planting area and scan progress in a dark green results panel. The larger live totals use pale green numerals with aligned digits. Checked desktop and phone layouts in Chrome and verified the production build.

## 28 Nov 2026 · Features built with Claude Code (not Codex)

For an honest count: these commits were written with Claude Code, not Codex, and use the `feat:` prefix. 24 of 31 commits before them were Codex (`codex:`).

| Commit | What | Why it was done outside Codex |
| --- | --- | --- |
| `e45aefc` | Real-map street view: satellite + OSM buildings, 4-drone formation, canopy-based tree capacity with tests | The Codex-built toy scene counted trees at 4–6 m spacing; capacity had to follow the species rules |
| `a148d2a` | Planting report and real-sun shadows on the Codex-built site survey | Joined B's survey with the shade simulation |
| `3051939` | Google-Maps-style labels, building facades | Feedback: judges could not tell where they were |
| `65cc732` | Thailand impact map (1,568 Bangkok sites), sponsor dashboard (sample data), drone survey of any site | Judge feedback: scale, "why Thailand", numbers for companies |

What went wrong and how we caught it: the custom-site survey restarted every frame because a new mission object was created on each render; found by checking the survey clock in the browser and fixed by creating the mission once.
