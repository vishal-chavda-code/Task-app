# Task-app

A local-only personal task tracker: JIRA-style kanban + Gantt + cross-project portfoliouvicorn app.main:app --reload
 view. Single user, your data stays on your machine.

## Quickstart

```powershell
# from this folder
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
cd frontend; npm install; cd ..

# run (builds the frontend, then starts the backend)
.\dev.ps1
```

`dev.ps1` always rebuilds the SPA bundle before starting uvicorn so source changes
take effect on the next reopen. If you only changed Python, you can also run
`uvicorn app.main:app --reload` directly.

Open http://localhost:8000.

## AI (optional)

Copy `.env.example` to `.env` and fill in **all three** vars to enable the LLM helper:

```
LLM_API_KEY=...
LLM_BASE_URL=https://your-internal-ai.example.com/v1
LLM_MODEL=your-model-name
```

- Leave all three blank (or delete `.env`) → app runs without AI, silently.
- Set some but not all → app runs without AI, logs a warning naming the missing vars at startup.
- Set all three → AI classification and chat features are enabled.

Check status: `GET /healthz` returns `{"ai_enabled": true|false}`.

There is no hardcoded LLM endpoint. The app will never call any external host unless you explicitly set `LLM_BASE_URL` to one. Accepts any OpenAI-compatible endpoint (Ollama, OpenRouter, LM Studio, Azure, vLLM, Anthropic, etc.).

## Layout

See `app/` for source. SQLite DB is created at `data/tasks.db` on first run.
