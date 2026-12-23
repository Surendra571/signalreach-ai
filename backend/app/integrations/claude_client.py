import asyncio
import json
import logging
import re
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class ClaudeError(Exception):
    """Raised when Claude API fails or returns invalid structured output."""


def _strip_markdown_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return cleaned


class ClaudeClient:
    """Async Anthropic Messages API client with bounded retries and Pydantic validation."""

    API_URL = "https://api.anthropic.com/v1/messages"
    ANTHROPIC_VERSION = "2023-06-01"

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int | None = None,
        retry_base_delay: float | None = None,
    ) -> None:
        settings = get_settings()
        self.api_key = (api_key if api_key is not None else settings.claude_api_key).strip()
        self.model = (model if model is not None else settings.claude_model).strip()
        self.timeout_seconds = timeout_seconds or settings.http_timeout_seconds
        self.max_retries = max_retries if max_retries is not None else settings.max_retries
        self.retry_base_delay = retry_base_delay or settings.retry_base_delay

    async def complete_json(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        max_tokens: int = 2000,
    ) -> T:
        if not self.api_key:
            raise ClaudeError("CLAUDE_API_KEY is not configured in backend environment variables.")

        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": self.ANTHROPIC_VERSION,
            "content-type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self.model,
            "max_tokens": max_tokens,
            "temperature": 0.1,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }

        last_exc: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                    response = await client.post(self.API_URL, headers=headers, json=payload)

                if response.status_code == 429 or response.status_code >= 500:
                    raise httpx.HTTPStatusError(
                        f"Claude transient HTTP {response.status_code}",
                        request=response.request,
                        response=response,
                    )
                if response.status_code >= 400:
                    raise ClaudeError(
                        f"Claude API error (HTTP {response.status_code}): {response.text[:300]}"
                    )

                body = response.json()
                content_blocks = body.get("content") or []
                raw_text = "".join(
                    block.get("text", "")
                    for block in content_blocks
                    if isinstance(block, dict) and block.get("type") == "text"
                ).strip()

                if not raw_text:
                    raise ClaudeError("Claude returned an empty response.")

                json_text = _strip_markdown_fences(raw_text)
                parsed = json.loads(json_text)
                return response_model.model_validate(parsed)

            except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    delay = self.retry_base_delay * (2**attempt)
                    logger.warning(
                        "Claude request failed (attempt %d/%d): %s; retrying in %.1fs",
                        attempt + 1,
                        self.max_retries + 1,
                        str(exc),
                        delay,
                    )
                    await asyncio.sleep(delay)
                else:
                    raise ClaudeError(
                        f"Claude API failed after {self.max_retries + 1} attempts: {exc}"
                    ) from exc
            except (json.JSONDecodeError, ValidationError) as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    logger.warning(
                        "Claude returned invalid structured output (attempt %d/%d): %s; retrying",
                        attempt + 1,
                        self.max_retries + 1,
                        str(exc),
                    )
                    await asyncio.sleep(0.5)
                else:
                    raise ClaudeError(f"Invalid AI structured JSON output: {exc}") from exc

        raise ClaudeError(f"Claude completion failed: {last_exc}")
