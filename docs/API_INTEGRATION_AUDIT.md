# SignalReach AI — External API Integration Audit

## 1. Tavily Search API (`app/integrations/tavily_client.py`)
- **Authentication**: Uses `TAVILY_API_KEY` from backend `Settings`; raises `TavilyError` if unset. **PASS**
- **Resilience**: `httpx.AsyncClient(timeout=30.0)`, bounded retries (`max_retries=3`) with exponential backoff (`1s, 2s, 4s`) on `429`, `5xx`, timeouts, and transport errors. **PASS**
- **Response Validation**: Validates `results` array, filters non-HTTP(S) URLs and empty snippets, extracts `publisher`, and attaches `timezone.utc` to parsed `published_at` dates. **PASS**
- **Live Verification**: Executed `TavilyClient.search("Ramp financial operations news", max_results=2)` and `POST /api/research/run` for Ramp. Live Tavily returned **24 deduplicated public web sources** saved to Neon PostgreSQL. **PASS**

## 2. Anthropic Claude API (`app/integrations/claude_client.py`)
- **Authentication**: Uses `CLAUDE_API_KEY` and `CLAUDE_MODEL` (`claude-sonnet-4-20250514`) from backend `Settings`. **PASS**
- **Resilience & Validation**: `httpx.AsyncClient(timeout=30.0)`, retries on `429`/`5xx`/malformed JSON, strips markdown fences, validates against Pydantic `response_model` (`SignalExtractionOutput`, `GeneratedOutreachOutput`). **PASS**
- **Live Verification**: Executed `ClaudeClient.complete_json(...)` against `https://api.anthropic.com/v1/messages`. Authentication succeeded, and Anthropic returned **HTTP 400**:
  > `Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits from $5: https://platform.claude.com/buy_credits`
- **Status**: **PARTIAL** — Client integration, auth headers, Pydantic validation, and error handling are verified (mocked tests pass; live error captured cleanly without exposing keys), but live signal extraction and draft generation require topping up Anthropic API credits.
