# Run the drone survey with AI review

From the repository root, install the Python dependencies and prepare the server configuration.

```sh
python3.11 -m venv pipeline/.venv
source pipeline/.venv/bin/activate
python -m pip install -r pipeline/requirements.txt
cp -n .env.example .env
```

Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the root `.env`. Choose an OpenAI model that accepts images and JSON output. Street-photo scans also use `MAPILLARY_TOKEN`. The keys stay on the Python server. Start the combined API from the repository root.

```sh
python -m uvicorn web.survey_api:app --host 127.0.0.1 --port 8000
```

In a second terminal, from the same repository root:

```sh
cd web
npm ci
npm run dev
```

Open the URL Vite prints and select **Start survey**. At completion the browser submits all 1,000 cell classifications and planting positions for one model review. The server includes a north-up Esri image of the survey boundary when available. The report identifies which evidence the model received. Use **Retry AI review** after correcting a key or network error. Replaying a flight requests another review. The `MOCK=1` server setting replays street scans only. Whole-site reviews require the configured model.

Vite proxies `/api/*` to the Python server in development. A static deployment needs the same reverse proxy, stripping the `/api` prefix.
