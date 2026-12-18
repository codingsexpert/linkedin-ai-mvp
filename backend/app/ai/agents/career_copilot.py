"""Multi-agent Career Copilot implemented as an explicit async state graph.

Graph flow:
    intake -> retriever -> gap_analyzer -> roadmap_builder -> outreach_drafter
           -> claim_verifier --(unsupported claim & retries left)--> outreach_drafter
                             --(verified or max retries reached)--> final
"""

from __future__ import annotations

import time
from collections import defaultdict, deque
from collections.abc import AsyncGenerator
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.guardrails import (
    ClaimVerificationResult,
    inspect_input,
    verify_claims_against_context,
)
from app.ai.index_manager import get_index_manager
from app.ai.matching import JobMatchResult, compute_job_match
from app.ai.prompts import get_prompt
from app.ai.retrieval import SearchFilter
from app.ai.router import ModelRouter
from app.ai.telemetry import record_ai_trace
from app.config import get_settings
from app.db.models import Connection, Job, User


@dataclass
class CopilotState:
    user_id: str
    job_id: str
    goal: str
    max_retries: int = 2
    simulate_ungrounded_first_draft: bool = False

    user: User | None = None
    job: Job | None = None
    recruiter_name: str = ""
    warm_intro_names: list[str] = field(default_factory=list)
    match: JobMatchResult | None = None
    similar_job_titles: list[str] = field(default_factory=list)
    roadmap: list[dict[str, Any]] = field(default_factory=list)
    outreach_draft: str = ""
    verification: ClaimVerificationResult | None = None

    attempt: int = 0
    retries_used: int = 0
    blocked: bool = False
    refusal_reason: str | None = None
    guardrail_flags: list[str] = field(default_factory=list)
    model_tier: str = "demo"
    model_name: str = "deterministic-demo-v1"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    estimated_cost_usd: float = 0.0
    total_latency_ms: float = 0.0
    trace_id: str = ""
    trace_events: list[dict[str, Any]] = field(default_factory=list)


def _make_event(
    *,
    node: str,
    status: str,
    latency_ms: float,
    summary: str,
    attempt: int = 1,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "node": node,
        "status": status,
        "latency_ms": round(latency_ms, 2),
        "summary": summary,
        "attempt": attempt,
        "details": details or {},
    }


async def _find_warm_intro_names(
    db: AsyncSession,
    source_id: str,
    target_id: str | None,
) -> list[str]:
    if not target_id or target_id == source_id:
        return []
    edges = list(
        (await db.scalars(select(Connection).where(Connection.status == "accepted"))).all()
    )
    adj: dict[str, set[str]] = defaultdict(set)
    for edge in edges:
        adj[edge.user_a_id].add(edge.user_b_id)
        adj[edge.user_b_id].add(edge.user_a_id)

    queue: deque[list[str]] = deque([[source_id]])
    visited: set[str] = {source_id}
    found: list[str] | None = None
    while queue:
        path = queue.popleft()
        last = path[-1]
        for neighbor in sorted(adj.get(last, set())):
            if neighbor in visited:
                continue
            next_path = [*path, neighbor]
            if neighbor == target_id:
                found = next_path
                break
            visited.add(neighbor)
            queue.append(next_path)
        if found is not None:
            break

    if not found:
        return []
    users = list((await db.scalars(select(User).where(User.id.in_(found)))).all())
    by_id = {u.id: u.name for u in users}
    return [by_id[uid] for uid in found if uid in by_id]


def _build_two_week_roadmap(user: User, job: Job, match: JobMatchResult) -> list[dict[str, Any]]:
    gaps = list(match.missing_required_skills)
    if not gaps:
        # Focus on preferred skills if all required skills already match
        user_lower = {s.lower() for s in user.skills}
        gaps = [s for s in job.preferred_skills if s.lower() not in user_lower][:3]
    if not gaps:
        gaps = ["Evaluation Harness", "System Design Tradeoffs"]

    primary = gaps[0]
    secondary = gaps[1] if len(gaps) > 1 else "Production Guardrails"
    return [
        {
            "week": 1,
            "focus": f"Core Skill Gap — {primary}",
            "tasks": [
                f"Study core fundamentals & failure modes of {primary}.",
                f"Implement a minimal working {primary} module inside an existing repo.",
                f"Add unit tests validating edge cases and document tradeoffs for {job.company}.",
            ],
            "deliverable": f"Working {primary} PR with README notes and passing pytest suite.",
        },
        {
            "week": 2,
            "focus": f"Applied Integration — {secondary} & Interview Prep",
            "tasks": [
                f"Integrate {secondary} with your strongest stack ({', '.join(user.skills[:3])}).",
                "Run a reproducible mini-eval benchmark and add a metrics table to your README.",
                f"Practice 5 system-design & behavioral Qs tailored to '{job.title}'.",
            ],
            "deliverable": "Deployed/runnable demo link + concise outreach note citing metrics.",
        },
    ]


def _build_verified_profile_context(user: User) -> str:
    proj_text = " ".join(f"{p.get('name', '')}: {p.get('summary', '')}" for p in user.projects)
    exp_text = " ".join(
        f"{e.get('title', '')} at {e.get('company', '')}: {' '.join(e.get('highlights', []))}"
        for e in user.experience
    )
    return (
        f"{user.name}. {user.headline}. {user.bio}. "
        f"Skills: {', '.join(user.skills)}. {proj_text} {exp_text}"
    )


def _draft_outreach_demo(
    state: CopilotState,
    *,
    verifier_feedback: list[str],
) -> str:
    assert state.user is not None and state.job is not None and state.match is not None
    greeting_name = state.recruiter_name.split()[0] if state.recruiter_name else "Team"
    top_skills = ", ".join(state.match.matched_required_skills[:4] or state.user.skills[:3])
    top_project = state.user.projects[0]["name"] if state.user.projects else "my recent project"
    warm_note = ""
    if len(state.warm_intro_names) >= 3:
        connector = state.warm_intro_names[1]
        warm_note = f" I noticed we're connected through {connector}."
    elif len(state.warm_intro_names) == 2:
        warm_note = " Glad to already be connected here!"

    if state.simulate_ungrounded_first_draft and state.attempt == 1 and not verifier_feedback:
        # Deliberately injects an ungrounded claim so demos/tests can verify the retry loop.
        return (
            f"Hi {greeting_name}, I'm {state.user.name} applying for {state.job.title} at "
            f"{state.job.company}.{warm_note} I have 5 years of experience with Kubernetes and "
            f"Terraform, plus experience with {top_skills}. Would love to share {top_project}!"
        )

    correction_note = ""
    if verifier_feedback:
        correction_note = " Keeping strictly to my verified hands-on work:"

    return (
        f"Hi {greeting_name}, I'm {state.user.name} — excited about the {state.job.title} role "
        f"at {state.job.company}.{warm_note}{correction_note} I have built with {top_skills} "
        f"(highlighted in {top_project}) and am sharing a clean repo with tests and evaluations. "
        f"Would love to chat if it aligns with what the team needs!"
    )


async def stream_career_copilot(
    db: AsyncSession,
    *,
    user_id: str,
    job_id: str,
    goal: str = "Land an interview and draft a grounded referral message",
    max_retries: int | None = None,
    simulate_ungrounded_first_draft: bool = False,
    router: ModelRouter | None = None,
) -> AsyncGenerator[tuple[str, dict[str, Any]], None]:
    """Execute the multi-agent Career Copilot graph, yielding ``(event_type, payload)`` pairs."""
    settings = get_settings()
    active_router = router or ModelRouter(settings=settings)
    state = CopilotState(
        user_id=user_id,
        job_id=job_id,
        goal=goal,
        max_retries=settings.max_agent_retries if max_retries is None else max_retries,
        simulate_ungrounded_first_draft=simulate_ungrounded_first_draft,
    )
    t_all = time.perf_counter()

    # ── Node 1: Intake & Guardrails ──────────────────────────────────────────
    t0 = time.perf_counter()
    guard = inspect_input(goal, block_on_injection=True)
    state.guardrail_flags = list(guard.flags)
    if not guard.allowed:
        state.blocked = True
        state.refusal_reason = (
            "Goal blocked by guardrails due to potential prompt-injection content."
        )
        ev = _make_event(
            node="intake",
            status="blocked",
            latency_ms=(time.perf_counter() - t0) * 1000.0,
            summary="Blocked unsafe goal input before running downstream agents.",
            details={"flags": guard.flags},
        )
        state.trace_events.append(ev)
        yield ("trace", ev)
        state.total_latency_ms = round((time.perf_counter() - t_all) * 1000.0, 2)
        trace = await record_ai_trace(
            db,
            endpoint="/api/ai/copilot",
            model_tier="fast",
            model_name="guardrails-rule-engine-v1",
            cache_hit=False,
            guardrail_flagged=True,
            verification_passed=False,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
            total_latency_ms=state.total_latency_ms,
            spans=state.trace_events,
        )
        state.trace_id = trace.id
        yield ("result", _serialize_copilot_state(state))
        return

    state.goal = guard.sanitized_text
    state.user = await db.get(User, user_id)
    state.job = await db.get(Job, job_id)
    if state.user is None or state.job is None:
        missing = "user" if state.user is None else "job"
        raise LookupError(f"{missing.title()} not found")

    if state.job.poster_id:
        poster = await db.get(User, state.job.poster_id)
        state.recruiter_name = poster.name if poster else ""

    ev = _make_event(
        node="intake",
        status="completed",
        latency_ms=(time.perf_counter() - t0) * 1000.0,
        summary=f"Loaded {state.user.name} targeting '{state.job.title}' at {state.job.company}.",
        details={"guardrail_flags": guard.flags},
    )
    state.trace_events.append(ev)
    yield ("trace", ev)

    # ── Node 2: Retriever (Match + Similar Jobs + Warm Intro Path) ───────────
    t0 = time.perf_counter()
    state.match = compute_job_match(state.user, state.job)
    similar = await get_index_manager().search_async(
        db,
        f"{state.job.title} {' '.join(state.job.required_skills)}",
        mode="hybrid",
        filters=SearchFilter(entity_types={"job"}),
        top_k=4,
    )
    state.similar_job_titles = [
        item.document.title for item in similar if item.document.doc_id != state.job.id
    ][:3]
    state.warm_intro_names = await _find_warm_intro_names(db, state.user.id, state.job.poster_id)
    ev = _make_event(
        node="retriever",
        status="completed",
        latency_ms=(time.perf_counter() - t0) * 1000.0,
        summary=(
            f"Fetched match ({state.match.match_percentage}%), "
            f"{len(state.similar_job_titles)} similar roles, "
            f"intro hops={max(0, len(state.warm_intro_names) - 1)}."
        ),
        details={
            "warm_intro_path": state.warm_intro_names,
            "similar_jobs": state.similar_job_titles,
        },
    )
    state.trace_events.append(ev)
    yield ("trace", ev)

    # ── Node 3: Gap Analyzer ─────────────────────────────────────────────────
    t0 = time.perf_counter()
    ev = _make_event(
        node="gap_analyzer",
        status="completed",
        latency_ms=(time.perf_counter() - t0) * 1000.0,
        summary=(
            f"Matched {len(state.match.matched_required_skills)} required skills; "
            f"identified {len(state.match.missing_required_skills)} gaps."
        ),
        details={
            "matched_required": state.match.matched_required_skills,
            "missing_required": state.match.missing_required_skills,
            "experience_fit": state.match.experience_fit,
            "trust_warning": state.match.trust_warning,
        },
    )
    state.trace_events.append(ev)
    yield ("trace", ev)

    # ── Node 4: Roadmap Builder ──────────────────────────────────────────────
    t0 = time.perf_counter()
    state.roadmap = _build_two_week_roadmap(state.user, state.job, state.match)
    ev = _make_event(
        node="roadmap_builder",
        status="completed",
        latency_ms=(time.perf_counter() - t0) * 1000.0,
        summary=f"Generated {len(state.roadmap)}-week actionable roadmap.",
        details={"weeks": [w["focus"] for w in state.roadmap]},
    )
    state.trace_events.append(ev)
    yield ("trace", ev)

    # ── Nodes 5 & 6: Outreach Drafter <-> Claim Verifier (bounded retry loop) ─
    profile_context = _build_verified_profile_context(state.user)
    verifier_feedback: list[str] = []

    while True:
        state.attempt += 1
        d_start = time.perf_counter()
        feedback_clause = (
            f" Remove these ungrounded claims: {', '.join(verifier_feedback)}."
            if verifier_feedback
            else ""
        )
        outreach_prompt = get_prompt("career_copilot_outreach")
        model_res = await active_router.generate(
            task_complexity="complex",
            system_prompt=outreach_prompt.system_prompt + feedback_clause,
            user_prompt=(
                f"Candidate context: {profile_context}\n"
                f"Target role: {state.job.title} at {state.job.company}\n"
                f"Recruiter: {state.recruiter_name or 'Hiring Team'}\n"
                f"Goal: {state.goal}"
            ),
            demo_fn=lambda fb=list(verifier_feedback): _draft_outreach_demo(
                state, verifier_feedback=fb
            ),
        )
        state.outreach_draft = model_res.text
        state.model_tier = model_res.tier_used
        state.model_name = model_res.model_name
        state.prompt_tokens += model_res.prompt_tokens
        state.completion_tokens += model_res.completion_tokens
        state.estimated_cost_usd += model_res.estimated_cost_usd

        draft_ev = _make_event(
            node="outreach_drafter",
            status="completed",
            latency_ms=(time.perf_counter() - d_start) * 1000.0,
            attempt=state.attempt,
            summary=f"Drafted referral message (attempt {state.attempt}).",
            details={
                "draft_preview": state.outreach_draft[:140],
                "prompt_ref": outreach_prompt.ref,
            },
        )
        state.trace_events.append(draft_ev)
        yield ("trace", draft_ev)

        v_start = time.perf_counter()
        verification = verify_claims_against_context(
            state.outreach_draft,
            profile_context,
            check_tech_claims=True,
        )
        state.verification = verification

        if verification.passed or state.retries_used >= state.max_retries:
            ver_ev = _make_event(
                node="claim_verifier",
                status="passed" if verification.passed else "flagged",
                latency_ms=(time.perf_counter() - v_start) * 1000.0,
                attempt=state.attempt,
                summary=(
                    "Outreach draft passed grounding verification."
                    if verification.passed
                    else "Max retries reached with unresolved claim warnings."
                ),
                details={
                    "faithfulness_score": verification.faithfulness_score,
                    "unsupported_claims": verification.unsupported_claims,
                },
            )
            state.trace_events.append(ver_ev)
            yield ("trace", ver_ev)
            break

        # Trigger bounded self-correction loop
        state.retries_used += 1
        verifier_feedback = list(verification.unsupported_claims)
        retry_ev = _make_event(
            node="claim_verifier",
            status="retrying",
            latency_ms=(time.perf_counter() - v_start) * 1000.0,
            attempt=state.attempt,
            summary=(
                f"Detected ungrounded claims ({', '.join(verifier_feedback)}); "
                f"retrying outreach_drafter ({state.retries_used}/{state.max_retries})."
            ),
            details={"unsupported_claims": verifier_feedback},
        )
        state.trace_events.append(retry_ev)
        yield ("trace", retry_ev)

    state.total_latency_ms = round((time.perf_counter() - t_all) * 1000.0, 2)
    ver_passed = bool(state.verification and state.verification.passed)
    trace = await record_ai_trace(
        db,
        endpoint="/api/ai/copilot",
        model_tier=state.model_tier,
        model_name=state.model_name,
        cache_hit=False,
        guardrail_flagged=bool(state.guardrail_flags) or not ver_passed or state.retries_used > 0,
        verification_passed=ver_passed,
        prompt_tokens=state.prompt_tokens,
        completion_tokens=state.completion_tokens,
        estimated_cost_usd=state.estimated_cost_usd,
        total_latency_ms=state.total_latency_ms,
        spans=state.trace_events,
    )
    state.trace_id = trace.id
    yield ("result", _serialize_copilot_state(state))


def _serialize_copilot_state(state: CopilotState) -> dict[str, Any]:
    return {
        "trace_id": state.trace_id,
        "user_id": state.user_id,
        "job_id": state.job_id,
        "goal": state.goal,
        "blocked": state.blocked,
        "refusal_reason": state.refusal_reason,
        "match_percentage": state.match.match_percentage if state.match else 0,
        "matched_required_skills": state.match.matched_required_skills if state.match else [],
        "missing_required_skills": state.match.missing_required_skills if state.match else [],
        "trust_warning": state.match.trust_warning if state.match else None,
        "warm_intro_path": state.warm_intro_names,
        "similar_jobs": state.similar_job_titles,
        "roadmap": state.roadmap,
        "outreach_draft": state.outreach_draft,
        "verification_passed": (
            state.verification.passed if state.verification else not state.blocked
        ),
        "faithfulness_score": state.verification.faithfulness_score if state.verification else 0.0,
        "unsupported_claims": state.verification.unsupported_claims if state.verification else [],
        "retries_used": state.retries_used,
        "guardrail_flags": state.guardrail_flags,
        "model_tier": state.model_tier,
        "model_name": state.model_name,
        "total_latency_ms": state.total_latency_ms,
        "trace_events": state.trace_events,
    }


async def run_career_copilot(
    db: AsyncSession,
    *,
    user_id: str,
    job_id: str,
    goal: str,
    max_retries: int | None = None,
    simulate_ungrounded_first_draft: bool = False,
) -> dict[str, Any]:
    """Run the full Career Copilot graph and return the final structured result."""
    final_payload: dict[str, Any] = {}
    async for event_type, payload in stream_career_copilot(
        db,
        user_id=user_id,
        job_id=job_id,
        goal=goal,
        max_retries=max_retries,
        simulate_ungrounded_first_draft=simulate_ungrounded_first_draft,
    ):
        if event_type == "result":
            final_payload = payload
    return final_payload
