"""Scope-isolated LRU semantic cache using dense embedding cosine similarity."""

from __future__ import annotations

import time
from collections import OrderedDict
from dataclasses import dataclass
from threading import Lock
from typing import Any

import numpy as np

from app.ai.embeddings import EmbeddingProvider, get_embedder


@dataclass
class _CacheEntry:
    key: str
    scope: str
    model_tier: str
    query: str
    embedding: np.ndarray
    value: Any
    latency_saved_ms: float
    cost_saved_usd: float
    created_at: float


@dataclass
class CacheLookupResult:
    hit: bool
    similarity: float
    value: Any | None = None
    matched_query: str | None = None
    latency_saved_ms: float = 0.0
    cost_saved_usd: float = 0.0


class SemanticCache:
    """Thread-safe LRU semantic cache keyed by scope, model tier, and cosine similarity."""

    def __init__(
        self,
        *,
        threshold: float = 0.92,
        max_size: int = 256,
        ttl_seconds: float = 3600.0,
        embedder: EmbeddingProvider | None = None,
    ) -> None:
        self.threshold = threshold
        self.max_size = max_size
        self.ttl_seconds = ttl_seconds
        self.embedder = embedder or get_embedder()

        self._entries: OrderedDict[str, _CacheEntry] = OrderedDict()
        self._lock = Lock()
        self.hits = 0
        self.misses = 0
        self.total_latency_saved_ms = 0.0
        self.total_cost_saved_usd = 0.0

    def _evict_expired(self, now: float) -> None:
        expired_keys = [
            key
            for key, entry in self._entries.items()
            if (now - entry.created_at) > self.ttl_seconds
        ]
        for key in expired_keys:
            del self._entries[key]

    def get(self, *, scope: str, model_tier: str, query: str) -> CacheLookupResult:
        now = time.monotonic()
        query_vec = self.embedder.embed_query(query)
        with self._lock:
            self._evict_expired(now)
            best_key: str | None = None
            best_sim = -1.0
            for key, entry in self._entries.items():
                if entry.scope != scope or entry.model_tier != model_tier:
                    continue
                sim = float(np.dot(query_vec, entry.embedding))
                if sim > best_sim:
                    best_sim = sim
                    best_key = key

            if best_key is not None and best_sim >= self.threshold:
                entry = self._entries[best_key]
                self._entries.move_to_end(best_key)
                self.hits += 1
                self.total_latency_saved_ms += entry.latency_saved_ms
                self.total_cost_saved_usd += entry.cost_saved_usd
                return CacheLookupResult(
                    hit=True,
                    similarity=round(best_sim, 4),
                    value=entry.value,
                    matched_query=entry.query,
                    latency_saved_ms=entry.latency_saved_ms,
                    cost_saved_usd=entry.cost_saved_usd,
                )

            self.misses += 1
            return CacheLookupResult(hit=False, similarity=round(max(0.0, best_sim), 4))

    def set(
        self,
        *,
        scope: str,
        model_tier: str,
        query: str,
        value: Any,
        latency_saved_ms: float = 0.0,
        cost_saved_usd: float = 0.0,
    ) -> None:
        now = time.monotonic()
        key = f"{scope}::{model_tier}::{query.strip().lower()}"
        embedding = self.embedder.embed_query(query)
        with self._lock:
            self._evict_expired(now)
            self._entries[key] = _CacheEntry(
                key=key,
                scope=scope,
                model_tier=model_tier,
                query=query,
                embedding=embedding,
                value=value,
                latency_saved_ms=latency_saved_ms,
                cost_saved_usd=cost_saved_usd,
                created_at=now,
            )
            self._entries.move_to_end(key)
            while len(self._entries) > self.max_size:
                self._entries.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()
            self.hits = 0
            self.misses = 0
            self.total_latency_saved_ms = 0.0
            self.total_cost_saved_usd = 0.0

    def stats(self) -> dict[str, Any]:
        with self._lock:
            total = self.hits + self.misses
            hit_rate = round(self.hits / total, 4) if total > 0 else 0.0
            return {
                "size": len(self._entries),
                "max_size": self.max_size,
                "threshold": self.threshold,
                "hits": self.hits,
                "misses": self.misses,
                "hit_rate": hit_rate,
                "estimated_latency_saved_ms": round(self.total_latency_saved_ms, 2),
                "estimated_cost_saved_usd": round(self.total_cost_saved_usd, 6),
            }


_default_cache: SemanticCache | None = None


def get_semantic_cache() -> SemanticCache:
    """Return process-wide semantic cache singleton configured from settings."""
    global _default_cache
    if _default_cache is None:
        from app.config import get_settings

        settings = get_settings()
        _default_cache = SemanticCache(threshold=settings.semantic_cache_threshold)
    return _default_cache
