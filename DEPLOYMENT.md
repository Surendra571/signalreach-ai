# SignalReach AI — Deployment & Demo Guide

## 1. Backend & PostgreSQL Deployment (Render)

1. Push the `signalreach-ai` repository to GitHub.
2. In Render, create a new **Blueprint** pointing to your repository (uses `render.yaml`).
3. Render provisions:
   - `signalreach-db` (PostgreSQL)
   - `signalreach-backend` (FastAPI + Alembic migrations on build)
4. Set secret environment variables on `signalreach-backend`:
   - `TAVILY_API_KEY`
   - `CLAUDE_API_KEY`
   - `CORS_ORIGINS` (e.g., `https://your-app.vercel.app`)
5. Verify `GET https://<your-backend>.onrender.com/api/health` returns `"status": "ok"` and `"database": "connected"`.

## 2. Frontend Deployment (Vercel)

1. Import the GitHub repository in Vercel and set **Root Directory** to `frontend`.
2. Framework preset: **Vite**.
3. Set environment variable:
   - `VITE_API_BASE_URL=https://<your-backend>.onrender.com`
4. Deploy. `frontend/vercel.json` handles SPA client-side routing for React Router.

## 3. Five-Minute Live Demo Script

### Scenario 1: Happy Path (2.5 min)
1. Open **Overview** (`/`) to show real backend metrics.
2. Click **New Research Run** (`/new-research`).
3. Enter a real company prospect (e.g., Ramp or a known public tech company) and product context.
4. Click **Start Live Research** -> Watch **Live Research Run** (`/research/:runId`) stream all 9 stages via SSE. Refresh the page mid-run or post-run to show persisted stage recovery.
5. Open **Research Results** (`/research/:runId/results`) -> Inspect collected sources (with clickable URLs and publication dates) and scored signals (Relevance/40, Freshness/25, Credibility/20, Specificity/15).
6. Open **Outreach Review** (`/drafts/:draftId`) -> Edit the subject or opening line, click **Save Edits**, inspect the **Review Audit Trail**, and click **Approve Draft**.

### Scenario 2: Insufficient Evidence (1.5 min)
1. Launch a new research run for an obscure/non-existent domain (e.g., `Northridge Micro Precision Works` at `https://northridgemicro.example.com`).
2. Show that Tavily executes, sources (if any) are recorded, zero signals are fabricated, and the draft status becomes `insufficient_evidence` with a clear explanation of missing information. Approval is blocked.

### Scenario 3: API Failure & Idempotent Retry (1 min)
1. Show a failed run (e.g., simulated or rate-limited API failure) on `/research/:runId`.
2. Highlight that the error is recorded, previously collected sources/signals are preserved, and clicking **Retry Run** resumes cleanly without duplicating records.
