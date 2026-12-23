# SignalReach AI — API Endpoint Documentation

Base URL (local): `http://127.0.0.1:8000`  
Authentication: None (single-workspace demo scope; CORS restricted via `CORS_ORIGINS`).

## Health & Analytics
| Method | Path | Purpose | Response Schema |
|---|---|---|---|
| `GET` | `/health`, `/api/health` | Backend, DB, and API key config health | `HealthResponse` (`200`) |
| `GET` | `/api/dashboard/stats` | Aggregated KPIs, recent activity, top insight | `DashboardStats` (`200`) |
| `GET` | `/api/analytics?days=30` | Time-windowed (`1..365` days) analytics & distributions | `AnalyticsResponse` (`200`) |

## Prospects (`/api/prospects`)
| Method | Path | Purpose | Request / Response | Errors |
|---|---|---|---|---|
| `POST` | `/api/prospects` | Create prospect | `ProspectCreate` -> `ProspectRead` (`201`) | `422` validation |
| `GET` | `/api/prospects` | List/search prospects (`search`, `limit`, `offset`) | `list[ProspectRead]` (`200`) | — |
| `GET` | `/api/prospects/{prospect_id}` | Retrieve single prospect | `ProspectRead` (`200`) | `404` |
| `PUT` | `/api/prospects/{prospect_id}` | Update prospect (validated URLs) | `ProspectUpdate` -> `ProspectRead` (`200`) | `404`, `422` |
| `DELETE` | `/api/prospects/{prospect_id}` | Delete prospect & cascade runs | `204 No Content` | `404` |

## Research & Signals (`/api/research`, `/api/signals`)
| Method | Path | Purpose | Request / Response | Errors |
|---|---|---|---|---|
| `POST` | `/api/research/run` | Queue background research pipeline | `ResearchRunCreate` -> `ResearchRunRead` (`202`) | `404` prospect |
| `POST` | `/api/research/{run_id}/retry` | Idempotent retry preserving saved sources/signals | `ResearchRunRead` (`202`) | `404`, `409` if running |
| `GET` | `/api/research` | List runs (`search`, `status`, `limit`, `offset`) | `list[ResearchRunSummary]` (`200`) | — |
| `GET` | `/api/research/{run_id}` | Full run detail, sources, events, draft link | `ResearchRunDetail` (`200`) | `404` |
| `GET` | `/api/research/{run_id}/events` | SSE stream (`stage_update`, `run_complete`) | `EventSourceResponse` (`200`) | `404` |
| `GET` | `/api/research/{run_id}/signals` | List scored signals for run | `list[SignalRead]` (`200`) | `404` |
| `GET` | `/api/signals/{signal_id}` | Retrieve single signal with score explanation | `SignalRead` (`200`) | `404` |

## Outreach Drafts (`/api/drafts`)
| Method | Path | Purpose | Request / Response | Errors |
|---|---|---|---|---|
| `POST` | `/api/drafts/generate` | Generate & verify outreach draft | `DraftGenerateRequest` -> `OutreachDraftRead` (`201`) | `404`, `502` ClaudeError |
| `GET` | `/api/drafts` | List drafts (`review_status`, `limit`, `offset`) | `list[OutreachDraftRead]` (`200`) | — |
| `GET` | `/api/drafts/{draft_id}` | Get draft with `review_actions` audit trail | `OutreachDraftRead` (`200`) | `404` |
| `PUT` | `/api/drafts/{draft_id}` | Edit draft (resets `approved` -> `needs_review`) | `DraftUpdateRequest` -> `OutreachDraftRead` (`200`) | `404`, `422` |
| `POST` | `/api/drafts/{draft_id}/approve` | Human approval (idempotent) | `DraftActionRequest` -> `OutreachDraftRead` (`200`) | `400` insufficient_evidence, `404` |
| `POST` | `/api/drafts/{draft_id}/reject` | Human rejection with notes | `DraftActionRequest` -> `OutreachDraftRead` (`200`) | `404` |
