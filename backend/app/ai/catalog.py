"""Deterministic catalog for non-user/post/job LinkedIn search verticals.

Provides structured searchable documents for:
- ``company``, ``group``, ``course``, ``product``, ``school``, ``event``, ``service``
so vertical search and intent-aware filtering return genuinely relevant items across
all LinkedIn search tabs instead of unrelated profiles.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.ai.retrieval import SearchDocument

_BASE_TIME = datetime(2026, 12, 18, 12, 0, 0, tzinfo=UTC)


def _ts(hours_ago: int) -> datetime:
    return _BASE_TIME - timedelta(hours=hours_ago)


CATALOG_DOCUMENTS: tuple[SearchDocument, ...] = (
    # ── Companies ────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="co_vectorflow",
        entity_type="company",
        title="VectorFlow",
        subtitle="Artificial Intelligence & Applied ML • Bengaluru, India",
        text=(
            "Applied AI company building hybrid retrieval pipelines, citation-backed RAG "
            "assistants, and automated LLM evaluation harnesses. Actively hiring AI engineering "
            "interns and junior applied scientists."
        ),
        skills=["Artificial Intelligence", "RAG", "FastAPI", "Python", "Evaluations", "LLM"],
        metadata={"location": "Bengaluru, India", "followers": 18400, "category": "Company"},
        created_at=_ts(24),
    ),
    SearchDocument(
        doc_id="co_neuralgrid",
        entity_type="company",
        title="NeuralGrid",
        subtitle="Search & Retrieval Infrastructure • Bengaluru, India",
        text=(
            "Enterprise artificial intelligence search infrastructure specializing in dense "
            "embeddings, BM25 sparse indexing, pgvector, and low-latency cross-encoder reranking "
            "across 40M+ technical documents."
        ),
        skills=["Artificial Intelligence", "RAG", "Reranking", "BM25", "pgvector", "PostgreSQL"],
        metadata={"location": "Bengaluru, India", "followers": 31200, "category": "Company"},
        created_at=_ts(30),
    ),
    SearchDocument(
        doc_id="co_synthops",
        entity_type="company",
        title="SynthOps",
        subtitle="AI Agents & Guardrails • Delhi NCR, India",
        text=(
            "Enterprise multi-agent orchestration platform featuring LangGraph workflows, "
            "prompt-injection defense, PII scrubbing guardrails, and bounded self-correction loops."
        ),
        skills=["Artificial Intelligence", "Agents", "LangGraph", "Guardrails", "Pydantic"],
        metadata={"location": "Delhi NCR, India", "followers": 9800, "category": "Company"},
        created_at=_ts(48),
    ),
    SearchDocument(
        doc_id="co_cloudscale",
        entity_type="company",
        title="CloudScale AI",
        subtitle="MLOps & LLM Cost Optimization • Remote",
        text=(
            "Platform engineering company focused on semantic caching, tiered model routing, "
            "circuit breakers, and OpenTelemetry observability for production AI workloads."
        ),
        skills=["Artificial Intelligence", "MLOps", "Semantic Caching", "Model Routing", "Redis"],
        metadata={"location": "Remote", "followers": 14600, "category": "Company"},
        created_at=_ts(52),
    ),
    SearchDocument(
        doc_id="co_finpilot",
        entity_type="company",
        title="FinPilot",
        subtitle="Fintech & Distributed Backend Systems • Hyderabad, India",
        text=(
            "Low-latency fintech backend systems powered by Python, FastAPI, PostgreSQL, Redis, "
            "and structured OpenTelemetry tracing."
        ),
        skills=["Backend", "FastAPI", "PostgreSQL", "Redis", "System Design"],
        metadata={"location": "Hyderabad, India", "followers": 22100, "category": "Company"},
        created_at=_ts(60),
    ),
    # ── Groups ───────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="gr_ai_builders",
        entity_type="group",
        title="India Applied AI & RAG Builders",
        subtitle="Community Group • 12,480 members",
        text=(
            "Practitioner group for engineers building artificial intelligence systems, hybrid "
            "BM25 + vector search, grounded RAG, eval harnesses, and agent guardrails."
        ),
        skills=["Artificial Intelligence", "RAG", "Hybrid Search", "Evals", "Agents"],
        metadata={"members": 12480, "category": "Group"},
        created_at=_ts(18),
    ),
    SearchDocument(
        doc_id="gr_fastapi_py",
        entity_type="group",
        title="FastAPI & Async Python Engineering",
        subtitle="Community Group • 28,900 members",
        text=(
            "Discussions on async FastAPI services, Pydantic v2 contracts, SQLAlchemy migrations, "
            "rate limiting, and scalable backend architecture."
        ),
        skills=["Python", "FastAPI", "Pydantic", "Backend", "System Design"],
        metadata={"members": 28900, "category": "Group"},
        created_at=_ts(40),
    ),
    # ── Courses ──────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="cr_rag_evals",
        entity_type="course",
        title="Production RAG, Hybrid Search & Evals",
        subtitle="Course • 6 weeks • Intermediate",
        text=(
            "Hands-on artificial intelligence engineering course covering BM25, dense embeddings, "
            "Reciprocal Rank Fusion (k=60), reranking, Recall@5, MRR, NDCG, and citation grounding."
        ),
        skills=["Artificial Intelligence", "RAG", "BM25", "Embeddings", "Evaluations"],
        metadata={"duration": "6 weeks", "level": "Intermediate", "category": "Course"},
        created_at=_ts(20),
    ),
    SearchDocument(
        doc_id="cr_agents_guardrails",
        entity_type="course",
        title="Stateful AI Agents & Guardrails in Python",
        subtitle="Course • 4 weeks • Applied",
        text=(
            "Design reliable multi-agent state graphs with bounded retries, claim verification, "
            "prompt-injection defense, and PII scrubbing middleware."
        ),
        skills=["Artificial Intelligence", "Agents", "LangGraph", "Guardrails", "Python"],
        metadata={"duration": "4 weeks", "level": "Applied", "category": "Course"},
        created_at=_ts(36),
    ),
    # ── Products ─────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="pr_linkai",
        entity_type="product",
        title="LinkAI Platform",
        subtitle="AI-Powered Professional Network MVP",
        text=(
            "Open-source artificial intelligence LinkedIn clone with hybrid BM25 + vector search, "
            "grounded RAG, Career Copilot with live SSE traces, AI Twin, and offline evals."
        ),
        skills=["Artificial Intelligence", "RAG", "FastAPI", "Next.js", "Agents"],
        metadata={"category": "Product", "license": "MIT"},
        created_at=_ts(6),
    ),
    SearchDocument(
        doc_id="pr_evalkit",
        entity_type="product",
        title="EvalKit-Lite",
        subtitle="Open-Source Retrieval Benchmark Runner",
        text=(
            "Lightweight Python evaluation toolkit reporting Recall@K, MRR, and NDCG for BM25, "
            "dense vector, and hybrid search pipelines in CI."
        ),
        skills=["Evaluations", "BM25", "Python", "CI", "RAG"],
        metadata={"category": "Product", "license": "Apache-2.0"},
        created_at=_ts(70),
    ),
    SearchDocument(
        doc_id="pr_guardrailz",
        entity_type="product",
        title="GuardRailz Middleware",
        subtitle="Fast PII & Prompt-Injection Defense",
        text=(
            "Drop-in FastAPI middleware scrubbing emails, phone numbers, and API keys while "
            "blocking direct and indirect prompt injection before LLM calls."
        ),
        skills=["Guardrails", "PII", "Prompt Injection", "FastAPI", "Security"],
        metadata={"category": "Product", "license": "MIT"},
        created_at=_ts(84),
    ),
    # ── Schools ──────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="sc_nit_jaipur",
        entity_type="school",
        title="NIT Jaipur",
        subtitle="Malaviya National Institute of Technology • Jaipur, India",
        text=(
            "Premier engineering institute offering B.Tech in Computer Science and artificial "
            "intelligence research projects. Strong alumni presence in software and AI roles."
        ),
        skills=["Computer Science", "Artificial Intelligence", "Python", "Algorithms"],
        metadata={"location": "Jaipur, India", "category": "School"},
        created_at=_ts(120),
    ),
    SearchDocument(
        doc_id="sc_iisc",
        entity_type="school",
        title="IISc Bengaluru",
        subtitle="Indian Institute of Science • Bengaluru, India",
        text=(
            "Leading research university for M.Tech in Artificial Intelligence, machine learning, "
            "information retrieval, and deep learning systems."
        ),
        skills=["Artificial Intelligence", "Machine Learning", "PyTorch", "Information Retrieval"],
        metadata={"location": "Bengaluru, India", "category": "School"},
        created_at=_ts(140),
    ),
    SearchDocument(
        doc_id="sc_iiit_hyd",
        entity_type="school",
        title="IIIT Hyderabad",
        subtitle="International Institute of Information Technology • Hyderabad, India",
        text=(
            "Top institute known for NLP, distributed systems, computer vision, and applied "
            "artificial intelligence engineering."
        ),
        skills=["NLP", "Artificial Intelligence", "Distributed Systems", "Backend"],
        metadata={"location": "Hyderabad, India", "category": "School"},
        created_at=_ts(160),
    ),
    # ── Events ───────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="ev_blr_ai_meetup",
        entity_type="event",
        title="Bengaluru AI Systems & RAG Meetup",
        subtitle="In-person Event • Jan 12, 2027 • Bengaluru",
        text=(
            "Evening meetup covering production hybrid search, cross-encoder reranking, LLM "
            "guardrails, and real-world artificial intelligence evaluation stories."
        ),
        skills=["Artificial Intelligence", "RAG", "Guardrails", "Evals", "Meetup"],
        metadata={"location": "Bengaluru, India", "date": "Jan 12, 2027", "category": "Event"},
        created_at=_ts(10),
    ),
    SearchDocument(
        doc_id="ev_agent_hack",
        entity_type="event",
        title="Agentic AI & FastAPI Buildathon",
        subtitle="Online Hackathon • Jan 24, 2027",
        text=(
            "48-hour hackathon building multi-agent copilots with streaming SSE traces, "
            "claim verification, and zero-key demo modes."
        ),
        skills=["Artificial Intelligence", "Agents", "FastAPI", "Hackathon"],
        metadata={"location": "Remote", "date": "Jan 24, 2027", "category": "Event"},
        created_at=_ts(14),
    ),
    # ── Services ─────────────────────────────────────────────────────────────
    SearchDocument(
        doc_id="sv_rag_audit",
        entity_type="service",
        title="RAG Quality & Retrieval Audit",
        subtitle="AI Engineering Consulting Service",
        text=(
            "End-to-end audit of artificial intelligence search stacks: Recall@5 / MRR baselines, "
            "chunking diagnostics, BM25 + vector fusion tuning, and latency optimization."
        ),
        skills=["Artificial Intelligence", "RAG", "Hybrid Search", "Evaluations", "Consulting"],
        metadata={"category": "Service"},
        created_at=_ts(32),
    ),
    SearchDocument(
        doc_id="sv_guardrail_setup",
        entity_type="service",
        title="LLM Guardrails & Cost Optimization",
        subtitle="Production AI Readiness Service",
        text=(
            "Design and deploy prompt-injection defenses, PII redaction pipelines, semantic "
            "caching, and tiered model routing with OpenTelemetry observability."
        ),
        skills=["Artificial Intelligence", "Guardrails", "Semantic Caching", "MLOps"],
        metadata={"category": "Service"},
        created_at=_ts(46),
    ),
)
