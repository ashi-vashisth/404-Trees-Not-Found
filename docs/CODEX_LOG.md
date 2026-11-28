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
