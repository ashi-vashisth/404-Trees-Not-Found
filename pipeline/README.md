# Pipeline API

Run these commands from the repository root with Python 3.11.

```sh
python3.11 -m venv pipeline/.venv
source pipeline/.venv/bin/activate
python -m pip install -r pipeline/requirements.txt
```

For live scans and survival checks, copy the template and fill in
`OPENAI_API_KEY`, `OPENAI_MODEL`, and `MAPILLARY_TOKEN` in the root `.env` file.

```sh
cp -n .env.example .env
MOCK=0 python -m uvicorn pipeline.api:app --host 127.0.0.1 --port 8000
```

To replay the fixture stream without credentials, start the same API in mock mode.

```sh
MOCK=1 python -m uvicorn pipeline.api:app --host 127.0.0.1 --port 8000
```

## Prescan and illustrations

Candidate clicks near BTS On Nut, Phra Khanong and Ekkamai, in longitude/latitude
order. Start with the coverage check and replace any uncovered or duplicate
street clicks before running the prescan.

```sh
python -m pipeline.prescan --coverage-only --click 100.5996 13.7057 --click 100.5934 13.7138 --click 100.5855 13.7205
python -m pipeline.prescan --click 100.5996 13.7057 --click 100.5934 13.7138 --click 100.5855 13.7205
python -m pipeline.future_images
```

Commit the resulting `data/cache/` JSON, geometry and WebP files for offline replay.
