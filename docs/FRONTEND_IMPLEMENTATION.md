# SignalReach AI — Frontend Implementation Guide

## Design System
- **Palette**: Primary background `#F7F8FC`, surface `#FFFFFF`, primary text `#17172A`, muted text `#777B91`, primary violet `#6554E8`, secondary blue `#3C72E8`, accent cyan `#32C7D9`, success `#20A779`, warning `#E9A23B`, error `#DF5B66`, borders `#E9EAF2`, soft lavender `#F0EEFF`.
- **Typography**: Inter font family with tabular hierarchy, compact table text, and accessible contrast.
- **Responsive Breakpoints**: Desktop (`1440px+` persistent collapsible sidebar), Laptop/Tablet (`768px–1024px`), Mobile (`375px+` drawer navigation and horizontally scrollable tables).

## Architecture & Service Modules (`frontend/src/services/`)
- `prospectService.ts`: CRUD for `/api/prospects` with `AbortSignal` support.
- `researchService.ts`: Run creation, retry, history, detail, signals, and SSE event stream URLs.
- `draftService.ts`: Draft listing, retrieval, generation, editing, approval, and rejection.
- `analyticsService.ts`: `/api/dashboard/stats` and `/api/analytics?days=...`.
- `settingsService.ts`: `/api/health` and local SDR preferences.

## Screens Implemented
1. **Overview Dashboard (`/dashboard`)**: 4 KPI cards, Research Activity chart (daily/weekly/monthly), Signal Distribution donut, Research Status breakdown, AI Research Insights, Recent Notifications, Quick Actions, and Recent Activity table.
2. **Prospects Management (`/prospects`)**: Left segment & custom list sidebar, search, filter chips, sorting, pagination, bulk selection, Add Prospect modal, CSV import validation, CSV export.
3. **Start New Research (`/research/new`)**: Multi-section form (Prospect Info, Outreach Context, Research Categories) with validation and Save Prospect / Start Research actions.
4. **Live Research Run (`/research/:runId/live`)**: Real-time SSE stage timeline, live metrics, activity stream, automatic reconnect recovery, and Retry Research action.
5. **Research Results (`/research/:runId/results`)**: Summary, Evidence Quality, Conflict & Freshness warnings, Buying Signals with `/40 /25 /20 /15` breakdowns, and Collected Source cards.
6. **Draft Reviews (`/draft-reviews`)**: Filterable review queue highlighting flagged, conflicting, or insufficient-evidence drafts.
7. **Outreach Review (`/drafts/:draftId`)**: Two-column Email Editor + Evidence Panel with verification states, Copy/Save/Regenerate, Approval confirmation modal, and Rejection reason modal.
8. **Research History (`/research-history`)**: Filterable, sortable, paginated run history with retry action for failed runs.
9. **Analytics (`/analytics`)**: 7/30/90-day backend-driven KPIs and charts.
10. **Settings (`/settings`)**: Tabbed Profile, Research Preferences, Live Integrations health, and Application rubric.
