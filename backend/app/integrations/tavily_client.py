import asyncio
import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


class TavilyError(Exception):
    """Raised when Tavily API returns an unrecoverable error."""


@dataclass
class TavilySearchResult:
    title: str
    url: str
    publisher: str
    published_at: datetime | None
    snippet: str
    raw_score: float | None = None


def parse_published_date(raw_date: str | None) -> datetime | None:
    if not raw_date or not isinstance(raw_date, str):
        return None
    cleaned = raw_date.strip()
    if not cleaned:
        return None
    # Try ISO formats and common date formats
    for candidate in (cleaned, cleaned.replace("Z", "+00:00")):
        try:
            dt = datetime.fromisoformat(candidate)
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    for fmt in ("%Y-%m-%d", "%a, %d %b %Y %H:%M:%S %Z", "%Y/%m/%d", "%B %d, %Y", "%b %d, %Y"):
        try:
            dt = datetime.strptime(cleaned, fmt)
            return dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def extract_publisher(url: str) -> str:
    parsed = urlparse(url)
    host = (parsed.netloc or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host or "unknown"


class TavilyClient:
    """Async Tavily Search API client with bounded retries and timeouts."""

    BASE_URL = "https://api.tavily.com/search"

    def __init__(
        self,
        api_key: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int | None = None,
        retry_base_delay: float | None = None,
    ) -> None:
        settings = get_settings()
        self.api_key = (api_key if api_key is not None else settings.tavily_api_key).strip()
        self.timeout_seconds = timeout_seconds or settings.http_timeout_seconds
        self.max_retries = max_retries if max_retries is not None else settings.max_retries
        self.retry_base_delay = retry_base_delay or settings.retry_base_delay

    async def search(
        self,
        query: str,
        max_results: int = 5,
        search_depth: str = "basic",
        topic: str = "general",
    ) -> list[TavilySearchResult]:
        if not self.api_key:
            raise TavilyError("TAVILY_API_KEY is not configured in backend environment variables.")

        payload: dict[str, Any] = {
            "api_key": self.api_key,
            "query": query,
            "search_depth": search_depth,
            "topic": topic,
            "max_results": max_results,
            "include_answer": False,
            "include_raw_content": False,
        }

        last_exc: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                    response = await client.post(self.BASE_URL, json=payload)

                if response.status_code == 429 or response.status_code >= 500:
                    raise httpx.HTTPStatusError(
                        f"Tavily transient HTTP {response.status_code}",
                        request=response.request,
                        response=response,
                    )
                if response.status_code >= 400:
                    raise TavilyError(
                        f"Tavily API error (HTTP {response.status_code}): {response.text[:300]}"
                    )

                data = response.json()
                if not isinstance(data, dict) or "results" not in data or not isinstance(data["results"], list):
                    raise TavilyError("Invalid response structure from Tavily API")

                results: list[TavilySearchResult] = []
                for item in data["results"]:
                    url = (item.get("url") or "").strip()
                    if not url or not url.startswith(("http://", "https://")):
                        continue
                    title = (item.get("title") or url).strip()
                    snippet = (item.get("content") or item.get("snippet") or "").strip()
                    if not snippet:
                        continue
                    published_at = parse_published_date(item.get("published_date"))
                    results.append(
                        TavilySearchResult(
                            title=title[:500],
                            url=url[:2048],
                            publisher=extract_publisher(url)[:255],
                            published_at=published_at,
                            snippet=snippet,
                            raw_score=item.get("score"),
                        )
                    )
                return results

            except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    delay = self.retry_base_delay * (2**attempt)
                    logger.warning(
                        "Tavily request failed (attempt %d/%d): %s; retrying in %.1fs",
                        attempt + 1,
                        self.max_retries + 1,
                        str(exc),
                        delay,
                    )
                    await asyncio.sleep(delay)
                else:
                    raise TavilyError(f"Tavily API failed after {self.max_retries + 1} attempts: {exc}") from exc
            except ValueError as exc:
                raise TavilyError(f"Failed to parse Tavily JSON response: {exc}") from exc

        raise TavilyError(f"Tavily search failed: {last_exc}")
