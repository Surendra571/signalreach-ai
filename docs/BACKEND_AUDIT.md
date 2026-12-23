# SignalReach AI — Backend, Database & Security Audit

## 1. Architecture & Code Quality
- **FastAPI Entrypoint (`app/main.py`)**: Clean lifespan logging, CORS middleware driven by `Settings.get_cors_origins()`, modular routers (`health`, `prospects`, `research`, `drafts`). **PASS**
- **Configuration (`app/config.py`)**: `pydantic-settings` loads `.env`, normalizes `postgres://` / `postgresql://` to `postgresql+psycopg://`, configures timeouts (`30.0s`), max retries (`3`), and Tier-1/Tier-2 credibility domains. **PASS**
- **Logging (`app/logging_config.py`)**: Structured JSON logs with regex secret redaction (`tvly-...`, `sk-ant-...`, `Bearer ...`, `x-api-key`) and context key masking. **PASS**

## 2. Database & Migrations
- **Database**: Connected to **Neon PostgreSQL** (`signalreach-ai` / `neondb`).
- **Alembic (`0001_initial_schema.py`)**: Verified `alembic upgrade head` (`PostgresqlImpl`) created all 8 tables (`alembic_version`, `prospects`, `research_runs`, `sources`, `signals`, `outreach_drafts`, `review_actions`, `research_events`). **PASS**
- **Data Integrity**:
  - Foreign keys with `ondelete="CASCADE"` across `prospect -> research_runs -> sources/signals/outreach_drafts/events` and `outreach_drafts -> review_actions`.
  - Unique constraints `uq_sources_run_url` and `uq_sources_run_hash` prevent duplicate sources per run.
  - Every `Signal` requires a non-null `source_id`.
- **Hygiene Note**: Removed leftover `backend/signalreach.db` SQLite file from initial pre-Neon startup (`.gitignore` already excludes `*.db`).

## 3. Services & Pipeline Reliability
- **Research Service (`research_service.py`)**: Generates 6 targeted queries across 7 intelligence categories, handles partial Tavily failures, deduplicates by normalized URL and SHA-256 `content_hash`, and persists `ResearchEvent` records. **PASS**
- **Signal Extractor (`signal_extractor.py`)**: Validates Claude JSON with `SignalExtractionOutput`, verifies `source_url` matches a collected source, checks >=25% token overlap between `evidence` and source text, and deduplicates signals. **PASS**
- **Scoring Service (`scoring_service.py`)**: Deterministic Python calculation (Relevance `/40`, Freshness `/25`, Credibility `/20`, Specificity `/15`) with unknown publication dates capped at `10/25`. **PASS**
- **Personalization & Verification (`personalization_service.py`, `verification_service.py`)**: Guards against `insufficient_evidence`, detects contradictory signals (`conflicting_evidence`), flags stale-as-recent framing (`>180` days), and flags ungrounded high-risk claims/numbers. **PASS**

## 4. Security Checklist
- [x] API keys stored strictly in `backend/.env` (never in `frontend/`).
- [x] `.env` excluded in `.gitignore`.
- [x] Input validation via Pydantic v2 (`ProspectCreate`, `ProspectUpdate`, `ResearchRunCreate`, `DraftUpdateRequest`).
- [x] SQL injection prevented via SQLAlchemy 2.0 ORM parameterized queries.
- [x] Human approval mandatory (`insufficient_evidence` approval blocked; no auto-send).
