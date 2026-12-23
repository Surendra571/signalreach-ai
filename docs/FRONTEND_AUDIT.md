# SignalReach AI — Frontend Audit

## Scope
Audited all 10 React screens, shared components (`frontend/src/components/`), and API service modules (`frontend/src/services/`).

## Screen-by-Screen Findings

| Screen | Route | API Integration | Loading / Empty / Error | Status | Notes |
|---|---|---|---|---|---|
| Overview Dashboard | `/dashboard` | `analyticsService.getDashboardStats`, `getAnalytics` | Yes / Yes / Yes | **PASS** | Real KPIs, bar chart, donut chart, AI insights, recent activity table. |
| Prospects Management | `/prospects` | `prospectService.list`, `create`, `remove` | Yes / Yes / Yes | **PARTIAL** | Search, status/signal filters, sorting, pagination, bulk delete, CSV export/import work. Custom lists in left sidebar are stored in `localStorage` without backend prospect-list assignment (P2). |
| Start New Research | `/research/new` | `prospectService.create`, `researchService.startRun` | Submitting / N/A / Inline | **PASS** | Multi-section validation, duplicate-submit guard, prefill via `?prospectId=`, navigates to `/research/:runId/live`. |
| Live Research Run | `/research/:runId/live` | `researchService.getRun`, `getEventsUrl` (SSE), `retryRun` | Yes / Yes / Yes | **PASS** | Uses real `EventSource` SSE events, reconnects on drop, recovers persisted events on refresh, no artificial timers. |
| Research Results | `/research/:runId/results` | `researchService.getRun`, `getSignals`, `draftService.generate` | Yes / Yes / Yes | **PASS** | Transparent `/40 /25 /20 /15` score breakdown, clickable source URLs, conflict/freshness notices. |
| Draft Reviews | `/draft-reviews` | `draftService.list` | Yes / Yes / Yes | **PASS** | Queue counts, status filter chips, highlights flagged/conflicting/insufficient drafts. |
| Outreach Review | `/drafts/:draftId` | `draftService.get`, `update`, `approve`, `reject`, `generate` | Yes / Yes / Yes | **PASS** | Two-column editor + evidence panel, confirmation modal for approval, reason modal for rejection, never auto-sends. |
| Research History | `/research-history` | `researchService.listRuns`, `retryRun` | Yes / Yes / Yes | **PASS** | Search, date/status/company/signal filters, sorting, pagination, retry button on failed runs. |
| Analytics | `/analytics` | `analyticsService.getAnalytics` | Yes / N/A / Yes | **PASS** | 7/30/90-day backend aggregations, completion rate, signal distribution, category breakdown. |
| Settings | `/settings` | `settingsService.getHealth` | Yes / N/A / Yes | **PASS** | Tabbed Profile, Research Defaults, Live Integration Health (no keys exposed), Scoring Rubric. |

## Issues Fixed in Previous Build Cycle
- Removed dead `Layout.tsx` component after migrating to `AppLayout.tsx`.
- Added `?prospectId=` prefill support on `NewResearchPage.tsx` and direct **Research** action on `ProspectsPage.tsx`.
- Added `vite-env.d.ts` for strict `tsc -b` TypeScript compilation.
