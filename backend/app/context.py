"""Request-scoped correlation context variables for observability tracing."""

from contextvars import ContextVar

request_id_var: ContextVar[str] = ContextVar("request_id", default="")
