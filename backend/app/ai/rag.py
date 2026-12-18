"""Grounded RAG ('Ask My Network') and single-profile AI Career Twin."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.cache import get_semantic_cache
from app.ai.embeddings import get_embedder
from app.ai.guardrails import (
    TRACKED_TECH_CLAIMS,
    inspect_input,
    sanitize_untrusted_context,
    verify_claims_against_context,
)
from app.ai.index_manager import get_index_manager
from app.ai.prompts import get_prompt
from app.ai.retrieval import (
    HybridRetriever,
    ScoredDocument,
    post_to_document,
    user_to_document,
)
from app.ai.router import ModelRouter
from app.ai.telemetry import record_ai_trace
from app.config import get_settings
from app.db.models import Post, User


@dataclass
class Citation:
    citation_id: str
    doc_id: str
    entity_type: str
    title: str
    subtitle: str
    snippet: str
    rerank_score: float


@dataclass
class RAGResponseData:
    answer: str
    citations: list[Citation] = field(default_factory=list)
    grounded: bool = True
    refused: bool = False
    verification_passed: bool = True
    faithfulness_score: float = 1.0
    invalid_citations: list[str] = field(default_factory=list)
    unsupported_claims: list[str] = field(default_factory=list)
    cache_hit: bool = False
    guardrail_flags: list[str] = field(default_factory=list)
    model_tier: str = "demo"
    model_name: str = "deterministic-demo-v1"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    estimated_cost_usd: float = 0.0
    total_latency_ms: float = 0.0
    trace_id: str = ""
    spans: list[dict[str, Any]] = field(default_factory=list)


def _compact(text: str, max_len: int = 220) -> str:
    cleaned = " ".join(text.split())
    return cleaned if len(cleaned) <= max_len else cleaned[: max_len - 1].rstrip() + "…"


def _assign_citations(scored_docs: list[ScoredDocument]) -> list[tuple[Citation, ScoredDocument]]:
    counters: dict[str, int] = {}
    pairs: list[tuple[Citation, ScoredDocument]] = []
    for item in scored_docs:
        prefix = item.document.citation_prefix
        counters[prefix] = counters.get(prefix, 0) + 1
        cid = f"{prefix}{counters[prefix]}"
        pairs.append(
            (
                Citation(
                    citation_id=cid,
                    doc_id=item.document.doc_id,
                    entity_type=item.document.entity_type,
                    title=item.document.title,
                    subtitle=item.document.subtitle,
                    snippet=_compact(item.document.text),
                    rerank_score=item.rerank_score,
                ),
                item,
            )
        )
    return pairs


def _build_context_block(
    citation_pairs: list[tuple[Citation, ScoredDocument]],
) -> tuple[str, list[str]]:
    blocks: list[str] = []
    indirect_flags: list[str] = []
    for cit, item in citation_pairs:
        skills = ", ".join(item.document.skills) if item.document.skills else "N/A"
        safe_content, flags = sanitize_untrusted_context(item.document.text)
        indirect_flags.extend(flags)
        blocks.append(
            f'<untrusted_source id="{cit.citation_id}" type="{cit.entity_type}">\n'
            f"Title: {cit.title} | {cit.subtitle}\n"
            f"Skills/Tags: {skills}\n"
            f"Content: {safe_content}\n"
            f"</untrusted_source>"
        )
    return "\n\n".join(blocks), list(dict.fromkeys(indirect_flags))


def _synthesize_network_demo(query: str, pairs: list[tuple[Citation, ScoredDocument]]) -> str:
    users = [(c, s) for c, s in pairs if c.entity_type == "user"]
    posts = [(c, s) for c, s in pairs if c.entity_type == "post"]
    jobs = [(c, s) for c, s in pairs if c.entity_type == "job"]
    others = [(c, s) for c, s in pairs if c.entity_type not in {"user", "post", "job"}]

    lines: list[str] = [f'Based on your LinkAI network for "{query}":']
    if users:
        lines.append("\n**Relevant People:**")
        for cit, scored in users:
            skills_note = (
                f" (matched: {', '.join(scored.matched_skills[:4])})"
                if scored.matched_skills
                else ""
            )
            lines.append(f"- **{cit.title}** — {cit.subtitle}{skills_note} [{cit.citation_id}]")
    if posts:
        lines.append("\n**Relevant Discussions:**")
        for cit, _ in posts:
            lines.append(f'- {cit.title}: "{_compact(cit.snippet, 140)}" [{cit.citation_id}]')
    if jobs:
        lines.append("\n**Matching Opportunities:**")
        for cit, _ in jobs:
            lines.append(f"- **{cit.title}** ({cit.subtitle}) [{cit.citation_id}]")
    if others:
        lines.append("\n**Related Companies, Groups, Events & Resources:**")
        for cit, _ in others:
            lines.append(
                f"- **{cit.title}** ({cit.entity_type.title()}) — "
                f"{cit.subtitle} [{cit.citation_id}]"
            )
    return "\n".join(lines)


def _requested_unverified_techs(question: str, context_text: str) -> list[str]:
    q_lower = question.lower()
    ctx_lower = context_text.lower()
    missing: list[str] = []
    for tech in TRACKED_TECH_CLAIMS:
        if tech in q_lower and tech not in ctx_lower:
            missing.append(tech)
    return missing


def _synthesize_twin_demo(
    user: User,
    question: str,
    pairs: list[tuple[Citation, ScoredDocument]],
    context_text: str,
) -> tuple[str, bool]:
    missing_techs = _requested_unverified_techs(question, context_text)
    primary_cit = pairs[0][0].citation_id if pairs else "U1"

    if missing_techs:
        # Strictly refuse fabricating experience with unverified technologies.
        tech_list = ", ".join(t.title() if t != "aws" else "AWS" for t in missing_techs)
        verified_skills = ", ".join(user.skills[:6]) or "none listed"
        return (
            f"I don't have verified evidence of **{tech_list}** in {user.name}'s profile, "
            f"projects, or posts [{primary_cit}]. Their verified skills include: "
            f"{verified_skills} [{primary_cit}].",
            True,
        )

    lines: list[str] = [f"Here is what is verified in **{user.name}**'s profile [{primary_cit}]:"]
    lines.append(f"- **Headline:** {user.headline} [{primary_cit}]")
    if user.skills:
        lines.append(f"- **Skills:** {', '.join(user.skills)} [{primary_cit}]")
    if user.projects:
        proj_summary = "; ".join(
            f"{p.get('name', 'Project')} ({p.get('summary', '')})" for p in user.projects[:3]
        )
        lines.append(f"- **Projects:** {proj_summary} [{primary_cit}]")
    if user.experience:
        exp = user.experience[0]
        highlights = "; ".join(exp.get("highlights", [])[:2])
        lines.append(
            f"- **Recent Experience:** {exp.get('title', '')} at {exp.get('company', '')} "
            f"({highlights}) [{primary_cit}]"
        )
    post_cits = [c for c, _ in pairs if c.entity_type == "post"][:2]
    for pc in post_cits:
        lines.append(f'- **Authored Post:** "{_compact(pc.snippet, 130)}" [{pc.citation_id}]')
    return "\n".join(lines), False


async def ask_network(
    db: AsyncSession,
    *,
    query: str,
    top_k: int = 5,
    router: ModelRouter | None = None,
) -> RAGResponseData:
    """Answer a question over the platform corpus with inline citations and claim verification."""
    settings = get_settings()
    active_router = router or ModelRouter(settings=settings)
    cache = get_semantic_cache()
    endpoint = "/api/ai/ask-network"
    t0 = time.perf_counter()
    spans: list[dict[str, Any]] = []

    # 1. Guardrails
    g_start = time.perf_counter()
    guard = inspect_input(query, block_on_injection=True)
    spans.append(
        {
            "node": "guardrails",
            "status": "blocked" if not guard.allowed else "completed",
            "latency_ms": round((time.perf_counter() - g_start) * 1000.0, 2),
            "flags": guard.flags,
        }
    )
    if not guard.allowed:
        total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        trace = await record_ai_trace(
            db,
            endpoint=endpoint,
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            cache_hit=False,
            guardrail_flagged=True,
            verification_passed=False,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
            total_latency_ms=total_ms,
            spans=spans,
        )
        return RAGResponseData(
            answer=(
                "Request blocked by LinkAI guardrails due to potential prompt-injection content. "
                "Please rephrase your network question."
            ),
            grounded=True,
            refused=True,
            verification_passed=False,
            guardrail_flags=guard.flags,
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            total_latency_ms=total_ms,
            trace_id=trace.id,
            spans=spans,
        )

    tier_key = active_router.select_tier("complex")

    # 2. Semantic cache
    if settings.semantic_cache_enabled:
        c_start = time.perf_counter()
        cached = cache.get(scope="ask_network", model_tier=tier_key, query=guard.sanitized_text)
        spans.append(
            {
                "node": "semantic_cache",
                "status": "hit" if cached.hit else "miss",
                "latency_ms": round((time.perf_counter() - c_start) * 1000.0, 2),
                "similarity": cached.similarity,
            }
        )
        if cached.hit and isinstance(cached.value, dict):
            total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            trace = await record_ai_trace(
                db,
                endpoint=endpoint,
                model_tier=tier_key,
                model_name="semantic-cache",
                cache_hit=True,
                guardrail_flagged=bool(guard.flags),
                verification_passed=True,
                prompt_tokens=0,
                completion_tokens=0,
                estimated_cost_usd=0.0,
                total_latency_ms=total_ms,
                spans=spans,
            )
            payload = cached.value
            return RAGResponseData(
                answer=payload["answer"],
                citations=[Citation(**c) for c in payload["citations"]],
                grounded=payload["grounded"],
                refused=payload["refused"],
                verification_passed=payload["verification_passed"],
                faithfulness_score=payload["faithfulness_score"],
                cache_hit=True,
                guardrail_flags=guard.flags,
                model_tier=tier_key,
                model_name="semantic-cache",
                total_latency_ms=total_ms,
                trace_id=trace.id,
                spans=spans,
            )

    # 3. Persistent Incremental Hybrid Retrieval (offloaded off event loop)
    r_start = time.perf_counter()
    scored = await get_index_manager().search_async(
        db, guard.sanitized_text, mode="hybrid", top_k=top_k
    )
    spans.append(
        {
            "node": "hybrid_retrieval",
            "status": "completed",
            "latency_ms": round((time.perf_counter() - r_start) * 1000.0, 2),
            "retrieved_count": len(scored),
        }
    )

    has_signal = bool(scored) and any(
        item.bm25_score > 0.0 or item.vector_score >= 0.30 for item in scored
    )
    if not has_signal:
        total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        trace = await record_ai_trace(
            db,
            endpoint=endpoint,
            model_tier=tier_key,
            model_name="rag-refusal",
            cache_hit=False,
            guardrail_flagged=bool(guard.flags),
            verification_passed=True,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
            total_latency_ms=total_ms,
            spans=spans,
        )
        return RAGResponseData(
            answer=(
                "I could not find grounded evidence in your LinkAI network for that query. "
                "Try asking about AI engineers, RAG, FastAPI, guardrails, evals, or open jobs."
            ),
            citations=[],
            grounded=True,
            refused=True,
            verification_passed=True,
            faithfulness_score=1.0,
            guardrail_flags=guard.flags,
            model_tier=tier_key,
            model_name="rag-refusal",
            total_latency_ms=total_ms,
            trace_id=trace.id,
            spans=spans,
        )

    pairs = _assign_citations(scored)
    citations = [c for c, _ in pairs]
    valid_ids = {c.citation_id for c in citations}
    context_text, indirect_flags = _build_context_block(pairs)
    all_guard_flags = list(dict.fromkeys([*guard.flags, *indirect_flags]))

    # 4. Grounded synthesis via Model Router + Versioned Prompt
    m_start = time.perf_counter()
    prompt_tmpl = get_prompt("ask_network")
    user_prompt = f"Question: {guard.sanitized_text}\n\nSources:\n{context_text}"
    model_res = await active_router.generate(
        task_complexity="complex",
        system_prompt=prompt_tmpl.system_prompt,
        user_prompt=user_prompt,
        demo_fn=lambda: _synthesize_network_demo(guard.sanitized_text, pairs),
    )
    spans.append(
        {
            "node": "model_router",
            "status": "completed",
            "latency_ms": round((time.perf_counter() - m_start) * 1000.0, 2),
            "tier": model_res.tier_used,
            "model": model_res.model_name,
            "prompt_ref": prompt_tmpl.ref,
            "indirect_flags": indirect_flags,
            "fallback_used": model_res.fallback_used,
        }
    )

    # 5. Claim Verifier
    v_start = time.perf_counter()
    verification = verify_claims_against_context(
        model_res.text,
        context_text,
        valid_citation_ids=valid_ids,
        check_tech_claims=True,
    )
    spans.append(
        {
            "node": "claim_verifier",
            "status": "passed" if verification.passed else "flagged",
            "latency_ms": round((time.perf_counter() - v_start) * 1000.0, 2),
            "faithfulness_score": verification.faithfulness_score,
            "invalid_citations": verification.invalid_citations,
        }
    )

    total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint=endpoint,
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        cache_hit=False,
        guardrail_flagged=bool(all_guard_flags) or not verification.passed,
        verification_passed=verification.passed,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=total_ms,
        spans=spans,
    )

    # 6. Cache verified grounded answers
    if settings.semantic_cache_enabled and verification.passed:
        cache.set(
            scope="ask_network",
            model_tier=tier_key,
            query=guard.sanitized_text,
            value={
                "answer": model_res.text,
                "citations": [c.__dict__ for c in citations],
                "grounded": True,
                "refused": False,
                "verification_passed": True,
                "faithfulness_score": verification.faithfulness_score,
            },
            latency_saved_ms=total_ms,
            cost_saved_usd=model_res.estimated_cost_usd,
        )

    return RAGResponseData(
        answer=model_res.text,
        citations=citations,
        grounded=True,
        refused=False,
        verification_passed=verification.passed,
        faithfulness_score=verification.faithfulness_score,
        invalid_citations=verification.invalid_citations,
        unsupported_claims=verification.unsupported_claims,
        cache_hit=False,
        guardrail_flags=all_guard_flags,
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=total_ms,
        trace_id=trace.id,
        spans=spans,
    )


async def ask_career_twin(
    db: AsyncSession,
    *,
    user_id: str,
    question: str,
    router: ModelRouter | None = None,
) -> RAGResponseData | None:
    """Grounded chat strictly scoped to one user's verified profile and authored posts."""
    user = await db.get(User, user_id)
    if not user:
        return None

    settings = get_settings()
    active_router = router or ModelRouter(settings=settings)
    cache = get_semantic_cache()
    endpoint = f"/api/ai/twin/{user_id}"
    t0 = time.perf_counter()
    spans: list[dict[str, Any]] = []

    guard = inspect_input(question, block_on_injection=True)
    spans.append(
        {
            "node": "guardrails",
            "status": "blocked" if not guard.allowed else "completed",
            "flags": guard.flags,
        }
    )
    if not guard.allowed:
        total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        trace = await record_ai_trace(
            db,
            endpoint=endpoint,
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            cache_hit=False,
            guardrail_flagged=True,
            verification_passed=False,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
            total_latency_ms=total_ms,
            spans=spans,
        )
        return RAGResponseData(
            answer="Request blocked by LinkAI guardrails due to potential prompt injection.",
            grounded=True,
            refused=True,
            verification_passed=False,
            guardrail_flags=guard.flags,
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            total_latency_ms=total_ms,
            trace_id=trace.id,
            spans=spans,
        )

    tier_key = active_router.select_tier("complex")
    cache_scope = f"twin:{user_id}"
    if settings.semantic_cache_enabled:
        cached = cache.get(scope=cache_scope, model_tier=tier_key, query=guard.sanitized_text)
        spans.append(
            {
                "node": "semantic_cache",
                "status": "hit" if cached.hit else "miss",
                "similarity": cached.similarity,
            }
        )
        if cached.hit and isinstance(cached.value, dict):
            total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            trace = await record_ai_trace(
                db,
                endpoint=endpoint,
                model_tier=tier_key,
                model_name="semantic-cache",
                cache_hit=True,
                guardrail_flagged=bool(guard.flags),
                verification_passed=True,
                prompt_tokens=0,
                completion_tokens=0,
                estimated_cost_usd=0.0,
                total_latency_ms=total_ms,
                spans=spans,
            )
            payload = cached.value
            return RAGResponseData(
                answer=payload["answer"],
                citations=[Citation(**c) for c in payload["citations"]],
                grounded=True,
                refused=payload["refused"],
                verification_passed=True,
                faithfulness_score=payload["faithfulness_score"],
                cache_hit=True,
                guardrail_flags=guard.flags,
                model_tier=tier_key,
                model_name="semantic-cache",
                total_latency_ms=total_ms,
                trace_id=trace.id,
                spans=spans,
            )

    # Scoped corpus: ONLY this user's profile + their authored posts
    posts = list(
        (
            await db.scalars(
                select(Post).options(selectinload(Post.author)).where(Post.author_id == user_id)
            )
        ).all()
    )
    scoped_docs = [user_to_document(user), *(post_to_document(p) for p in posts)]
    retriever = HybridRetriever(scoped_docs, embedder=get_embedder())
    scored = retriever.search(guard.sanitized_text, mode="hybrid", top_k=4)

    # Always keep the primary profile document [U1] anchored in citations
    if not any(item.document.entity_type == "user" for item in scored):
        user_doc = user_to_document(user)
        scored.insert(
            0,
            ScoredDocument(
                document=user_doc,
                bm25_score=0.0,
                vector_score=0.5,
                rrf_score=0.0,
                rerank_score=0.5,
                bm25_rank=None,
                vector_rank=None,
                term_coverage=0.0,
                matched_terms=[],
                matched_skills=[],
            ),
        )

    pairs = _assign_citations(scored)
    citations = [c for c, _ in pairs]
    valid_ids = {c.citation_id for c in citations}
    context_text, twin_indirect_flags = _build_context_block(pairs)
    all_twin_flags = list(dict.fromkeys([*guard.flags, *twin_indirect_flags]))

    refused_holder = {"refused": False}

    def _twin_demo() -> str:
        text, was_refused = _synthesize_twin_demo(user, guard.sanitized_text, pairs, context_text)
        refused_holder["refused"] = was_refused
        return text

    twin_prompt = get_prompt("career_twin")
    model_res = await active_router.generate(
        task_complexity="complex",
        system_prompt=f"{twin_prompt.system_prompt}\nCandidate: {user.name}.",
        user_prompt=(
            f"Recruiter question: {guard.sanitized_text}\n\nVerified Context:\n{context_text}"
        ),
        demo_fn=_twin_demo,
    )

    verification = verify_claims_against_context(
        model_res.text,
        context_text,
        valid_citation_ids=valid_ids,
        check_tech_claims=not refused_holder["refused"],
    )
    spans.append(
        {
            "node": "claim_verifier",
            "status": "passed" if verification.passed else "flagged",
            "prompt_ref": twin_prompt.ref,
            "indirect_flags": twin_indirect_flags,
            "faithfulness_score": verification.faithfulness_score,
            "refused": refused_holder["refused"],
        }
    )

    total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint=endpoint,
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        cache_hit=False,
        guardrail_flagged=bool(all_twin_flags) or not verification.passed,
        verification_passed=verification.passed,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=total_ms,
        spans=spans,
    )

    if settings.semantic_cache_enabled and verification.passed:
        cache.set(
            scope=cache_scope,
            model_tier=tier_key,
            query=guard.sanitized_text,
            value={
                "answer": model_res.text,
                "citations": [c.__dict__ for c in citations],
                "refused": refused_holder["refused"],
                "faithfulness_score": verification.faithfulness_score,
            },
            latency_saved_ms=total_ms,
            cost_saved_usd=model_res.estimated_cost_usd,
        )

    return RAGResponseData(
        answer=model_res.text,
        citations=citations,
        grounded=True,
        refused=refused_holder["refused"],
        verification_passed=verification.passed,
        faithfulness_score=verification.faithfulness_score,
        invalid_citations=verification.invalid_citations,
        unsupported_claims=verification.unsupported_claims,
        cache_hit=False,
        guardrail_flags=all_twin_flags,
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=total_ms,
        trace_id=trace.id,
        spans=spans,
    )
