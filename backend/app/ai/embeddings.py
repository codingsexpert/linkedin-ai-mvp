"""Deterministic local dense embeddings with domain concept expansion.

Uses BLAKE2b signed feature hashing across:
- Canonical domain concepts (so paraphrases like 'scalable APIs' & 'backend' share dimensions)
- Word unigrams & bigrams
- Character n-grams (3..5) for fuzzy / acronym resilience

Produces L2-normalized float32 vectors without requiring external API keys or large model
downloads. Structured behind the ``EmbeddingProvider`` protocol so neural/API embedders
can be swapped in seamlessly via configuration.
"""

from __future__ import annotations

import hashlib
import re
from functools import lru_cache
from typing import Protocol

import numpy as np

TOKEN_PATTERN = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9+#.@_-]*")

STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "in",
        "is",
        "it",
        "of",
        "on",
        "or",
        "that",
        "the",
        "this",
        "to",
        "with",
        "we",
        "you",
        "your",
        "who",
        "what",
        "how",
        "into",
        "about",
        "have",
        "has",
        "will",
        "can",
    }
)

# Maps domain surface tokens/phrases to shared canonical concept keys.
CONCEPT_GROUPS: dict[str, tuple[str, ...]] = {
    "concept_backend": (
        "backend",
        "api",
        "apis",
        "scalable",
        "distributed",
        "microservice",
        "microservices",
        "latency",
        "p99",
        "p95",
        "server",
        "fastapi",
        "postgres",
        "postgresql",
        "redis",
        "system design",
    ),
    "concept_rag": (
        "rag",
        "retrieval",
        "grounding",
        "grounded",
        "citation",
        "citations",
        "knowledge base",
        "qa",
        "q&a",
        "chunking",
        "pgvector",
        "vector",
        "vectors",
        "embedding",
        "embeddings",
        "semantic search",
    ),
    "concept_hybrid_search": (
        "hybrid",
        "bm25",
        "rrf",
        "reciprocal rank fusion",
        "rerank",
        "reranker",
        "reranking",
        "lexical",
        "sparse",
        "dense",
        "recall@5",
        "recall@k",
        "mrr",
        "ndcg",
    ),
    "concept_agents": (
        "agent",
        "agents",
        "multi-agent",
        "langgraph",
        "workflow",
        "orchestration",
        "tool calling",
        "copilot",
        "self-correction",
        "retry",
        "trace",
        "sse",
    ),
    "concept_guardrails": (
        "guardrail",
        "guardrails",
        "hallucination",
        "hallucinated",
        "fake",
        "unsupported",
        "claim verifier",
        "verifier",
        "verify",
        "pii",
        "privacy",
        "secret",
        "secrets",
        "prompt injection",
        "injection",
        "safety",
        "security",
        "moderation",
        "scam",
    ),
    "concept_evals": (
        "eval",
        "evals",
        "evaluation",
        "evaluations",
        "benchmark",
        "benchmarks",
        "regression",
        "faithfulness",
        "metric",
        "metrics",
        "pytest",
        "ci",
        "testing",
    ),
    "concept_mlops_cost": (
        "mlops",
        "cache",
        "caching",
        "semantic cache",
        "semantic caching",
        "model routing",
        "router",
        "routing",
        "cost",
        "bill",
        "tokens",
        "observability",
        "telemetry",
        "opentelemetry",
        "fallback",
    ),
    "concept_hiring": (
        "hiring",
        "hire",
        "recruiter",
        "recruiting",
        "intern",
        "internship",
        "internships",
        "fresher",
        "freshers",
        "junior",
        "open to work",
        "student",
        "role",
        "roles",
        "job",
        "jobs",
        "interview",
        "resume",
        "portfolio",
    ),
    "concept_frontend": (
        "frontend",
        "ui",
        "ux",
        "next.js",
        "nextjs",
        "react",
        "typescript",
        "tailwind",
        "streaming",
        "interface",
    ),
    "concept_llm": (
        "llm",
        "llms",
        "ai",
        "nlp",
        "ml",
        "pytorch",
        "transformer",
        "transformers",
        "generative",
        "model",
        "prompt",
        "structured output",
        "pydantic",
    ),
}


def tokenize(text: str, *, remove_stopwords: bool = True) -> list[str]:
    """Tokenize text while preserving technical tokens like Next.js, C++, and Recall@5."""
    raw_tokens = [m.group(0).lower().strip("._-") for m in TOKEN_PATTERN.finditer(text)]
    tokens = [tok for tok in raw_tokens if tok and (len(tok) > 1 or tok in {"c", "r"})]
    if remove_stopwords:
        return [tok for tok in tokens if tok not in STOPWORDS]
    return tokens


def _extract_concepts(text_lower: str, tokens: set[str]) -> list[str]:
    hits: list[str] = []
    for concept_key, terms in CONCEPT_GROUPS.items():
        for term in terms:
            if " " in term:
                if term in text_lower:
                    hits.append(concept_key)
                    break
            elif term in tokens:
                hits.append(concept_key)
                break
    return hits


class EmbeddingProvider(Protocol):
    """Protocol implemented by local or remote embedding backends."""

    dim: int

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        """Return L2-normalized float32 matrix with shape ``(len(texts), dim)``."""
        ...

    def embed_query(self, query: str) -> np.ndarray:
        """Return L2-normalized float32 vector with shape ``(dim,)``."""
        ...


class LocalHybridEmbedder:
    """Deterministic, zero-key dense embedder built on signed BLAKE2b feature hashing."""

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim

    def _hash_feature(self, feature: str) -> tuple[int, float]:
        digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
        value = int.from_bytes(digest, byteorder="little", signed=False)
        index = value % self.dim
        sign = 1.0 if ((value >> 32) & 1) == 0 else -1.0
        return index, sign

    def _add_feature(self, vec: np.ndarray, feature: str, weight: float) -> None:
        idx, sign = self._hash_feature(feature)
        vec[idx] += sign * weight

    def _encode_one(self, text: str) -> np.ndarray:
        vec = np.zeros(self.dim, dtype=np.float32)
        text_lower = text.lower()
        tokens = tokenize(text_lower, remove_stopwords=True)
        token_set = set(tokens)

        # Unigrams (weighted mildly sublinearly to prevent spam dominance)
        counts: dict[str, int] = {}
        for tok in tokens:
            counts[tok] = counts.get(tok, 0) + 1
        for tok, count in counts.items():
            self._add_feature(vec, f"w:{tok}", 1.0 + float(np.log1p(count - 1)))

        # Bigrams for technical phrases ("semantic cache", "claim verifier")
        for i in range(len(tokens) - 1):
            self._add_feature(vec, f"bi:{tokens[i]}_{tokens[i + 1]}", 1.15)

        # Character 4-grams for partial/morphological matching
        for tok in token_set:
            if len(tok) >= 4:
                padded = f"<{tok}>"
                for i in range(len(padded) - 3):
                    self._add_feature(vec, f"c4:{padded[i : i + 4]}", 0.35)

        # Shared canonical domain concept dimensions (strong semantic bridge)
        for concept in _extract_concepts(text_lower, token_set):
            self._add_feature(vec, f"grp:{concept}", 2.2)

        norm = float(np.linalg.norm(vec))
        if norm > 1e-8:
            vec /= norm
        return vec

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dim), dtype=np.float32)
        return np.vstack([self._encode_one(t) for t in texts])

    def embed_query(self, query: str) -> np.ndarray:
        return self._encode_one(query)


def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    """Return cosine similarity between two 1D vectors."""
    denom = float(np.linalg.norm(vec_a) * np.linalg.norm(vec_b))
    if denom <= 1e-8:
        return 0.0
    return float(np.dot(vec_a, vec_b) / denom)


class FastEmbedNeuralProvider:
    """Optional real neural bi-encoder provider via ``fastembed`` (BAAI/bge-small-en-v1.5)."""

    def __init__(self, model_name: str = "BAAI/bge-small-en-v1.5") -> None:
        from fastembed import TextEmbedding  # type: ignore[import-not-found]

        self._model = TextEmbedding(model_name=model_name)
        self.dim = 384

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dim), dtype=np.float32)
        vectors = np.vstack([np.asarray(v, dtype=np.float32) for v in self._model.embed(texts)])
        norms = np.linalg.norm(vectors, axis=1, keepdims=True)
        norms = np.where(norms > 1e-8, norms, 1.0)
        return (vectors / norms).astype(np.float32)

    def embed_query(self, query: str) -> np.ndarray:
        return self.embed_texts([query])[0]


def get_embedder() -> EmbeddingProvider:
    """Return cached singleton embedding provider based on ``EMBEDDING_PROVIDER``."""
    return _get_cached_embedder()


@lru_cache
def _get_cached_embedder() -> EmbeddingProvider:
    from app.config import get_settings

    settings = get_settings()
    if settings.embedding_provider.lower() == "neural":
        try:
            return FastEmbedNeuralProvider()
        except Exception:
            # Graceful zero-crash fallback when optional neural extra is not installed.
            return LocalHybridEmbedder(dim=384)
    return LocalHybridEmbedder(dim=384)
