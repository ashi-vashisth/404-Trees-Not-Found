# Run the drone survey with AI review

From the repository root, install the Python dependencies and prepare the server configuration.

```sh
python3.11 -m venv pipeline/.venv
source pipeline/.venv/bin/activate
python -m pip install -r web/requirements.txt
cp -n .env.example .env
```

Set `OPENAI_API_KEY` in the root `.env`. The whole-site reviewer defaults to `gpt-4.1-mini`. To override it, set `OPENAI_MODEL` to a model that accepts images and JSON output. Live street-photo scans require both `OPENAI_MODEL` and `MAPILLARY_TOKEN`. The keys stay on the Python server. Start the combined API from the repository root.

```sh
python -m uvicorn web.survey_api:app --host 127.0.0.1 --port 8000
```

In a second terminal, from the same repository root:

```sh
cd web
npm ci
npm run dev
```

Open the URL Vite prints and select **Start survey**. At completion the browser submits all 1,000 cell classifications and planting positions for one model review. The server checks each proposed row and column against the submitted grid. OpenAI selects a field check and flags visible concerns. The server includes a north-up Esri image of the survey boundary when available. The report identifies which evidence the model received. Use **Retry AI review** after correcting a key or network error. Replaying a flight requests another review. The `MOCK=1` server setting replays street scans and survival checks. Whole-site reviews require the configured model.

Vite proxies `/api/*` to the Python server in development. A static deployment needs the same reverse proxy, stripping the `/api` prefix.

OpenCV analyzes available aerial images and Tree Doctor photo uploads, even in mock mode. It measures green-pixel share, mean brightness and Laplacian variance on a frame scaled to at most 800 pixels per side. These describe image appearance. Tree health uses the separate survival check.

On the Thailand homepage, **Check a photo** opens the tree-health upload. Submitting a photo calls the live model via `POST /tree/health`, including when the street demo uses mock data. The response gives a visual observation and a care step. Unclear photos can be submitted again with a closer view.
