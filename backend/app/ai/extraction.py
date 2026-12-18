"""Structured extraction & content copilot modules (resume, NL filters, post, thread)."""

from __future__ import annotations

import json
import math
import re
import time
from typing import Any, Literal

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.guardrails import inspect_input
from app.ai.index_manager import get_index_manager
from app.ai.prompts import get_prompt
from app.ai.retrieval import SearchFilter
from app.ai.router import ModelRouter
from app.ai.telemetry import record_ai_trace
from app.db.models import Comment, Post

PostTone = Literal["professional", "storytelling", "concise", "technical"]

KNOWN_SKILLS: tuple[str, ...] = (
    "Python",
    "FastAPI",
    "RAG",
    "BM25",
    "Embeddings",
    "Reranking",
    "Pydantic",
    "Next.js",
    "React",
    "TypeScript",
    "JavaScript",
    "Tailwind CSS",
    "SQL",
    "PostgreSQL",
    "pgvector",
    "Redis",
    "SQLite",
    "PyTorch",
    "Transformers",
    "NLP",
    "Agents",
    "LangGraph",
    "Guardrails",
    "Prompt Injection",
    "Evaluations",
    "MLOps",
    "Model Routing",
    "Semantic Caching",
    "Observability",
    "OpenTelemetry",
    "System Design",
    "SSE Streaming",
    "Docker",
    "Kubernetes",
    "Terraform",
    "Go",
    "Git",
    "NumPy",
    "pytest",
)

_KNOWN_LOCATIONS: tuple[str, ...] = (
    "bengaluru",
    "bangalore",
    "hyderabad",
    "pune",
    "mumbai",
    "delhi",
    "jaipur",
    "remote",
    "san francisco",
    "india",
    "usa",
)

_TAG_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("#RAG", ("rag", "retrieval", "citation", "grounding", "grounded")),
    ("#HybridSearch", ("bm25", "rrf", "hybrid search", "rerank", "vector")),
    ("#AIAgents", ("agent", "agents", "langgraph", "copilot", "multi-agent")),
    ("#Guardrails", ("guardrail", "pii", "injection", "hallucination", "moderation")),
    ("#Evals", ("eval", "evals", "recall@5", "mrr", "ndcg", "benchmark")),
    ("#FastAPI", ("fastapi", "pydantic", "async")),
    ("#MLOps", ("mlops", "semantic cache", "model routing", "latency", "observability")),
    ("#Hiring", ("hiring", "intern", "internship", "open role", "recruiter", "fresher")),
    ("#Frontend", ("next.js", "nextjs", "react", "tailwind", "ux", "streaming ui")),
    ("#SystemDesign", ("system design", "circuit breaker", "backoff", "distributed", "p99")),
    ("#BuildInPublic", ("phase", "commit", "mvp", "shipped", "built")),
    ("#Python", ("python", "pytest", "numpy", "sqlalchemy")),
)


def extract_known_skills(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    for skill in KNOWN_SKILLS:
        pat = re.escape(skill.lower())
        if re.search(rf"(?<![a-z0-9]){pat}(?![a-z0-9])", lower):
            found.append(skill)
    return found


def auto_tag_text(content: str, *, max_tags: int = 4) -> list[str]:
    """Deterministically infer relevant LinkedIn hashtags for a post."""
    lower = content.lower()
    tags: list[str] = []
    for tag, keywords in _TAG_RULES:
        if any(kw in lower for kw in keywords):
            tags.append(tag)
        if len(tags) >= max_tags:
            break
    if not tags:
        tags.append("#AIEngineering")
    return tags


def _parse_resume_deterministic(sanitized_text: str) -> dict[str, Any]:
    lines = [line.strip() for line in sanitized_text.splitlines() if line.strip()]
    detected_name = ""
    if lines and 1 <= len(lines[0].split()) <= 4 and not any(ch.isdigit() for ch in lines[0]):
        candidate = lines[0].strip(" -|•")
        if len(candidate) <= 48 and candidate[0].isupper():
            detected_name = candidate

    skills = extract_known_skills(sanitized_text)
    lower = sanitized_text.lower()

    years_match = re.search(r"(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)", lower)
    years_exp = float(years_match.group(1)) if years_match else 0.0
    if any(k in lower for k in ("staff", "principal", "lead", "senior")) or years_exp >= 5.0:
        level = "senior"
    elif any(k in lower for k in ("3rd year", "student", "fresher", "intern", "b.tech")):
        level = "fresher" if years_exp < 2.0 else "mid"
    elif years_exp >= 2.0:
        level = "mid"
    else:
        level = "fresher"

    top_skills = ", ".join(skills[:4]) or "Software Engineering"
    role_label = "Aspiring AI Engineer" if level == "fresher" else "AI & Applied ML Engineer"
    headline = f"{role_label} | {top_skills}"[:200]

    highlights = [
        line.lstrip("•-* ").strip()
        for line in lines
        if line.startswith(("•", "-", "*")) and len(line.strip()) > 12
    ][:5]
    if not highlights:
        highlights = [line for line in lines[1:4] if len(line) > 20][:3]

    suggestions: list[str] = []
    if not re.search(r"\d+%|\d+x|recall@\d|mrr|latency", lower):
        suggestions.append(
            "Quantify impact with measurable metrics "
            "(e.g., Recall@5 lift, latency reduction, cost saved)."
        )
    if "github" not in lower:
        suggestions.append("Add a GitHub repository link with README architecture notes and tests.")
    if "eval" not in lower:
        suggestions.append(
            "Highlight automated evaluation/testing practices to stand out for AI roles."
        )
    if len(skills) < 4:
        suggestions.append("List core stack keywords clearly (e.g., Python, FastAPI, RAG, SQL).")

    summary = (
        f"{role_label} with hands-on exposure to {top_skills}. "
        f"Profile extracted cleanly with PII scrubbed before processing."
    )
    return {
        "detected_name": detected_name,
        "suggested_headline": headline,
        "summary": summary,
        "skills": skills,
        "experience_level": level,
        "years_experience": years_exp,
        "highlights": highlights,
        "improvement_suggestions": suggestions,
    }


async def parse_resume(
    db: AsyncSession,
    *,
    raw_text: str,
    router: ModelRouter | None = None,
) -> dict[str, Any]:
    active_router = router or ModelRouter()
    t0 = time.perf_counter()
    guard = inspect_input(raw_text, block_on_injection=True)
    if not guard.allowed:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        trace = await record_ai_trace(
            db,
            endpoint="/api/ai/parse-resume",
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            cache_hit=False,
            guardrail_flagged=True,
            verification_passed=False,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
            total_latency_ms=elapsed_ms,
            spans=[{"node": "guardrails", "status": "blocked", "flags": guard.flags}],
        )
        raise ValueError(f"Resume text blocked by guardrails (trace_id={trace.id}).")

    fallback_data = _parse_resume_deterministic(guard.sanitized_text)
    resume_prompt = get_prompt("resume_extract")
    model_res = await active_router.generate(
        task_complexity="complex",
        system_prompt=resume_prompt.system_prompt,
        user_prompt=guard.sanitized_text,
        demo_fn=lambda: json.dumps(fallback_data),
    )

    try:
        parsed = json.loads(model_res.text)
        if not isinstance(parsed, dict) or "skills" not in parsed:
            parsed = fallback_data
    except json.JSONDecodeError:
        parsed = fallback_data

    # Normalize live LLM experience_level labels to strict Pydantic Literal values
    raw_level = str(parsed.get("experience_level", "")).lower()
    if raw_level not in {"fresher", "mid", "senior"}:
        if any(k in raw_level for k in ("entry", "student", "intern", "junior", "fresh")):
            parsed["experience_level"] = "fresher"
        elif any(k in raw_level for k in ("senior", "staff", "lead", "principal")):
            parsed["experience_level"] = "senior"
        elif "mid" in raw_level:
            parsed["experience_level"] = "mid"
        else:
            parsed["experience_level"] = fallback_data["experience_level"]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint="/api/ai/parse-resume",
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        cache_hit=False,
        guardrail_flagged=bool(guard.flags),
        verification_passed=True,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=elapsed_ms,
        spans=[
            {"node": "guardrails_pii_scrub", "status": "completed", "flags": guard.flags},
            {"node": "structured_extract", "status": "completed", "latency_ms": elapsed_ms},
        ],
    )
    return {
        **fallback_data,
        **parsed,
        "pii_redacted": guard.pii_redacted,
        "guardrail_flags": guard.flags,
        "trace_id": trace.id,
        "model_tier": model_res.tier_used,
    }


def _extract_recruiter_filters(query: str) -> dict[str, Any]:
    lower = query.lower()
    experience_level: str | None = None
    if any(
        k in lower for k in ("fresher", "intern", "internship", "3rd year", "student", "junior")
    ):
        experience_level = "fresher"
    elif any(k in lower for k in ("senior", "staff", "lead", "principal")):
        experience_level = "senior"
    elif "mid" in lower:
        experience_level = "mid"

    location: str | None = None
    for loc in _KNOWN_LOCATIONS:
        if loc in lower:
            location = "bengaluru" if loc == "bangalore" else loc
            break

    open_to_work: bool | None = None
    if any(
        phrase in lower
        for phrase in ("open to work", "open to internship", "open to internships", "looking for")
    ):
        open_to_work = True

    role_type: str | None = None
    if "recruiter" in lower:
        role_type = "recruiter"
    elif any(k in lower for k in ("engineer", "developer", "builder", "student", "intern")):
        role_type = "engineer"

    skills = extract_known_skills(query)
    return {
        "experience_level": experience_level,
        "location": location,
        "open_to_work": open_to_work,
        "role_type": role_type,
        "skills": skills,
        "semantic_query": query.strip(),
    }


async def run_recruiter_search(
    db: AsyncSession,
    *,
    query: str,
    top_k: int = 5,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    guard = inspect_input(query, block_on_injection=True)
    if not guard.allowed:
        raise ValueError("Recruiter query blocked by guardrails.")

    filters_dict = _extract_recruiter_filters(guard.sanitized_text)
    scored = await get_index_manager().search_async(
        db,
        guard.sanitized_text,
        mode="hybrid",
        filters=SearchFilter(
            entity_types={"user"},
            location=filters_dict["location"],
            experience_level=filters_dict["experience_level"],
        ),
        top_k=20,
    )

    # Apply metadata predicates not inside SearchFilter (open_to_work & role_type)
    candidates: list[dict[str, Any]] = []
    for item in scored:
        meta = item.document.metadata
        if filters_dict["open_to_work"] is True and meta.get("open_to_work") is not True:
            continue
        if filters_dict["role_type"] and meta.get("role_type") != filters_dict["role_type"]:
            continue
        candidates.append(
            {
                "user_id": item.document.doc_id,
                "name": item.document.title,
                "headline": item.document.subtitle,
                "location": meta.get("location", ""),
                "experience_level": meta.get("experience_level", ""),
                "open_to_work": bool(meta.get("open_to_work", False)),
                "skills": item.document.skills,
                "matched_skills": item.matched_skills,
                "rerank_score": item.rerank_score,
            }
        )
        if len(candidates) >= top_k:
            break

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint="/api/ai/recruiter-search",
        model_tier="fast",
        model_name="nl-filter-parser-v1",
        cache_hit=False,
        guardrail_flagged=bool(guard.flags),
        verification_passed=True,
        prompt_tokens=0,
        completion_tokens=0,
        estimated_cost_usd=0.0,
        total_latency_ms=elapsed_ms,
        spans=[
            {"node": "nl_to_structured_filters", "status": "completed", "filters": filters_dict},
            {
                "node": "hybrid_candidate_rank",
                "status": "completed",
                "matched_count": len(candidates),
            },
        ],
    )
    return {
        "original_query": query,
        "parsed_filters": filters_dict,
        "total_matches": len(candidates),
        "candidates": candidates,
        "trace_id": trace.id,
        "latency_ms": elapsed_ms,
    }


def _compose_post_demo(idea: str, tone: PostTone, tags: list[str]) -> str:
    tag_line = " ".join(tags)
    if tone == "concise":
        return (
            f"{idea.strip()}\n\n"
            "Key takeaway: measure quality, verify outputs, keep shipping.\n\n"
            f"{tag_line}"
        )
    if tone == "technical":
        return (
            f"Deep dive: {idea.strip()}\n\n"
            "Architecture highlights:\n"
            "• Explicit typed contracts at every boundary\n"
            "• Hybrid retrieval & verification instead of single-pass prompting\n"
            "• Reproducible evaluation metrics before claiming improvements\n\n"
            f"How are you handling this in production?\n\n{tag_line}"
        )
    if tone == "storytelling":
        return (
            f"I tried the naive approach first—and it broke fast.\n\n"
            f"So I rebuilt it around one idea: {idea.strip()}\n\n"
            "The biggest lesson? Real engineering shines in edge cases, guardrails, and "
            "honest benchmarks—not just happy-path demos.\n\n"
            f"What's one lesson you learned building AI features recently?\n\n{tag_line}"
        )
    # professional
    return (
        f"Sharing a practical milestone: {idea.strip()}\n\n"
        "Focus areas:\n"
        "1. Reliable end-to-end engineering over gimmicks\n"
        "2. Clear guardrails, caching, and latency/cost visibility\n"
        "3. Clean documentation so reviewers can test immediately\n\n"
        f"Feedback and suggestions are welcome!\n\n{tag_line}"
    )


async def compose_linkedin_post(
    db: AsyncSession,
    *,
    idea: str,
    tone: PostTone = "professional",
    router: ModelRouter | None = None,
) -> dict[str, Any]:
    active_router = router or ModelRouter()
    t0 = time.perf_counter()
    guard = inspect_input(idea, block_on_injection=True)
    if not guard.allowed:
        raise ValueError("Post idea blocked by guardrails.")

    tags = auto_tag_text(guard.sanitized_text)
    compose_prompt = get_prompt("compose_post")
    model_res = await active_router.generate(
        task_complexity="simple",
        system_prompt=f"{compose_prompt.system_prompt}\nRequested tone: {tone}.",
        user_prompt=f"Idea: {guard.sanitized_text}\nSuggested tags: {' '.join(tags)}",
        demo_fn=lambda: _compose_post_demo(guard.sanitized_text, tone, tags),
    )

    words = max(1, len(model_res.text.split()))
    read_time_seconds = max(10, math.ceil((words / 200.0) * 60))
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint="/api/ai/compose-post",
        model_tier=model_res.tier_used,
        model_name=model_res.model_name,
        cache_hit=False,
        guardrail_flagged=bool(guard.flags),
        verification_passed=True,
        prompt_tokens=model_res.prompt_tokens,
        completion_tokens=model_res.completion_tokens,
        estimated_cost_usd=model_res.estimated_cost_usd,
        total_latency_ms=elapsed_ms,
        spans=[{"node": "compose_post", "status": "completed", "tone": tone, "tags": tags}],
    )
    return {
        "draft": model_res.text,
        "tone": tone,
        "hashtags": tags,
        "read_time_seconds": read_time_seconds,
        "pii_redacted": guard.pii_redacted,
        "guardrail_flags": guard.flags,
        "model_tier": model_res.tier_used,
        "trace_id": trace.id,
    }


async def summarize_post_thread(
    db: AsyncSession,
    *,
    post: Post,
    comments: list[Comment],
) -> dict[str, Any]:
    t0 = time.perf_counter()
    topics = auto_tag_text(f"{post.content} {' '.join(c.content for c in comments)}", max_tags=3)
    questions = [c.content for c in comments if "?" in c.content][:3]
    takeaways: list[str] = [
        f"Discussion centers around {', '.join(t.lstrip('#') for t in topics)}.",
    ]
    for comment in comments[:3]:
        snippet = comment.content.strip()
        if len(snippet) > 120:
            snippet = snippet[:119].rstrip() + "…"
        author_label = comment.author.name if comment.author else comment.author_id
        takeaways.append(f"{author_label}: {snippet}")

    primary_topic = topics[0].lstrip("#")
    smart_replies = [
        f"Great breakdown on {primary_topic}! How are you benchmarking regressions in CI?",
        (
            f"Totally agree — pairing {primary_topic} with explicit guardrails and traces "
            "makes debugging much easier."
        ),
        (
            "Thanks for sharing! Would love to compare tradeoffs on latency vs quality "
            f"for {primary_topic}."
        ),
    ]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    trace = await record_ai_trace(
        db,
        endpoint=f"/api/ai/summarize-thread/{post.id}",
        model_tier="fast",
        model_name="thread-synthesizer-v1",
        cache_hit=False,
        guardrail_flagged=False,
        verification_passed=True,
        prompt_tokens=0,
        completion_tokens=0,
        estimated_cost_usd=0.0,
        total_latency_ms=elapsed_ms,
        spans=[{"node": "synthesize_comments", "status": "completed", "count": len(comments)}],
    )
    return {
        "post_id": post.id,
        "comment_count": len(comments),
        "topics": topics,
        "takeaways": takeaways,
        "open_questions": questions,
        "smart_replies": smart_replies,
        "trace_id": trace.id,
    }
