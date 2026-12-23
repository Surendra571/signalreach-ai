import json
import logging
import re
from datetime import datetime, timezone
from typing import Any


SECRET_PATTERNS = [
    re.compile(r"(tvly-[A-Za-z0-9_-]{8,})"),
    re.compile(r"(sk-ant-[A-Za-z0-9_-]{8,})"),
    re.compile(r"(Bearer\s+[A-Za-z0-9._-]{8,})", re.IGNORECASE),
    re.compile(r"(x-api-key[\"':=\s]+[A-Za-z0-9._-]{8,})", re.IGNORECASE),
]


def redact_secrets(text: str) -> str:
    masked = text
    for pattern in SECRET_PATTERNS:
        masked = pattern.sub("[REDACTED]", masked)
    return masked


class StructuredJsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_secrets(record.getMessage()),
        }
        if hasattr(record, "extra_data") and isinstance(record.extra_data, dict):
            safe_extra = {}
            for k, v in record.extra_data.items():
                if any(secret_key in k.lower() for secret_key in ("api_key", "token", "secret", "password")):
                    safe_extra[k] = "[REDACTED]"
                else:
                    safe_extra[k] = redact_secrets(str(v)) if isinstance(v, str) else v
            payload["context"] = safe_extra
        if record.exc_info:
            payload["exception"] = redact_secrets(self.formatException(record.exc_info))
        return json.dumps(payload)


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredJsonFormatter())
    root.handlers = [handler]
