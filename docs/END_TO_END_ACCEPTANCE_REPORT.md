# SignalReach AI — End-to-End Acceptance Test Report

**Date:** 2026-12-22  
**Environment:** Local FastAPI (`http://127.0.0.1:8000`), Vite React (`http://127.0.0.1:5173`), Neon PostgreSQL (`signalreach-ai` / `mute-sound-32117156`).

---

## 1. Categorized Test Matrix

### A. Live API & Database Tests (Real External Calls & Neon PostgreSQL)
| Test | Status | Observed Evidence |
|---|---|---|
| Health & Config (`GET /api/health`) | **PASS** | `status: ok`, `database: connected`, `tavily_configured: true`, `claude_configured: true`. |
| Prospect Creation (`POST /api/prospects`) | **PASS** | Created `Maya Lin` (`Stripe`, `c585730d-e8e7-41bf-84d1-c5c3d2c8e693`); verified in Neon `public.prospects`. |
| Live Web Research (`POST /api/research/run`) | **PASS** | Run `298aa964-d38a-42bf-b5d9-4405ed5525e1` collected **24 real Tavily sources** (`https://www.stripe.com/press`, etc.) in Neon `public.sources`. |
| Live SSE Event Replay (`GET /api/research/{run_id}/events`) | **PASS** | Replayed all 8 persisted `ResearchEvent`s and `run_complete`. |
| Live Claude Signal Extraction & Outreach | **BLOCKED** | `ClaudeClient` (`claude-sonnet-4-20250514`) authenticated, but Anthropic returned `HTTP 400: Your credit balance is too low to access the Anthropic API`. Sources preserved; run marked `failed` cleanly. |
| Live Human Draft Review (Edit / Approve / Reject) | **BLOCKED** | Depends on a live Claude-generated draft (blocked by Anthropic credit balance). |

### B. Automated Unit & Integration Tests (`pytest`, Mocked Tavily/Claude, Isolated SQLite)
Command: `C:\Python312\Scripts\pytest.exe app/tests -v` -> **22 passed in 4.10s**

| Area | Status | What Was Verified |
|---|---|---|
| `ClaudeClient` Error & Retry Handling | **PASS** | Fast-fail on HTTP `400` and `401` (1 attempt); exponential-backoff retry on HTTP `429` (recovers) and `500` (raises `ClaudeError`); malformed JSON retry + rejection. |
| `TavilyClient` Error & Retry Handling | **PASS** | Missing key raises `TavilyError`; HTTP `429` retry recovers; non-HTTP(S) URLs filtered. |
| Pipeline Failure & Idempotent Retry | **PASS** | Preserves saved sources/signals on failure; retry resumes without duplicating records. |
| Deterministic Scoring & Verification | **PASS** | `/40 /25 /20 /15` sum, unknown-date baseline (`10/25`), stale-as-recent flagging, conflict detection, `insufficient_evidence` guard. |
| Human Review & Audit Trail | **PASS** | Draft edit (`PUT`), idempotent approve (`POST /approve`), reject (`POST /reject`), `ReviewAction` persistence. |
| SSE Reconnect Replay & Validation | **PASS** | `GET /api/research/{run_id}/events` replays persisted events; `ProspectUpdate` rejects blank fields & invalid LinkedIn URLs. |

### C. Browser & Frontend Tests
| Check | Status | Notes |
|---|---|---|
| TypeScript & Vite Production Build (`npm run build`) | **PASS** | `tsc -b && vite build` succeeded (`1661` modules, `dist/assets/index-EBl_rTzx.js`). |
| SPA Route HTTP Availability (`http://127.0.0.1:5173`) | **PASS** | `/dashboard`, `/prospects`, `/research/new`, `/research-history`, `/draft-reviews`, `/analytics`, `/settings` all returned HTTP `200`. |
| Automated Chrome DevTools Walkthrough | **BLOCKED** | `chrome_devtools` MCP could not connect (`Could not find DevToolsActivePort`). Use the Manual Browser QA Checklist below. |

---

## 2. Manual Browser QA Checklist (All 10 Screens)
Open `http://127.0.0.1:5173/dashboard` in your browser and verify:
1. **Overview (`/dashboard`)**: 4 KPI cards load from `/api/dashboard/stats`; Daily/Weekly/Monthly chart & Signal Distribution donut render; Recent Activity row opens `/research/:runId/results`.
2. **Prospects (`/prospects`)**: Seeded demo prospects + `Maya Lin` appear; Search, Status/Signal filters, Sort, Pagination, Add Prospect modal, CSV Import/Export, and **Research** action work.
3. **New Research (`/research/new`)**: Form validates required fields; **Save Prospect** returns to `/prospects`; **Start Research** navigates to `/research/:runId/live`.
4. **Live Research (`/research/:runId/live`)**: SSE timeline updates in real time; refreshing mid-run recovers persisted stages; **Retry Research** works on failed runs.
5. **Research Results (`/research/:runId/results`)**: Collected Tavily sources open in new tabs; signal score breakdowns (`/40 /25 /20 /15`) expand; freshness/conflict notices display when applicable.
6. **Draft Reviews (`/draft-reviews`)**: Queue counts (Pending/Approved/Rejected) and status filters work; flagged/insufficient drafts are highlighted.
7. **Outreach Review (`/drafts/:draftId`)**: Edit Subject/Body + **Save Changes**; **Approve Draft** shows confirmation modal (never auto-sends); **Reject Draft** requires a reason; Audit Trail updates.
8. **Research History (`/research-history`)**: Search, date, status, company, and signal filters work; **Retry** appears on failed runs.
9. **Analytics (`/analytics`)**: 7/30/90-day tabs update KPIs and charts from `/api/analytics`.
10. **Settings (`/settings`)**: Integrations tab shows live Backend, Neon PostgreSQL, Tavily, and Claude status without exposing keys.
11. **Responsive Check**: Resize browser to `375px` width -> verify mobile drawer menu opens and tables scroll horizontally without page overflow.

---

## 3. Remaining Steps Before Public Demo & 5-Minute Submission Video
1. **Top up Anthropic API credits** (`https://platform.claude.com/buy_credits`) for `CLAUDE_API_KEY`.
2. **Retry run `298aa964-d38a-42bf-b5d9-4405ed5525e1`** (or launch a fresh run in the UI) to verify live Claude signal extraction, deterministic scoring, outreach generation, and human Edit/Approve/Reject in Neon PostgreSQL.
3. **Walk through the Manual Browser QA Checklist** above on desktop and mobile widths.
4. **Deploy (if hosting publicly)**: Push to GitHub and deploy backend via `render.yaml` and frontend via `frontend/vercel.json`.
5. **Record the 5-minute demo** following `DEPLOYMENT.md`.
