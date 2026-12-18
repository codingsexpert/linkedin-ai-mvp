"""Persistent incremental hybrid index manager with async thread offload.

Eliminates per-request corpus re-indexing:
- Persists normalized float32 vectors in the ``document_embeddings`` SQL table.
- Re-embeds only documents whose SHA-256 content hash changed.
- Caches the built ``HybridRetriever`` in memory until invalidated by mutations.
- Offloads CPU-bound BM25 + NumPy operations via ``asyncio.to_thread()``.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from datetime import UTC, datetime
from threading import Lock
from typing import Any

import numpy as np
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.catalog import CATALOG_DOCUMENTS
from app.ai.embeddings import EmbeddingProvider, get_embedder
from app.ai.retrieval import (
    HybridRetriever,
    RetrievalMode,
    ScoredDocument,
    SearchDocument,
    SearchFilter,
    job_to_document,
    post_to_document,
    user_to_document,
)
from app.db.models import DocumentEmbedding, Job, Post, User


def _doc_text(doc: SearchDocument) -> str:
    return f"{doc.title} {doc.subtitle} {doc.text} {' '.join(doc.skills)}"


def _content_hash(doc: SearchDocument) -> str:
    return hashlib.sha256(_doc_text(doc).encode("utf-8")).hexdigest()


class IndexManager:
    """Manages persisted embeddings and cached HybridRetriever lifecycle."""

    def __init__(self, embedder: EmbeddingProvider | None = None) -> None:
        self._embedder = embedder or get_embedder()
        self._lock = Lock()
        self._retriever: HybridRetriever | None = None
        self._dirty: bool = True
        self._index_version: int = 0
        self._db_key: str = ""
        self._build_count: int = 0
        self._cache_hits: int = 0
        self._embeddings_loaded: int = 0
        self._embeddings_computed: int = 0
        self._last_build_ms: float = 0.0

    def mark_dirty(self) -> None:
        with self._lock:
            self._dirty = True

    def reset(self) -> None:
        with self._lock:
            self._retriever = None
            self._dirty = True
            self._db_key = ""

    def stats(self) -> dict[str, Any]:
        with self._lock:
            doc_count = len(self._retriever.documents) if self._retriever else 0
            return {
                "index_version": self._index_version,
                "doc_count": doc_count,
                "dirty": self._dirty,
                "build_count": self._build_count,
                "index_cache_hits": self._cache_hits,
                "embeddings_loaded_from_db": self._embeddings_loaded,
                "embeddings_computed": self._embeddings_computed,
                "last_build_ms": round(self._last_build_ms, 2),
                "embedding_dim": self._embedder.dim,
            }

    async def get_retriever(self, db: AsyncSession) -> HybridRetriever:
        db_key = str(db.get_bind().url)
        with self._lock:
            if self._retriever is not None and not self._dirty and self._db_key == db_key:
                self._cache_hits += 1
                return self._retriever

        t0 = time.perf_counter()
        users = list((await db.scalars(select(User))).all())
        posts = list((await db.scalars(select(Post).options(selectinload(Post.author)))).all())
        jobs = list((await db.scalars(select(Job))).all())
        docs: list[SearchDocument] = [
            *(user_to_document(u) for u in users),
            *(post_to_document(p) for p in posts),
            *(job_to_document(j) for j in jobs),
            *CATALOG_DOCUMENTS,
        ]

        existing_rows = list((await db.scalars(select(DocumentEmbedding))).all())
        existing_map: dict[tuple[str, str], DocumentEmbedding] = {
            (row.entity_type, row.doc_id): row for row in existing_rows
        }

        vectors: list[np.ndarray] = []
        to_compute_indices: list[int] = []
        to_compute_texts: list[str] = []
        to_compute_hashes: list[str] = []
        loaded_count = 0

        for idx, doc in enumerate(docs):
            h = _content_hash(doc)
            cached_row = existing_map.get((doc.entity_type, doc.doc_id))
            if (
                cached_row is not None
                and cached_row.content_hash == h
                and cached_row.embedding_dim == self._embedder.dim
            ):
                vec = np.frombuffer(cached_row.vector_bytes, dtype=np.float32).copy()
                vectors.append(vec)
                loaded_count += 1
            else:
                vectors.append(np.zeros(self._embedder.dim, dtype=np.float32))
                to_compute_indices.append(idx)
                to_compute_texts.append(_doc_text(doc))
                to_compute_hashes.append(h)

        computed_count = len(to_compute_texts)
        if to_compute_texts:
            new_matrix = await asyncio.to_thread(self._embedder.embed_texts, to_compute_texts)
            now = datetime.now(UTC)
            for row_i, doc_idx in enumerate(to_compute_indices):
                vec = new_matrix[row_i]
                vectors[doc_idx] = vec
                doc = docs[doc_idx]
                key = (doc.entity_type, doc.doc_id)
                vec_bytes = vec.astype(np.float32).tobytes()
                if key in existing_map:
                    existing = existing_map[key]
                    existing.content_hash = to_compute_hashes[row_i]
                    existing.embedding_dim = self._embedder.dim
                    existing.vector_bytes = vec_bytes
                    existing.updated_at = now
                else:
                    db.add(
                        DocumentEmbedding(
                            entity_type=doc.entity_type,
                            doc_id=doc.doc_id,
                            provider="local",
                            content_hash=to_compute_hashes[row_i],
                            embedding_dim=self._embedder.dim,
                            vector_bytes=vec_bytes,
                            updated_at=now,
                        )
                    )
            await db.commit()

        matrix = (
            np.vstack(vectors).astype(np.float32)
            if vectors
            else np.zeros((0, self._embedder.dim), dtype=np.float32)
        )
        retriever = await asyncio.to_thread(
            HybridRetriever,
            docs,
            self._embedder,
            precomputed_matrix=matrix,
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        with self._lock:
            self._retriever = retriever
            self._dirty = False
            self._db_key = db_key
            self._index_version += 1
            self._build_count += 1
            self._embeddings_loaded += loaded_count
            self._embeddings_computed += computed_count
            self._last_build_ms = elapsed_ms
        return retriever

    async def search_async(
        self,
        db: AsyncSession,
        query: str,
        *,
        mode: RetrievalMode = "hybrid",
        filters: SearchFilter | None = None,
        top_k: int = 10,
    ) -> list[ScoredDocument]:
        """Fetch cached incremental retriever and execute search off the event loop."""
        retriever = await self.get_retriever(db)
        return await asyncio.to_thread(
            retriever.search,
            query,
            mode=mode,
            filters=filters,
            top_k=top_k,
        )


_default_index_manager: IndexManager | None = None


def get_index_manager() -> IndexManager:
    global _default_index_manager
    if _default_index_manager is None:
        _default_index_manager = IndexManager()
    return _default_index_manager
