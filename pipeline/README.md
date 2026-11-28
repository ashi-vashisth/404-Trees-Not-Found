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
