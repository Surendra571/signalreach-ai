# SignalReach AI — Product Requirements Document (PRD)

## 1. Product Overview & Problem Statement

**Problem Statement:**  
B2B Sales Development Representatives (SDRs) spend significant manual effort researching prospects across newsrooms, press releases, job boards, and company blogs before writing personalised outreach. Generic templates yield low reply rates, while unverified AI-generated emails risk hallucinating funding rounds, hiring plans, or stale events—damaging brand credibility.

**Product Overview:**  
SignalReach AI is a human-in-the-loop, AI-powered B2B prospect research and personalised outreach platform. It automates public-web research via Tavily, extracts structured buying signals via Claude, computes deterministic 100-point relevance scores in Python, generates concise evidence-grounded email drafts, verifies every factual claim against collected sources, and requires explicit human review and approval before a draft is marked approved.

## 2. Target Users & User Personas

- **Sales Development Representative (SDR):** Primary user who adds prospects, launches research runs, inspects buying signals, edits drafts, and approves outreach for manual sending.
- **Account Executive (AE):** Reviews high-score signals and approved messaging before enterprise outreach.
- **Sales Operations / RevOps Manager:** Monitors research completion rates, signal quality distributions, and draft approval audit trails via Analytics and Research History.

## 3. Core Workflow & User Journey

1. SDR enters prospect and company information (and product/outreach context).
2. System researches publicly available information about the prospect and company.
3. System collects relevant evidence and source URLs (deduplicated).
4. System extracts structured buying signals via Claude.
5. System calculates a deterministic relevance score in Python (Relevance `/40`, Freshness `/25`, Credibility `/20`, Specificity `/15`).
6. System identifies the strongest outreach opportunity.
7. Claude generates a single personalised outreach draft.
8. Verification service checks the draft against collected evidence (flagging unsupported claims, stale-as-recent framing, conflicts, or insufficient evidence).
9. SDR reviews, edits, approves, or rejects the draft. **Emails are never sent automatically.**

## 4. Functional Requirements

- **FR-1 Prospect Management:** Create, list, search, filter, update, delete, CSV import/export, and segment prospects.
- **FR-2 Public Web Research:** Targeted Tavily Search queries across company news, funding, hiring, leadership, technology, and operational challenges; URL and content-hash deduplication.
- **FR-3 Live Execution Tracking:** Real-time Server-Sent Events (SSE) streaming persisted stage transitions with automatic reconnect recovery.
- **FR-4 Signal Extraction & Deterministic Scoring:** Pydantic-validated Claude extraction paired with deterministic Python scoring and score explanations.
- **FR-5 Evidence-Grounded Outreach & Verification:** Claude draft generation with deterministic claim verification, conflict detection, stale-event checks, and insufficient-evidence guard.
- **FR-6 Human-in-the-Loop Review & Audit Trail:** Edit, regenerate, approve (with confirmation), and reject (with required reason) persisted in `review_actions`.
- **FR-7 Analytics & History:** Real-time KPIs, time-series activity, signal distributions, and searchable run history.

## 5. Non-Functional Requirements

- **NFR-1 Security:** API keys (`TAVILY_API_KEY`, `CLAUDE_API_KEY`, `DATABASE_URL`) remain strictly in backend environment variables; never exposed to the browser or logs.
- **NFR-2 Reliability:** Bounded HTTP timeouts, exponential-backoff retries on transient `429`/`5xx` failures, idempotent retry of failed runs without duplicating saved sources/signals.
- **NFR-3 Data Integrity:** PostgreSQL persistence with foreign-key cascades, unique constraints on `(research_run_id, url)` and `(research_run_id, content_hash)`, and Alembic migrations.
- **NFR-4 Usability & Responsiveness:** Responsive across desktop (`1440px+`), tablet (`768px+`), and mobile (`375px+`) with explicit loading, empty, and error states.

## 6. Scope (Included vs. Excluded)

**Included:**
- Prospect CRM workspace, live SSE research pipeline, deterministic signal scoring, evidence verification, human draft review & audit trail, analytics, and settings health checks.

**Excluded:**
- Automatic email sending / SMTP / Gmail / Outlook integration (explicitly prohibited by human-in-the-loop requirement).
- Scraping private/authenticated LinkedIn profiles.
- Multi-tenant authentication/RBAC (single-workspace demo/case-study scope).

## 7. User Stories & Acceptance Criteria

- **US-1:** As an SDR, I want to start research on a prospect and watch live stages via SSE so I know what sources are being found. *AC:* Page refresh recovers persisted events without duplicating the run.
- **US-2:** As an SDR, I want to see exact source links and score breakdowns for every signal so I trust the outreach angle. *AC:* Every signal links to a collected `Source` record and sums to `/100`.
- **US-3:** As an SDR, I want unsupported or stale claims flagged before approval so I never send inaccurate emails. *AC:* `insufficient_evidence` drafts cannot be approved; edits to approved drafts reset status to `needs_review`.

## 8. Edge Cases & Expected Behaviour

- **No meaningful public information:** Sources are saved, 0 signals fabricated, status becomes `insufficient_evidence`, approval is blocked.
- **Conflicting evidence:** Conflicting signals retained, `verification_status` set to `conflicting_evidence`, `review_status` set to `needs_review`.
- **Stale information (>180 days):** Freshness score decreases; draft framing presenting old events as recent is flagged.
- **External API failure:** Error recorded on `ResearchRun`, collected sources/signals preserved, retry resumes idempotently.

## 9. Success Metrics

- 100% of extracted signals linked to a verified collected `Source`.
- 0% fabricated URLs or ungrounded high-risk claims passing verification silently.
- Deterministic reproducibility of signal scores across repeated runs on identical inputs.
- Complete audit trail (`ReviewAction`) for every draft generation, edit, approval, and rejection.
