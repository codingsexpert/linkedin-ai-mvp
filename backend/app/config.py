"""Application configuration loaded via Pydantic Settings."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Typed environment settings with safe zero-key local defaults."""

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_name: str = "LinkAI"
    demo_mode: bool = True

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    database_url: str = f"sqlite+aiosqlite:///{(BACKEND_DIR / 'data' / 'linkai.db').as_posix()}"
    redis_url: str = ""

    llm_provider: str = "auto"
    gemini_api_key: str = ""
    openai_api_key: str = ""
    groq_api_key: str = ""

    fast_model: str = "gemini-3-flash-preview"
    reasoning_model: str = "gemini-3-flash-preview"
    embedding_provider: str = "local"

    semantic_cache_enabled: bool = True
    semantic_cache_threshold: float = 0.88
    semantic_cache_backend: str = "memory"  # "memory" | "sqlite"
    enable_guardrails: bool = True
    max_agent_retries: int = 2

    # Production hardening (Zero-friction defaults for local demo review)
    auth_secret_key: str = "linkai-dev-secret-change-in-production"
    require_auth: bool = False
    rate_limit_per_minute: int = 120
    circuit_breaker_failure_threshold: int = 3
    circuit_breaker_recovery_seconds: float = 30.0

    seed_on_startup: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def effective_demo_mode(self) -> bool:
        has_any_key = bool(self.gemini_api_key or self.openai_api_key or self.groq_api_key)
        return self.demo_mode or not has_any_key


@lru_cache
def get_settings() -> Settings:
    return Settings()
