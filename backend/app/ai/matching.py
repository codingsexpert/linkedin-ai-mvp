"""Explainable candidate ↔ job matching using skills, semantics, and experience fit."""

from __future__ import annotations

from dataclasses import dataclass

from app.ai.embeddings import EmbeddingProvider, cosine_similarity, get_embedder
from app.db.models import Job, User

_LEVEL_RANK = {"fresher": 0, "mid": 1, "senior": 2}


@dataclass
class JobMatchResult:
    """Structured match evaluation between a user profile and a job posting."""

    user_id: str
    job_id: str
    job_title: str
    company: str
    match_percentage: int
    skill_coverage: float
    semantic_similarity: float
    experience_fit: float
    matched_required_skills: list[str]
    missing_required_skills: list[str]
    matched_preferred_skills: list[str]
    trust_score: float
    trust_warning: str | None
    explanation: str


def _normalize_skill(skill: str) -> str:
    return skill.strip().lower().replace(".", "")


def _user_profile_text(user: User) -> str:
    exp_text = " ".join(
        f"{e.get('title', '')} {' '.join(e.get('highlights', []))}" for e in user.experience
    )
    proj_text = " ".join(f"{p.get('name', '')} {p.get('summary', '')}" for p in user.projects)
    return f"{user.headline} {user.bio} {' '.join(user.skills)} {exp_text} {proj_text}"


def _job_text(job: Job) -> str:
    skills = " ".join([*job.required_skills, *job.preferred_skills])
    return f"{job.title} {job.company} {job.description} {skills}"


def compute_job_match(
    user: User,
    job: Job,
    embedder: EmbeddingProvider | None = None,
) -> JobMatchResult:
    """Compute an explainable 0–100 match score between a candidate and a job."""
    active_embedder = embedder or get_embedder()
    user_skills_norm = {_normalize_skill(s) for s in user.skills}

    matched_required = [s for s in job.required_skills if _normalize_skill(s) in user_skills_norm]
    missing_required = [
        s for s in job.required_skills if _normalize_skill(s) not in user_skills_norm
    ]
    matched_preferred = [s for s in job.preferred_skills if _normalize_skill(s) in user_skills_norm]

    req_ratio = len(matched_required) / len(job.required_skills) if job.required_skills else 0.5
    pref_ratio = len(matched_preferred) / len(job.preferred_skills) if job.preferred_skills else 0.5
    skill_coverage = round(0.8 * req_ratio + 0.2 * pref_ratio, 4)

    user_vec = active_embedder.embed_query(_user_profile_text(user))
    job_vec = active_embedder.embed_query(_job_text(job))
    semantic_sim = round(max(0.0, cosine_similarity(user_vec, job_vec)), 4)

    user_rank = _LEVEL_RANK.get(user.experience_level.lower(), 0)
    job_rank = _LEVEL_RANK.get(job.experience_level.lower(), 0)
    diff = abs(user_rank - job_rank)
    if user_rank >= job_rank:
        experience_fit = 1.0 if diff == 0 else 0.85
    else:
        experience_fit = 0.6 if diff == 1 else 0.25

    raw_score = 0.55 * skill_coverage + 0.30 * semantic_sim + 0.15 * experience_fit
    trust_warning: str | None = None
    if job.trust_score < 0.5:
        raw_score *= 0.65
        trust_warning = (
            "Low trust job listing detected (vague requirements or suspicious payout wording). "
            "Verify employer before sharing personal details."
        )

    match_pct = max(0, min(100, round(raw_score * 100)))

    parts: list[str] = []
    if matched_required:
        parts.append(f"Matched required skills: {', '.join(matched_required)}")
    if matched_preferred:
        parts.append(f"Bonus skills: {', '.join(matched_preferred)}")
    if missing_required:
        parts.append(f"Skill gaps: {', '.join(missing_required)}")
    parts.append(f"Semantic similarity: {semantic_sim:.2f}, experience fit: {experience_fit:.2f}")
    if trust_warning:
        parts.append("Flagged for low trust score")

    return JobMatchResult(
        user_id=user.id,
        job_id=job.id,
        job_title=job.title,
        company=job.company,
        match_percentage=match_pct,
        skill_coverage=skill_coverage,
        semantic_similarity=semantic_sim,
        experience_fit=experience_fit,
        matched_required_skills=matched_required,
        missing_required_skills=missing_required,
        matched_preferred_skills=matched_preferred,
        trust_score=job.trust_score,
        trust_warning=trust_warning,
        explanation=". ".join(parts) + ".",
    )
