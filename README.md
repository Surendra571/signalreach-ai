# SignalReach AI

**Turn public prospect signals into personalised, evidence-backed outreach.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?logo=vite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Tavily](https://img.shields.io/badge/Search-Tavily-6554E8)
![Claude API](https://img.shields.io/badge/AI-Anthropic%20Claude-17172A)

SignalReach AI is a full-stack, human-in-the-loop B2B prospect research and personalised outreach platform built for Sales Development Representatives (SDRs) and Account Executives. It automates public-web research, extracts verifiable buying signals, scores them deterministically in Python, generates evidence-grounded email drafts, and enforces explicit human review before any draft is approved.

---

## Problem Statement

B2B SDRs spend significant manual time piecing together prospect context before writing outreach:
- Manual prospect research across newsrooms, job boards, and company blogs is slow.
- Important company announcements and operational signals are scattered across many sources.
- Generic outbound templates yield low relevance and poor reply rates.
- Unverified AI-generated emails risk fabricating funding rounds, hiring plans, or stale events.
- Research notes and draft approval workflows are often disconnected.

---

## Solution

SignalReach AI connects public-web research directly to verified, human-approved outreach:

1. **Enter prospect and company details** along with product and pain-point context.
2. **Search public web sources** across targeted intelligence categories using Tavily.
3. **Collect and deduplicate sources** by normalized URL and SHA-256 content hash.
4. **Extract structured buying signals** directly supported by source snippets via Claude.
5. **Calculate a deterministic 100-point signal score** in Python.
6. **Identify the strongest outreach opportunity** from scored signals.
7. **Generate a concise personalised outreach draft** via Claude.
8. **Verify generated claims** against collected evidence (flagging unsupported numbers/claims, stale-as-recent framing, conflicts, or insufficient evidence).
9. **Human review & approval**: the SDR edits, approves, or rejects the draft with a full database audit trail.

> **Human-in-the-Loop Safeguard:** SignalReach AI **does not automatically send emails**. Explicit human approval is mandatory, and drafts with `insufficient_evidence` cannot be approved.

---

## Key Features

- **Prospect Management CRM**: Create, search, filter, sort, paginate, bulk-delete, CSV-import/export, and segment prospects (`/prospects`).
- **Public Web Research (Tavily)**: Targeted queries covering company news, funding, hiring, leadership changes, technology initiatives, and operational challenges.
- **Source Collection & Deduplication**: Persists source title, normalized URL, publisher, publication date, retrieval timestamp, snippet, and SHA-256 `content_hash` with unique constraints per run.
- **AI Signal Extraction (Claude)**: Pydantic-validated JSON extraction (`SignalExtractionOutput`) requiring a matching `source_url` and token overlap with collected source text.
- **Deterministic Signal Scoring**: Transparent Python scoring across Relevance (`/40`), Freshness (`/25`), Credibility (`/20`), and Specificity (`/15`).
- **Personalised Outreach & Verification**: Single-draft generation (`GeneratedOutreachOutput`) with automatic one-time regeneration if verification flags unsupported claims.
- **Stale & Conflicting Evidence Detection**: Identifies contradictory signals (e.g., hiring vs. hiring freeze) and prevents events older than 180 days from being framed as recent.
- **Live Research Progress (SSE)**: Streams persisted `ResearchEvent` records over Server-Sent Events with automatic reconnect recovery on page refresh.
- **Research History & Analytics**: Filterable run history (`/research-history`) and 7/30/90-day analytics (`/analytics`).
- **Draft Editing, Approval & Audit Trail**: Every generation, edit, approval, and rejection is recorded in `review_actions`.
- **Idempotent Retry & Error Preservation**: Failed runs preserve already-collected sources and signals so retries resume without duplicating records.

---

## Application Screenshots

Screenshots have not been captured yet. A checklist of recommended screenshots to capture is tracked in [docs/screenshots/README.md](docs/screenshots/README.md):

1. Overview Dashboard (`/dashboard`)
2. Prospects Management (`/prospects`)
3. Start New Research (`/research/new`)
4. Live Research Run (`/research/:runId/live`)
5. Research Results (`/research/:runId/results`)
6. Outreach Review (`/drafts/:draftId`)

---

## Architecture

### System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite<br/>(Tailwind CSS + TanStack Query)"] -->|REST & SSE| API["FastAPI Backend<br/>(Pydantic v2)"]
    API --> RS["research_service.py"]
    API --> SE["signal_extractor.py"]
    API --> SC["scoring_service.py"]
    API --> PS["personalization_service.py"]
    API --> VS["verification_service.py"]
    RS -->|Web Search| TAV["Tavily Search API"]
    SE -->|Structured JSON| CLD["Anthropic Claude API"]
    PS -->|Draft JSON| CLD
    API -->|SQLAlchemy 2.0 + Alembic| DB[("PostgreSQL / Neon")]
```

### Core Workflow

```mermaid
flowchart LR
    A["Prospect Input"] --> B["Tavily Research"]
    B --> C["Source Collection"]
    C --> D["Claude Signal Extraction"]
    D --> E["Deterministic Scoring"]
    E --> F["Outreach Generation"]
    F --> G["Evidence Verification"]
    G --> H["Human Review"]
```

---

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 18 + TypeScript | Multi-screen B2B SaaS user interface |
| Build Tool | Vite 6 | Fast dev server and production bundling |
| Styling | Tailwind CSS 3 | Utility-first design system |
| Routing & Data | React Router v7 + TanStack Query v5 | Client routing, caching, and API state |
| Backend | Python 3.12+ + FastAPI | Async REST APIs and SSE streaming |
| Validation | Pydantic v2 + pydantic-settings | Request/response and AI JSON validation |
| ORM | SQLAlchemy 2.0 | Typed relational database models |
| Migrations | Alembic | Versioned PostgreSQL schema migrations |
| Database | PostgreSQL (Neon) | Persistent storage for prospects, runs, sources, signals, drafts, and audits |
| Web Research | Tavily Search API | Public-web source discovery |
| AI | Anthropic Claude API | Signal extraction and outreach generation |
| Live Updates | SSE (`sse-starlette`) | Real-time research stage streaming |
| Deployment | Vercel + Render + Docker | Frontend hosting, backend/DB hosting, and local containerization |

---

## Signal Scoring Methodology

All signal scores are calculated deterministically in Python (`backend/app/services/scoring_service.py`), never invented by the LLM:

| Component | Max Points | Purpose & Rules |
|---|---|---|
| **Relevance** | **40** | Bounded AI relevance (`0–30`) plus keyword overlap against product name, value proposition, and target pain points (`0–10`). |
| **Freshness** | **25** | `≤30 days`: 25, `31–90 days`: 20, `91–180 days`: 14, `181–365 days`: 8, `>365 days`: 3, `Unknown date`: 10 (never receives max freshness). |
| **Credibility** | **20** | Tier-1 press/filings (`reuters.com`, `sec.gov`, `techcrunch.com`, etc.): 20, Official company domain: 18, Tier-2 platforms (`greenhouse.io`, `github.com`, etc.): 14, General web: 10. |
| **Specificity** | **15** | Concrete metrics/numbers and evidence length combined with bounded AI specificity. |
| **Total** | **100** | Exact sum of all four validated components, stored with a per-component `score_explanation` JSON object. |

**Signal Strength Classifications** (implemented in `ScoreIndicator.tsx` and `/api/analytics`):
- **Strong:** `70–100`
- **Moderate:** `45–69`
- **Weak:** `0–44`

---

## Project Directory Structure

```text
signalreach-ai/
├── backend/
│   ├── alembic/
│   │   ├── versions/0001_initial_schema.py
│   │   └── env.py
│   ├── app/
│   │   ├── api/            # health.py, prospects.py, research.py, drafts.py
│   │   ├── integrations/   # tavily_client.py, claude_client.py
│   │   ├── models/         # prospect.py, research_run.py, source.py, signal.py, outreach_draft.py, review_action.py, research_event.py
│   │   ├── schemas/        # prospect.py, research.py, signal.py, draft.py
│   │   ├── services/       # research_service.py, signal_extractor.py, scoring_service.py, personalization_service.py, verification_service.py
│   │   ├── tests/          # conftest.py + 4 pytest modules (22 tests)
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── logging_config.py
│   │   ├── main.py
│   │   └── seed_demo.py
│   ├── .env.example
│   ├── alembic.ini
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/            # client.ts
│   │   ├── components/     # AppLayout, MetricCard, StatusBadge, ScoreIndicator, EvidenceCards, ConfirmationModal, etc.
│   │   ├── pages/          # OverviewPage, ProspectsPage, NewResearchPage, LiveResearchRunPage, ResearchResultsPage, DraftReviewsPage, OutreachReviewPage, ResearchHistoryPage, AnalyticsPage, SettingsPage
│   │   ├── services/       # prospectService, researchService, draftService, analyticsService, settingsService
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── tailwind.config.js
│   └── vercel.json
├── docs/
│   ├── screenshots/README.md
│   ├── PRD.md
│   ├── API_DOCUMENTATION.md
│   ├── API_INTEGRATION_AUDIT.md
│   ├── BACKEND_AUDIT.md
│   ├── END_TO_END_ACCEPTANCE_REPORT.md
│   ├── FINAL_AUDIT_REPORT.md
│   ├── FRONTEND_AUDIT.md
│   ├── FRONTEND_IMPLEMENTATION.md
│   └── FRONTEND_TEST_REPORT.md
├── .dockerignore
├── .gitignore
├── DEPLOYMENT.md
├── docker-compose.yml
├── render.yaml
└── README.md
```

---

## Prerequisites

- **Git**
- **Python 3.12+**
- **Node.js 20+** and **npm**
- **PostgreSQL** (local instance or [Neon](https://neon.tech) serverless PostgreSQL)
- **Tavily API Key**
- **Anthropic Claude API Key** (with active API credits)

---

## Local Installation

### Windows PowerShell

```powershell
# 1. Clone the repository
git clone https://github.com/Surendra571/signalreach-ai.git
cd signalreach-ai

# 2. Backend setup
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your DATABASE_URL, TAVILY_API_KEY, and CLAUDE_API_KEY

# 3. Run database migrations and seed demo prospects
alembic upgrade head
python -m app.seed_demo

# 4. Start FastAPI backend
uvicorn app.main:app --reload --port 8000
```

In a second terminal:

```powershell
# 5. Frontend setup
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

### macOS / Linux

```bash
git clone https://github.com/Surendra571/signalreach-ai.git
cd signalreach-ai/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python -m app.seed_demo
uvicorn app.main:app --reload --port 8000
```

In a second terminal:

```bash
cd signalreach-ai/frontend
npm install
cp .env.example .env
npm run dev
```

### Docker (Alternative)

```powershell
docker compose up --build
```

---

## Environment Variables

### Backend (`backend/.env` — see `backend/.env.example`)

| Variable | Purpose | Required | Example Placeholder |
|---|---|---|---|
| `APP_NAME` | Application display name | No | `SignalReach AI` |
| `ENVIRONMENT` | Runtime environment (`development` / `production`) | No | `development` |
| `LOG_LEVEL` | Structured JSON log level | No | `INFO` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | Yes | `http://localhost:5173,http://127.0.0.1:5173` |
| `DATABASE_URL` | PostgreSQL connection string | Yes | `postgresql+psycopg://postgres:postgres@localhost:5432/signalreach` |
| `TAVILY_API_KEY` | Tavily Search API key | Yes (live search) | `tvly-your-api-key` |
| `CLAUDE_API_KEY` | Anthropic Claude API key | Yes (live AI) | `sk-ant-your-api-key` |
| `CLAUDE_MODEL` | Anthropic model identifier | No | `claude-sonnet-4-20250514` |

### Frontend (`frontend/.env` — see `frontend/.env.example`)

| Variable | Purpose | Required | Example Placeholder |
|---|---|---|---|
| `VITE_API_BASE_URL` | Backend FastAPI base URL | Yes | `http://localhost:8000` |

> **Security Warning:** Never commit `.env` files to Git or place `TAVILY_API_KEY`, `CLAUDE_API_KEY`, or `DATABASE_URL` in frontend code.

---

## Running the Application

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:8000`
- **Swagger UI:** `http://localhost:8000/docs`
- **Health Check:** `GET http://localhost:8000/api/health` (returns API status, database connectivity, and whether Tavily/Claude keys are configured without exposing secrets).

---

## API Documentation

Full request and response schemas are documented in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) and interactive Swagger UI (`/docs`). Summary of primary endpoints:

| Category | Method & Path | Purpose |
|---|---|---|
| Health | `GET /api/health` | Backend, PostgreSQL, and API key configuration status |
| Dashboard | `GET /api/dashboard/stats` | Aggregated KPIs, recent activity, top signal insight |
| Analytics | `GET /api/analytics?days=30` | Time-windowed research and draft metrics |
| Prospects | `POST /api/prospects`, `GET /api/prospects`, `GET/PUT/DELETE /api/prospects/{id}` | Prospect CRUD and search |
| Research | `POST /api/research/run`, `GET /api/research`, `GET /api/research/{run_id}` | Queue runs, list history, inspect run details & sources |
| SSE & Retry | `GET /api/research/{run_id}/events`, `POST /api/research/{run_id}/retry` | Live stage streaming and idempotent retry |
| Signals | `GET /api/research/{run_id}/signals`, `GET /api/signals/{signal_id}` | Scored signals and component explanations |
| Drafts | `POST /api/drafts/generate`, `GET /api/drafts`, `GET/PUT /api/drafts/{draft_id}` | Generate, list, inspect, and edit drafts |
| Review | `POST /api/drafts/{draft_id}/approve`, `POST /api/drafts/{draft_id}/reject` | Mandatory human approval/rejection with audit logging |

---

## External Integrations

- **Tavily Search API (`backend/app/integrations/tavily_client.py`)**: Executes targeted queries across 7 intelligence categories, normalizes URLs, filters non-HTTP(S) links, deduplicates by URL and `content_hash`, uses a 30s timeout, and retries up to 3 times with exponential backoff on `429` and `5xx`.
- **Anthropic Claude API (`backend/app/integrations/claude_client.py`)**: Extracts structured signals (`SignalExtractionOutput`) and generates outreach drafts (`GeneratedOutreachOutput`) with Pydantic validation, 30s timeout, bounded retries on `429`/`5xx`/malformed JSON, and fast-fail on `400`/`401`. Live Claude execution requires an active Anthropic account with sufficient API credits.

---

## Testing

### Backend Unit & Integration Tests (Mocked External APIs)

```powershell
cd backend
pytest app/tests -v
```

Latest verified run: **22 passed in 4.10s** (uses isolated in-memory SQLite and mocked Tavily/Claude clients).

### Frontend TypeScript Check & Production Build

```powershell
cd frontend
npm run build
```

Latest verified run: **`tsc -b && vite build` passed** (`1661` modules transformed).

### Verification Status Summary (from [docs/END_TO_END_ACCEPTANCE_REPORT.md](docs/END_TO_END_ACCEPTANCE_REPORT.md))

- **Neon PostgreSQL Migrations**: **PASS** — `alembic upgrade head` (`0001_initial`) applied cleanly; all 8 tables verified.
- **Live Tavily Integration**: **PASS** — Live research run persisted 24 deduplicated sources and 8 `ResearchEvent` records to Neon PostgreSQL; SSE replayed events cleanly.
- **Live Claude Integration**: **BLOCKED** — Authentication succeeded, but Anthropic returned `HTTP 400: Your credit balance is too low to access the Anthropic API`. Live Claude extraction and outreach generation have not yet completed end-to-end.
- **Browser Testing**: **PARTIAL** — All 7 primary SPA routes returned HTTP `200`, while automated Chrome DevTools MCP testing could not attach (`DevToolsActivePort` unavailable); manual browser QA remains necessary.

---

## Edge Cases & Reliability

- **No meaningful public information**: Sources are saved, zero signals are fabricated, and status becomes `insufficient_evidence` (approval blocked).
- **Conflicting sources**: Contradictory signals (e.g., hiring vs. hiring freeze) are retained, flagged as `conflicting_evidence`, and routed to `needs_review`.
- **Stale information**: Events older than 180 days receive reduced freshness scores and are flagged if described as recent.
- **Duplicate research / sources**: Normalized URL and `content_hash` constraints prevent duplicate sources; repeated approvals are idempotent.
- **External API failures & retries**: Errors are recorded on `ResearchRun`, collected sources/signals are preserved, and `POST /api/research/{run_id}/retry` resumes without duplicating saved records.

---

## Deployment

See [DEPLOYMENT.md](file:///d:/AI-ML-assements_2026/signalreach-ai/DEPLOYMENT.md) for the complete guide using [render.yaml](file:///d:/AI-ML-assements_2026/signalreach-ai/render.yaml) (Render backend + PostgreSQL) and [frontend/vercel.json](file:///d:/AI-ML-assements_2026/signalreach-ai/frontend/vercel.json) (Vercel frontend):

- **Backend (Render)**: Runs `pip install -r requirements.txt && alembic upgrade head` and starts `uvicorn app.main:app --host 0.0.0.0 --port $PORT` with health check `/api/health`. Configure `DATABASE_URL`, `TAVILY_API_KEY`, `CLAUDE_API_KEY`, and `CORS_ORIGINS`.
- **Frontend (Vercel)**: Root directory `frontend`, framework preset `Vite`, environment variable `VITE_API_BASE_URL=https://<your-backend>.onrender.com`.
- **Public URLs**: Not yet deployed (`<pending-deployment>`).

---

## Demo Walkthrough

1. Open `/dashboard` to view real backend KPIs and recent activity.
2. Go to `/prospects` or `/research/new` and create a prospect with product context.
3. Click **Start Research** to watch live SSE stage updates on `/research/:runId/live`.
4. Open **View Results** (`/research/:runId/results`) to inspect collected Tavily source links and `/40 /25 /20 /15` signal score breakdowns.
5. Open **Open Draft Review** (`/drafts/:draftId`) to inspect evidence verification, edit subject/body, save changes, and approve (with confirmation) or reject (with reason).

> *Note: Live AI signal extraction and outreach generation during the demo require active Anthropic API credits on `CLAUDE_API_KEY`.*

---

## Security & Privacy

- API keys (`TAVILY_API_KEY`, `CLAUDE_API_KEY`) and `DATABASE_URL` remain strictly server-side in `backend/.env` and are excluded via `.gitignore`.
- Structured JSON logs redact common key/token patterns (`tvly-...`, `sk-ant-...`, `Bearer ...`).
- All API payloads and AI outputs are validated with Pydantic v2; SQLAlchemy ORM parameterizes all queries.
- Explicit human approval is required; automatic email sending is not implemented.

---

## Known Limitations

- Live Claude signal extraction and outreach generation are blocked until Anthropic API credits are added to `CLAUDE_API_KEY`.
- Manual browser QA across all 10 screens is still required (automated Chrome DevTools MCP was unavailable).
- Public Render/Vercel deployment has not yet been executed.

---

## Roadmap

- Top up Anthropic API credits and complete live end-to-end Claude verification.
- Complete manual browser QA across desktop and mobile viewports and capture screenshots in `docs/screenshots/`.
- Deploy backend to Render and frontend to Vercel, then verify `/api/health` in production.
- Record the five-minute live product demonstration video.

---

## Contributing & Licence

1. Fork or branch from `main`.
2. Run `pytest app/tests -v` (backend) and `npm run build` (frontend) before opening a pull request.
3. Do not commit `.env` files or secrets.

**Licence:** No licence file (`LICENSE`) has been specified in this repository.

---

## Author

- **GitHub:** https://github.com/Surendra571
- **Repository (target):** https://github.com/Surendra571/signalreach-ai *(local workspace; remote not yet configured)*
