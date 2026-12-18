"""HTTP middleware: X-Request-ID correlation tracking and sliding-window rate limiting."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock
from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings
from app.context import request_id_var


class SlidingWindowRateLimiter:
    """Simple per-client sliding-window limiter (60-second window)."""

    def __init__(self, limit_per_minute: int = 120) -> None:
        self.limit = limit_per_minute
        self.window_s = 60.0
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, client_key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_s
        with self._lock:
            bucket = self._hits[client_key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.limit:
                retry_after = max(1, int(self.window_s - (now - bucket[0])))
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter(limit_per_minute=get_settings().rate_limit_per_minute)


class RequestContextAndRateLimitMiddleware(BaseHTTPMiddleware):
    """Attaches X-Request-ID correlation ID and enforces per-client rate limits."""

    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid4().hex[:12]}"
        token = request_id_var.set(req_id)
        try:
            # Skip limiting health checks & preflight OPTIONS
            if request.url.path != "/health" and request.method != "OPTIONS":
                client_ip = request.client.host if request.client else "unknown"
                allowed, retry_after = rate_limiter.allow(client_ip)
                if not allowed:
                    return JSONResponse(
                        status_code=429,
                        content={"detail": "Rate limit exceeded. Please slow down."},
                        headers={"Retry-After": str(retry_after), "X-Request-ID": req_id},
                    )
            response = await call_next(request)
            response.headers["X-Request-ID"] = req_id
            return response
        finally:
            request_id_var.reset(token)
