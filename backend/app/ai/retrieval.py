"""Hybrid retrieval engine: BM25Okapi + Dense Vectors + RRF + Reranking."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

import numpy as np
from rank_bm25 import BM25Okapi
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.embeddings import EmbeddingProvider, get_embedder, tokenize
from app.db.models import Job, Post, User

EntityType = Literal[
    "user",
    "post",
    "job",
    "company",
    "group",
    "course",
    "product",
    "school",
    "event",
    "service",
]
RetrievalMode = Literal["hybrid", "bm25", "vector"]


@dataclass(frozen=True)
class RerankWeights:
    """Tunable stage weights used by the lightweight explainable reranker."""

    rrf: float = 0.45
    vector: float = 0.25
    term_coverage: float = 0.15
    skill_overlap: float = 0.10
    recency: float = 0.05


@dataclass
class SearchDocument:
    """Normalized indexable representation for users, posts, and jobs."""

    doc_id: str
    entity_type: EntityType
    title: str
    subtitle: str
    text: str
    skills: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    created_at: datetime | None = None

    @property
    def citation_prefix(self) -> str:
        return {
            "user": "U",
            "post": "P",
            "job": "J",
            "company": "C",
            "group": "G",
            "course": "K",
            "product": "R",
            "school": "S",
            "event": "E",
            "service": "V",
        }.get(self.entity_type, "P")


@dataclass
class SearchFilter:
    """Optional metadata pre-filters applied before ranking."""

    entity_types: set[EntityType] | None = None
    location: str | None = None
    experience_level: str | None = None
    is_remote: bool | None = None
    min_trust_score: float | None = None
    author_id: str | None = None

    def matches(self, doc: SearchDocument) -> bool:
        if self.entity_types and doc.entity_type not in self.entity_types:
            return False
        if self.location:
            doc_loc = str(doc.metadata.get("location", "")).lower()
            if self.location.lower() not in doc_loc:
                return False
        if self.experience_level:
            doc_level = str(doc.metadata.get("experience_level", "")).lower()
            if doc_level != self.experience_level.lower():
                return False
        if self.is_remote is not None:
            if doc.metadata.get("is_remote") is not self.is_remote:
                return False
        if self.min_trust_score is not None:
            trust = doc.metadata.get("trust_score")
            if trust is None or float(trust) < self.min_trust_score:
                return False
        if self.author_id:
            if doc.metadata.get("author_id") != self.author_id:
                return False
        return True


@dataclass
class ScoredDocument:
    """Ranked result carrying full per-stage score breakdown for explainability."""

    document: SearchDocument
    bm25_score: float
    vector_score: float
    rrf_score: float
    rerank_score: float
    bm25_rank: int | None
    vector_rank: int | None
    term_coverage: float
    matched_terms: list[str]
    matched_skills: list[str]


def compute_rrf_scores(
    rankings: list[list[str]],
    *,
    k: int = 60,
) -> dict[str, float]:
    """Compute Reciprocal Rank Fusion scores across one or more ranked ID lists.

    Formula: ``RRF(d) = sum(1 / (k + rank_r(d)))`` with 1-based ranks.
    """
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank_idx, doc_id in enumerate(ranking, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + (1.0 / (k + rank_idx))
    return scores


def _recency_score(created_at: datetime | None, reference: datetime) -> float:
    if created_at is None:
        return 0.5
    ts = created_at if created_at.tzinfo else created_at.replace(tzinfo=UTC)
    age_days = max(0.0, (reference - ts).total_seconds() / 86400.0)
    # Gentle decay: fresh posts/jobs near 1.0, ~30 days old around 0.5
    return 1.0 / (1.0 + age_days / 30.0)


def _normalize_dict_scores(raw: dict[str, float]) -> dict[str, float]:
    if not raw:
        return {}
    max_val = max(raw.values())
    if max_val <= 1e-12:
        return {k: 0.0 for k in raw}
    return {k: v / max_val for k, v in raw.items()}


class HybridRetriever:
    """In-memory hybrid BM25 + dense vector retriever with RRF fusion and reranking."""

    def __init__(
        self,
        documents: list[SearchDocument],
        embedder: EmbeddingProvider | None = None,
        *,
        rrf_k: int = 60,
        candidate_pool: int = 20,
        weights: RerankWeights | None = None,
        precomputed_matrix: np.ndarray | None = None,
    ) -> None:
        self.documents = documents
        self.embedder = embedder or get_embedder()
        self.rrf_k = rrf_k
        self.candidate_pool = candidate_pool
        self.weights = weights or RerankWeights()

        self._doc_by_id: dict[str, SearchDocument] = {d.doc_id: d for d in documents}
        self._tokenized: list[list[str]] = [
            tokenize(f"{d.title} {d.subtitle} {d.text} {' '.join(d.skills)}") for d in documents
        ]
        self._token_sets: list[set[str]] = [set(toks) for toks in self._tokenized]
        self._bm25 = BM25Okapi(self._tokenized) if documents else None
        if precomputed_matrix is not None and precomputed_matrix.shape[0] == len(documents):
            self._matrix = precomputed_matrix.astype(np.float32, copy=False)
        else:
            self._matrix = self.embedder.embed_texts(
                [f"{d.title} {d.subtitle} {d.text} {' '.join(d.skills)}" for d in documents]
            )

    def search(
        self,
        query: str,
        *,
        mode: RetrievalMode = "hybrid",
        filters: SearchFilter | None = None,
        top_k: int = 10,
        reference_time: datetime | None = None,
    ) -> list[ScoredDocument]:
        """Run BM25, dense vector, or hybrid RRF + reranking search."""
        cleaned_query = query.strip()
        if not cleaned_query or not self.documents or self._bm25 is None:
            return []

        eligible_indices = [
            idx for idx, doc in enumerate(self.documents) if filters is None or filters.matches(doc)
        ]
        if not eligible_indices:
            return []

        query_tokens = tokenize(cleaned_query)
        query_token_set = set(query_tokens)
        query_lower = cleaned_query.lower()
        ref_time = reference_time or datetime.now(UTC)

        # 1. Sparse BM25 scoring over full corpus (preserves IDF stats), then restrict to eligible
        raw_bm25_all = self._bm25.get_scores(query_tokens)
        bm25_scores = {
            self.documents[i].doc_id: max(0.0, float(raw_bm25_all[i])) for i in eligible_indices
        }
        bm25_ranked_ids = [
            doc_id for doc_id, _ in sorted(bm25_scores.items(), key=lambda kv: kv[1], reverse=True)
        ][: self.candidate_pool]
        bm25_ranks = {doc_id: rank for rank, doc_id in enumerate(bm25_ranked_ids, start=1)}

        # 2. Dense vector cosine similarity
        query_vec = self.embedder.embed_query(cleaned_query)
        dense_all = self._matrix @ query_vec
        vector_scores = {
            self.documents[i].doc_id: max(0.0, float(dense_all[i])) for i in eligible_indices
        }
        vector_ranked_ids = [
            doc_id
            for doc_id, _ in sorted(vector_scores.items(), key=lambda kv: kv[1], reverse=True)
        ][: self.candidate_pool]
        vector_ranks = {doc_id: rank for rank, doc_id in enumerate(vector_ranked_ids, start=1)}

        # 3. Mode selection & fusion
        if mode == "bm25":
            candidate_ids = bm25_ranked_ids
            rrf_scores = compute_rrf_scores([bm25_ranked_ids], k=self.rrf_k)
        elif mode == "vector":
            candidate_ids = vector_ranked_ids
            rrf_scores = compute_rrf_scores([vector_ranked_ids], k=self.rrf_k)
        else:
            rrf_scores = compute_rrf_scores([bm25_ranked_ids, vector_ranked_ids], k=self.rrf_k)
            candidate_ids = [
                doc_id
                for doc_id, _ in sorted(rrf_scores.items(), key=lambda kv: kv[1], reverse=True)
            ][: self.candidate_pool]

        norm_rrf = _normalize_dict_scores(rrf_scores)
        norm_vec = _normalize_dict_scores({cid: vector_scores[cid] for cid in candidate_ids})
        doc_index_by_id = {doc.doc_id: idx for idx, doc in enumerate(self.documents)}

        # 4. Explainable reranking
        scored: list[ScoredDocument] = []
        for doc_id in candidate_ids:
            doc = self._doc_by_id[doc_id]
            doc_idx = doc_index_by_id[doc_id]
            doc_tok_set = self._token_sets[doc_idx]

            matched_terms = sorted(query_token_set & doc_tok_set)
            term_coverage = len(matched_terms) / len(query_token_set) if query_token_set else 0.0

            matched_skills = [
                skill
                for skill in doc.skills
                if skill.lower() in query_lower or bool(set(tokenize(skill)) & query_token_set)
            ]
            skill_overlap = min(1.0, len(matched_skills) / max(1, min(3, len(query_token_set))))

            if mode == "bm25":
                final_score = bm25_scores[doc_id]
            elif mode == "vector":
                final_score = vector_scores[doc_id]
            else:
                rec = _recency_score(doc.created_at, ref_time)
                final_score = (
                    self.weights.rrf * norm_rrf.get(doc_id, 0.0)
                    + self.weights.vector * norm_vec.get(doc_id, 0.0)
                    + self.weights.term_coverage * term_coverage
                    + self.weights.skill_overlap * skill_overlap
                    + self.weights.recency * rec
                )

            scored.append(
                ScoredDocument(
                    document=doc,
                    bm25_score=round(bm25_scores[doc_id], 4),
                    vector_score=round(vector_scores[doc_id], 4),
                    rrf_score=round(rrf_scores.get(doc_id, 0.0), 5),
                    rerank_score=round(final_score, 4),
                    bm25_rank=bm25_ranks.get(doc_id),
                    vector_rank=vector_ranks.get(doc_id),
                    term_coverage=round(term_coverage, 4),
                    matched_terms=matched_terms,
                    matched_skills=matched_skills,
                )
            )

        scored.sort(key=lambda item: item.rerank_score, reverse=True)
        return scored[:top_k]


def user_to_document(user: User) -> SearchDocument:
    proj_text = " ".join(f"{p.get('name', '')} {p.get('summary', '')}" for p in user.projects)
    exp_text = " ".join(
        f"{e.get('title', '')} {e.get('company', '')} {' '.join(e.get('highlights', []))}"
        for e in user.experience
    )
    return SearchDocument(
        doc_id=user.id,
        entity_type="user",
        title=user.name,
        subtitle=user.headline,
        text=f"{user.bio} {exp_text} {proj_text} {user.company} {user.location}",
        skills=list(user.skills),
        metadata={
            "handle": user.handle,
            "role_type": user.role_type,
            "company": user.company,
            "location": user.location,
            "experience_level": user.experience_level,
            "open_to_work": user.open_to_work,
            "verified_builder": user.verified_builder,
            "author_id": user.id,
        },
        created_at=user.created_at,
    )


def post_to_document(post: Post) -> SearchDocument:
    author_name = post.author.name if post.author else post.author_id
    author_headline = post.author.headline if post.author else ""
    clean_tags = [t.lstrip("#") for t in post.tags]
    return SearchDocument(
        doc_id=post.id,
        entity_type="post",
        title=f"Post by {author_name}",
        subtitle=author_headline,
        text=f"{post.content} {' '.join(post.tags)}",
        skills=clean_tags,
        metadata={
            "author_id": post.author_id,
            "author_name": author_name,
            "tags": list(post.tags),
            "likes_count": post.likes_count,
            "location": post.author.location if post.author else "",
            "moderation_status": post.moderation_status,
        },
        created_at=post.created_at,
    )


def job_to_document(job: Job) -> SearchDocument:
    all_skills = list(dict.fromkeys([*job.required_skills, *job.preferred_skills]))
    return SearchDocument(
        doc_id=job.id,
        entity_type="job",
        title=f"{job.title} — {job.company}",
        subtitle=f"{job.location} • {job.employment_type} • {job.salary_range}",
        text=f"{job.title} {job.company} {job.description}",
        skills=all_skills,
        metadata={
            "company": job.company,
            "location": job.location,
            "is_remote": job.is_remote,
            "employment_type": job.employment_type,
            "experience_level": job.experience_level,
            "salary_range": job.salary_range,
            "trust_score": job.trust_score,
            "required_skills": list(job.required_skills),
            "preferred_skills": list(job.preferred_skills),
            "author_id": job.poster_id,
        },
        created_at=job.created_at,
    )


async def build_retriever_from_db(db: AsyncSession) -> HybridRetriever:
    """Load all users, posts, jobs, and vertical catalog docs into a fresh ``HybridRetriever``."""
    from app.ai.catalog import CATALOG_DOCUMENTS

    users = list((await db.scalars(select(User))).all())
    posts = list((await db.scalars(select(Post).options(selectinload(Post.author)))).all())
    jobs = list((await db.scalars(select(Job))).all())

    docs: list[SearchDocument] = [
        *(user_to_document(u) for u in users),
        *(post_to_document(p) for p in posts),
        *(job_to_document(j) for j in jobs),
        *CATALOG_DOCUMENTS,
    ]
    return HybridRetriever(docs, embedder=get_embedder())
