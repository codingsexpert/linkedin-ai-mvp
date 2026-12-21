"""Deterministic realistic seed data for LinkAI (idempotent on startup)."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Comment, Connection, Job, Post, User

_BASE_TIME = datetime(2026, 12, 18, 12, 0, 0, tzinfo=UTC)


def _ts(hours_ago: int) -> datetime:
    return _BASE_TIME - timedelta(hours=hours_ago)


def canonical_pair(user_id_1: str, user_id_2: str) -> tuple[str, str]:
    """Return canonically ordered pair so (A, B) and (B, A) map to one row."""
    return (user_id_1, user_id_2) if user_id_1 < user_id_2 else (user_id_2, user_id_1)


SEED_USERS: list[dict] = [
    {
        "id": "u_aarav",
        "name": "Aarav Sharma",
        "handle": "aarav-sharma-ai",
        "headline": "3rd-Year CS Student & Aspiring AI Engineer | FastAPI, RAG & Multi-Agent Systems",
        "bio": (
            "Building practical LLM systems with hybrid retrieval, guardrails, and automated "
            "offline evaluations. Looking for AI Engineering internships and fresher roles."
        ),
        "role_type": "engineer",
        "company": "Independent Builder",
        "location": "Bengaluru, India",
        "experience_level": "fresher",
        "years_experience": 0.5,
        "open_to_work": True,
        "skills": ["Python", "FastAPI", "RAG", "BM25", "Embeddings", "Pydantic", "Next.js", "SQL"],
        "experience": [
            {
                "title": "AI Engineering Intern (Summer)",
                "company": "PulseStack Labs",
                "duration": "May 2026 – Jul 2026",
                "highlights": [
                    "Built a hybrid BM25 + vector search endpoint improving Recall@5 from 0.64 to 0.87.",
                    "Added structured JSON extraction with Pydantic validation and retry handling.",
                ],
            }
        ],
        "education": [
            {
                "degree": "B.Tech in Computer Science (3rd Year)",
                "institution": "NIT Jaipur",
                "year": "2024 – 2028",
            }
        ],
        "projects": [
            {
                "name": "LinkAI",
                "summary": (
                    "AI-powered LinkedIn Clone with hybrid retrieval, grounded RAG citations, "
                    "multi-agent career copilot, and offline evals."
                ),
                "tech": ["FastAPI", "Pydantic", "Next.js", "SQLite", "BM25"],
            },
            {
                "name": "DocCite",
                "summary": "Citation-checked PDF Q&A pipeline with PII scrubbing guardrails.",
                "tech": ["Python", "Embeddings", "FastAPI"],
            },
        ],
        "github_url": "https://github.com/codingsexpert",
        "verified_builder": True,
        "created_at": _ts(720),
    },
    {
        "id": "u_priya",
        "name": "Priya Nair",
        "handle": "priya-nair-ml",
        "headline": "Staff AI Engineer @ NeuralGrid | Production RAG, Rerankers & LLM Evals",
        "bio": (
            "Leading retrieval quality and evaluation infrastructure at NeuralGrid. "
            "Obsessed with MRR, latency budgets, semantic caching, and boring reliable pipelines."
        ),
        "role_type": "engineer",
        "company": "NeuralGrid",
        "location": "Bengaluru, India",
        "experience_level": "senior",
        "years_experience": 7.5,
        "open_to_work": False,
        "skills": [
            "Python",
            "RAG",
            "Reranking",
            "Evaluations",
            "PostgreSQL",
            "pgvector",
            "PyTorch",
            "FastAPI",
        ],
        "experience": [
            {
                "title": "Staff AI Engineer",
                "company": "NeuralGrid",
                "duration": "2023 – Present",
                "highlights": [
                    "Scaled hybrid search across 40M+ technical documents under 90ms p95.",
                    "Established CI-gated evaluation suites for RAG faithfulness and schema validity.",
                ],
            }
        ],
        "education": [
            {
                "degree": "M.Tech in AI",
                "institution": "IISc Bengaluru",
                "year": "2017 – 2019",
            }
        ],
        "projects": [
            {
                "name": "EvalKit-Lite",
                "summary": "Open-source retrieval benchmark runner reporting Recall@K, MRR, and NDCG.",
                "tech": ["Python", "NumPy", "pytest"],
            }
        ],
        "github_url": "https://github.com/example/priya-nair",
        "verified_builder": True,
        "created_at": _ts(900),
    },
    {
        "id": "u_rohan",
        "name": "Rohan Verma",
        "handle": "rohan-verma-be",
        "headline": "Senior Backend Engineer @ FinPilot | Distributed Systems, FastAPI & Postgres",
        "bio": (
            "Designing low-latency APIs, observability pipelines, and async Python services. "
            "Mentor students building production-ready backend and AI systems."
        ),
        "role_type": "engineer",
        "company": "FinPilot",
        "location": "Hyderabad, India",
        "experience_level": "senior",
        "years_experience": 6.0,
        "open_to_work": False,
        "skills": [
            "Python",
            "FastAPI",
            "PostgreSQL",
            "Redis",
            "System Design",
            "OpenTelemetry",
            "Go",
        ],
        "experience": [
            {
                "title": "Senior Backend Engineer",
                "company": "FinPilot",
                "duration": "2022 – Present",
                "highlights": [
                    "Cut API p99 latency by 48% using semantic/response caching and connection pooling.",
                    "Rolled out structured trace logging across 12 microservices.",
                ],
            }
        ],
        "education": [
            {
                "degree": "B.Tech in IT",
                "institution": "IIIT Hyderabad",
                "year": "2016 – 2020",
            }
        ],
        "projects": [],
        "github_url": "https://github.com/example/rohan-verma",
        "verified_builder": True,
        "created_at": _ts(840),
    },
    {
        "id": "u_meera",
        "name": "Meera Kulkarni",
        "handle": "meera-kulkarni-recruiter",
        "headline": "Technical Recruiter (AI & ML) @ VectorFlow | Hiring AI Interns & Applied Scientists",
        "bio": (
            "Hiring builders who ship measurable AI systems—not just prompt wrappers. "
            "Drop a GitHub link with evals and clean READMEs to stand out."
        ),
        "role_type": "recruiter",
        "company": "VectorFlow",
        "location": "Bengaluru, India",
        "experience_level": "mid",
        "years_experience": 4.5,
        "open_to_work": False,
        "skills": ["Technical Recruiting", "AI Hiring", "LLM Engineering", "Talent Sourcing"],
        "experience": [
            {
                "title": "Senior Technical Recruiter",
                "company": "VectorFlow",
                "duration": "2023 – Present",
                "highlights": ["Hired 18 applied AI engineers and 9 summer interns in 2026."],
            }
        ],
        "education": [],
        "projects": [],
        "github_url": "",
        "verified_builder": False,
        "created_at": _ts(810),
    },
    {
        "id": "u_kabir",
        "name": "Kabir Mehta",
        "handle": "kabir-mehta-agents",
        "headline": "AI Agents Engineer @ SynthOps | LangGraph, Tool Calling & Guardrails",
        "bio": (
            "Building deterministic-first agent graphs with bounded retries, claim verification, "
            "and structured SSE trace streams for enterprise workflows."
        ),
        "role_type": "engineer",
        "company": "SynthOps",
        "location": "Delhi NCR, India",
        "experience_level": "mid",
        "years_experience": 3.5,
        "open_to_work": False,
        "skills": [
            "Python",
            "Agents",
            "LangGraph",
            "Guardrails",
            "Prompt Injection",
            "Pydantic",
            "FastAPI",
            "TypeScript",
        ],
        "experience": [
            {
                "title": "AI Engineer",
                "company": "SynthOps",
                "duration": "2024 – Present",
                "highlights": [
                    "Shipped multi-agent incident responder with self-check verification loop.",
                    "Blocked 96% of red-team prompt injection probes in staging.",
                ],
            }
        ],
        "education": [],
        "projects": [
            {
                "name": "GuardRailz",
                "summary": "Fast regex + classifier middleware for PII and prompt-injection defense.",
                "tech": ["Python", "Pydantic", "pytest"],
            }
        ],
        "github_url": "https://github.com/example/kabir-mehta",
        "verified_builder": True,
        "created_at": _ts(680),
    },
    {
        "id": "u_ananya",
        "name": "Ananya Iyer",
        "handle": "ananya-iyer-fe",
        "headline": "Product Frontend Engineer @ CraftUI | Next.js, TypeScript & Streaming AI UX",
        "bio": (
            "Turning complex AI traces, citations, and ranking scores into calm, understandable "
            "product interfaces. Big fan of fast typography and honest loading states."
        ),
        "role_type": "engineer",
        "company": "CraftUI",
        "location": "Pune, India",
        "experience_level": "mid",
        "years_experience": 3.0,
        "open_to_work": True,
        "skills": ["Next.js", "TypeScript", "React", "Tailwind CSS", "SSE Streaming", "UX"],
        "experience": [
            {
                "title": "Frontend Engineer",
                "company": "CraftUI",
                "duration": "2023 – Present",
                "highlights": [
                    "Built streaming copilot drawer handling real-time agent trace events."
                ],
            }
        ],
        "education": [],
        "projects": [],
        "github_url": "https://github.com/example/ananya-iyer",
        "verified_builder": True,
        "created_at": _ts(640),
    },
    {
        "id": "u_dev",
        "name": "Devansh Patel",
        "handle": "devansh-patel-mlops",
        "headline": "MLOps & Model Routing Lead @ CloudScale AI | Cost Optimization & Semantic Cache",
        "bio": (
            "Cutting LLM bills by 60%+ via semantic caching, tiered model routing, "
            "and automated latency/cost observability."
        ),
        "role_type": "engineer",
        "company": "CloudScale AI",
        "location": "Remote",
        "experience_level": "senior",
        "years_experience": 5.5,
        "open_to_work": False,
        "skills": [
            "MLOps",
            "Python",
            "Model Routing",
            "Semantic Caching",
            "Redis",
            "Observability",
            "FastAPI",
        ],
        "experience": [],
        "education": [],
        "projects": [],
        "github_url": "https://github.com/example/devansh-patel",
        "verified_builder": True,
        "created_at": _ts(610),
    },
    {
        "id": "u_sana",
        "name": "Sana Siddiqui",
        "handle": "sana-siddiqui-ds",
        "headline": "Applied ML Engineer @ MedGraph | NLP, Fine-Tuning & Healthcare RAG",
        "bio": (
            "Focused on zero-hallucination clinical summarization, citation fidelity, "
            "and domain-specific evaluation datasets."
        ),
        "role_type": "engineer",
        "company": "MedGraph",
        "location": "Mumbai, India",
        "experience_level": "mid",
        "years_experience": 4.0,
        "open_to_work": False,
        "skills": ["NLP", "PyTorch", "RAG", "Evaluations", "Transformers", "Python", "SQL"],
        "experience": [],
        "education": [],
        "projects": [],
        "github_url": "https://github.com/example/sana-siddiqui",
        "verified_builder": True,
        "created_at": _ts(590),
    },
    {
        "id": "u_maya",
        "name": "Maya Lin",
        "handle": "maya-lin-eng",
        "headline": "VP of Engineering @ VectorFlow | Scaling Developer AI Tools",
        "bio": (
            "Hiring curious engineers who think in tradeoffs, write crisp design docs, "
            "and verify AI output quality with real benchmarks."
        ),
        "role_type": "recruiter",
        "company": "VectorFlow",
        "location": "San Francisco, USA",
        "experience_level": "senior",
        "years_experience": 11.0,
        "open_to_work": False,
        "skills": ["Engineering Leadership", "System Design", "AI Strategy", "RAG", "Hiring"],
        "experience": [],
        "education": [],
        "projects": [],
        "github_url": "",
        "verified_builder": False,
        "created_at": _ts(560),
    },
    {
        "id": "u_vikram",
        "name": "Vikram Joshi",
        "handle": "vikram-joshi-fresher",
        "headline": "Final-Year B.Tech Student | Full-Stack Developer (Next.js, Node, Python)",
        "bio": (
            "Transitioning from MERN apps into applied AI engineering. Currently learning "
            "embeddings, vector similarity, and FastAPI."
        ),
        "role_type": "engineer",
        "company": "Student",
        "location": "Jaipur, India",
        "experience_level": "fresher",
        "years_experience": 0.2,
        "open_to_work": True,
        "skills": ["JavaScript", "TypeScript", "Next.js", "Python", "FastAPI", "SQL", "Git"],
        "experience": [],
        "education": [],
        "projects": [],
        "github_url": "https://github.com/example/vikram-joshi",
        "verified_builder": False,
        "created_at": _ts(500),
    },
]

# Connected graph designed so BFS warm-intro path works across 2-3 hops:
# Aarav -> Rohan -> Meera -> Maya (and Aarav -> Priya -> Kabir -> Dev, etc.)
SEED_CONNECTIONS: list[tuple[str, str, str]] = [
    ("u_aarav", "u_rohan", "Mentored on FastAPI async architecture"),
    ("u_aarav", "u_priya", "Connected after discussing RAG eval metrics"),
    ("u_aarav", "u_ananya", "Collaborated on streaming UI patterns"),
    ("u_aarav", "u_vikram", "College coding club peers"),
    ("u_rohan", "u_meera", "Worked together during backend hiring"),
    ("u_rohan", "u_dev", "Co-authored observability blog post"),
    ("u_priya", "u_kabir", "Spoke at Bengaluru AI Systems Meetup"),
    ("u_priya", "u_sana", "Reviewed healthcare RAG evaluation paper"),
    ("u_priya", "u_dev", "Former teammates on retrieval infra"),
    ("u_meera", "u_maya", "Direct hiring partner at VectorFlow"),
    ("u_meera", "u_kabir", "Interview panel coordinator"),
    ("u_kabir", "u_dev", "Collaborated on agent guardrail latency"),
    ("u_ananya", "u_vikram", "Hackathon mentor"),
    ("u_sana", "u_maya", "Advisory discussion on eval standards"),
]

SEED_POSTS: list[dict] = [
    {
        "id": "p_01",
        "author_id": "u_priya",
        "content": (
            "Hot take: Most teams calling their app 'RAG' only run cosine similarity on raw chunks. "
            "Switching to hybrid retrieval (BM25 + dense embeddings) fused with Reciprocal Rank "
            "Fusion (k=60) immediately fixed acronym and exact-skill misses—jumping Recall@5 by 19% "
            "before we even touched a heavier reranker."
        ),
        "tags": ["#RAG", "#HybridSearch", "#InformationRetrieval", "#AIEngineering"],
        "likes_count": 148,
        "shares_count": 32,
        "created_at": _ts(4),
    },
    {
        "id": "p_02",
        "author_id": "u_meera",
        "content": (
            "We're opening 2 AI Engineering Intern roles and 1 Junior Applied AI role at VectorFlow "
            "(Bengaluru / Hybrid). What instantly gets an interview: a clean GitHub repo showing "
            "real Python/FastAPI code, zero-key demo mode so I can test it in 60 seconds, structured "
            "outputs, and an honest eval table—not a bloated ChatGPT wrapper."
        ),
        "tags": ["#Hiring", "#AIEngineer", "#Internships", "#Python"],
        "likes_count": 215,
        "shares_count": 64,
        "created_at": _ts(7),
    },
    {
        "id": "p_03",
        "author_id": "u_kabir",
        "content": (
            "Why we stopped trusting single-pass LLM agents in production: our Career & Incident "
            "copilots now run an explicit Claim Verifier node after drafting. If the drafter invents "
            "a skill, metric, or link not present in retrieved context, the graph loops back with "
            "a bounded retry (max 2). Hallucinated credentials dropped to near zero."
        ),
        "tags": ["#AIAgents", "#Guardrails", "#LangGraph", "#Reliability"],
        "likes_count": 97,
        "shares_count": 18,
        "created_at": _ts(11),
    },
    {
        "id": "p_04",
        "author_id": "u_dev",
        "content": (
            "Adding semantic caching (cosine >= 0.92) plus a fast-vs-reasoning model router cut our "
            "monthly LLM API bill by 63% and shaved median latency from 1.4s to 210ms on repeat "
            "career & search queries. Track tokens, cost, and cache hit rate per trace or you're "
            "flying blind."
        ),
        "tags": ["#MLOps", "#SemanticCaching", "#ModelRouting", "#LLMCost"],
        "likes_count": 134,
        "shares_count": 29,
        "created_at": _ts(15),
    },
    {
        "id": "p_05",
        "author_id": "u_aarav",
        "content": (
            "Started building LinkAI in small structured phases with Conventional Commits! Instead "
            "of rushing a giant monolithic app, Phase 0 nailed the architecture spec and roadmap, "
            "and Phase 1 ships typed FastAPI + SQLAlchemy models with zero Docker required so any "
            "reviewer can clone and run in seconds."
        ),
        "tags": ["#BuildInPublic", "#FastAPI", "#AIEngineering", "#Portfolio"],
        "likes_count": 62,
        "shares_count": 9,
        "created_at": _ts(19),
    },
    {
        "id": "p_06",
        "author_id": "u_rohan",
        "content": (
            "Backend tip for aspiring AI engineers: treat every LLM call like a flaky external "
            "network dependency. Put timeouts, exponential backoff, circuit breakers, and typed "
            "Pydantic schemas around every boundary. Great models fail gracefully; sloppy glue code "
            "pages everyone at 2 AM."
        ),
        "tags": ["#Backend", "#SystemDesign", "#FastAPI", "#Pydantic"],
        "likes_count": 119,
        "shares_count": 24,
        "created_at": _ts(26),
    },
    {
        "id": "p_07",
        "author_id": "u_sana",
        "content": (
            "Unpopular opinion on AI portfolios: showing 'Recall@5: 0.87, MRR: 0.76 on 30 labeled "
            "queries' beats ten vague screenshots of chat bubbles. If your evaluation script runs "
            "deterministically via pytest or CI, hiring managers immediately know you think like "
            "an engineer."
        ),
        "tags": ["#Evals", "#NLP", "#CareerAdvice", "#RAG"],
        "likes_count": 176,
        "shares_count": 41,
        "created_at": _ts(33),
    },
    {
        "id": "p_08",
        "author_id": "u_ananya",
        "content": (
            "Good AI UX makes uncertainty legible. When building streaming copilots, expose the "
            "live agent step trace, show clickable source citations, and let users inspect why "
            "result #1 beat result #2. Trust grows when the UI stops pretending AI is magic."
        ),
        "tags": ["#AIUX", "#NextJS", "#Streaming", "#ProductEngineering"],
        "likes_count": 88,
        "shares_count": 14,
        "created_at": _ts(42),
    },
    {
        "id": "p_09",
        "author_id": "u_maya",
        "content": (
            "When I review fresher AI Engineer resumes, I look for 3 things: (1) Can you explain "
            "tradeoffs in plain English? (2) Did you handle PII/prompt-injection/failure modes? "
            "(3) Do you measure quality before claiming it works? Check out our open roles at "
            "VectorFlow if that sounds like you."
        ),
        "tags": ["#Hiring", "#Leadership", "#AIEngineering", "#Freshers"],
        "likes_count": 241,
        "shares_count": 53,
        "created_at": _ts(51),
    },
    {
        "id": "p_10",
        "author_id": "u_vikram",
        "content": (
            "Just finished migrating my first search prototype from plain SQL LIKE queries to "
            "tokenized BM25 scoring. Seeing 'scalable Python APIs' match backend profiles without "
            "exact string equality finally made IR theory click!"
        ),
        "tags": ["#Learning", "#BM25", "#Python", "#Search"],
        "likes_count": 47,
        "shares_count": 5,
        "created_at": _ts(60),
    },
    {
        "id": "p_11",
        "author_id": "u_kabir",
        "content": (
            "Always scrub PII (emails, phone numbers, API keys) *before* sending user-pasted "
            "resumes or drafts to external LLM APIs. A 30-line pre-flight guardrail middleware "
            "saves you from massive privacy incidents later."
        ),
        "tags": ["#Security", "#PII", "#Guardrails", "#LLM"],
        "likes_count": 108,
        "shares_count": 22,
        "created_at": _ts(74),
    },
    {
        "id": "p_12",
        "author_id": "u_dev",
        "content": (
            "Don't force every recruiter to spin up Docker + Postgres + 4 API keys just to review "
            "your MVP. Ship a zero-setup local SQLite default and a deterministic Demo Mode flag "
            "while keeping Postgres/live-LLM adapters clean behind config."
        ),
        "tags": ["#DeveloperExperience", "#MVP", "#OpenSource", "#SQLite"],
        "likes_count": 164,
        "shares_count": 37,
        "created_at": _ts(88),
    },
]

SEED_COMMENTS: list[dict] = [
    {
        "id": "c_01",
        "post_id": "p_01",
        "author_id": "u_aarav",
        "content": "Exact same experience! RRF k=60 handled acronym queries like 'LLM' and 'RRF' way better than pure vectors.",
        "created_at": _ts(3),
    },
    {
        "id": "c_02",
        "post_id": "p_01",
        "author_id": "u_sana",
        "content": "Pairing that with a lightweight lexical overlap + recency reranker gives a great latency/quality sweet spot.",
        "created_at": _ts(2),
    },
    {
        "id": "c_03",
        "post_id": "p_01",
        "author_id": "u_rohan",
        "content": "And returning per-stage scores in the API makes debugging bad rankings 10x faster.",
        "created_at": _ts(2),
    },
    {
        "id": "c_04",
        "post_id": "p_02",
        "author_id": "u_aarav",
        "content": "Appreciate the clarity! Building a FastAPI + hybrid search MVP with offline evals right now—would love to share the repo once done.",
        "created_at": _ts(6),
    },
    {
        "id": "c_05",
        "post_id": "p_02",
        "author_id": "u_vikram",
        "content": "Is the junior role open to 2026/2027 graduates as well?",
        "created_at": _ts(5),
    },
    {
        "id": "c_06",
        "post_id": "p_02",
        "author_id": "u_meera",
        "content": "Yes! Strong projects with clear engineering tradeoffs matter more than graduation year.",
        "created_at": _ts(4),
    },
    {
        "id": "c_07",
        "post_id": "p_03",
        "author_id": "u_priya",
        "content": "Bounding retries to 2 is key—unbounded reflection loops silently blow up p95 latency.",
        "created_at": _ts(9),
    },
    {
        "id": "c_08",
        "post_id": "p_03",
        "author_id": "u_ananya",
        "content": "Visualizing retry #1 vs retry #2 in the SSE trace viewer is also super reassuring for users.",
        "created_at": _ts(8),
    },
    {
        "id": "c_09",
        "post_id": "p_04",
        "author_id": "u_rohan",
        "content": "What similarity threshold did you settle on? We saw false cache hits below 0.90 for short queries.",
        "created_at": _ts(13),
    },
    {
        "id": "c_10",
        "post_id": "p_04",
        "author_id": "u_dev",
        "content": "0.92 with scope isolation (separate buckets per endpoint + model tier) eliminated almost all false hits.",
        "created_at": _ts(12),
    },
    {
        "id": "c_11",
        "post_id": "p_05",
        "author_id": "u_rohan",
        "content": "Structured commits per phase already put you ahead of most student repos I review. Keep going!",
        "created_at": _ts(17),
    },
    {
        "id": "c_12",
        "post_id": "p_07",
        "author_id": "u_maya",
        "content": "100%. I always open `evals/` before I even look at frontend screenshots.",
        "created_at": _ts(29),
    },
    {
        "id": "c_13",
        "post_id": "p_07",
        "author_id": "u_kabir",
        "content": "Adding a guardrail catch-rate table next to Recall@K makes the eval suite feel truly production-grade.",
        "created_at": _ts(28),
    },
    {
        "id": "c_14",
        "post_id": "p_09",
        "author_id": "u_sana",
        "content": "Clear, honest criteria—more hiring teams should publish bars like this.",
        "created_at": _ts(46),
    },
    {
        "id": "c_15",
        "post_id": "p_11",
        "author_id": "u_aarav",
        "content": "Adding API key pattern checks (`sk-`, `AIza`) right in the guardrail middleware is a great catch.",
        "created_at": _ts(70),
    },
    {
        "id": "c_16",
        "post_id": "p_12",
        "author_id": "u_meera",
        "content": "As a recruiter, zero-setup demo mode is the single biggest reason I actually run a candidate's repo!",
        "created_at": _ts(82),
    },
]

SEED_JOBS: list[dict] = [
    {
        "id": "j_01",
        "title": "AI Engineering Intern (RAG & Agents)",
        "company": "VectorFlow",
        "location": "Bengaluru, India",
        "is_remote": True,
        "employment_type": "internship",
        "experience_level": "fresher",
        "salary_range": "₹35k – ₹55k / month",
        "required_skills": ["Python", "FastAPI", "RAG", "Embeddings", "Pydantic"],
        "preferred_skills": ["BM25", "Evaluations", "Next.js", "Guardrails"],
        "description": (
            "Join VectorFlow's applied AI team to build hybrid retrieval pipelines, citation-backed "
            "RAG assistants, and evaluation harnesses. Ideal for 3rd/4th year CS students with "
            "shipped GitHub projects."
        ),
        "poster_id": "u_meera",
        "trust_score": 0.96,
        "created_at": _ts(6),
    },
    {
        "id": "j_02",
        "title": "Junior Applied AI Engineer",
        "company": "VectorFlow",
        "location": "Bengaluru, India",
        "is_remote": False,
        "employment_type": "full-time",
        "experience_level": "fresher",
        "salary_range": "₹12 – ₹18 LPA",
        "required_skills": ["Python", "FastAPI", "RAG", "SQL", "Pydantic"],
        "preferred_skills": ["BM25", "Reranking", "Evaluations", "Agents"],
        "description": (
            "Ship production LLM features with structured outputs, observability traces, and "
            "automated regression evaluations alongside staff engineers."
        ),
        "poster_id": "u_meera",
        "trust_score": 0.95,
        "created_at": _ts(10),
    },
    {
        "id": "j_03",
        "title": "Senior Retrieval & Search Engineer",
        "company": "NeuralGrid",
        "location": "Bengaluru, India",
        "is_remote": True,
        "employment_type": "full-time",
        "experience_level": "senior",
        "salary_range": "₹42 – ₹60 LPA",
        "required_skills": ["Python", "RAG", "Reranking", "PostgreSQL", "pgvector", "Evaluations"],
        "preferred_skills": ["BM25", "PyTorch", "FastAPI", "System Design"],
        "description": (
            "Own hybrid dense+sparse retrieval quality across 40M+ technical documents. Optimize "
            "Recall@5, MRR, and p95 latency while mentoring junior AI engineers."
        ),
        "poster_id": "u_priya",
        "trust_score": 0.98,
        "created_at": _ts(18),
    },
    {
        "id": "j_04",
        "title": "AI Agents & Guardrails Engineer",
        "company": "SynthOps",
        "location": "Delhi NCR, India",
        "is_remote": True,
        "employment_type": "full-time",
        "experience_level": "mid",
        "salary_range": "₹24 – ₹36 LPA",
        "required_skills": ["Python", "Agents", "Guardrails", "Pydantic", "FastAPI"],
        "preferred_skills": ["LangGraph", "Prompt Injection", "Evaluations", "TypeScript"],
        "description": (
            "Build stateful multi-agent workflows with bounded self-correction loops, PII "
            "scrubbing, prompt-injection defense, and real-time SSE trace streaming."
        ),
        "poster_id": "u_kabir",
        "trust_score": 0.93,
        "created_at": _ts(25),
    },
    {
        "id": "j_05",
        "title": "Backend Engineer — AI Platform",
        "company": "FinPilot",
        "location": "Hyderabad, India",
        "is_remote": False,
        "employment_type": "full-time",
        "experience_level": "mid",
        "salary_range": "₹20 – ₹32 LPA",
        "required_skills": ["Python", "FastAPI", "PostgreSQL", "Redis", "System Design"],
        "preferred_skills": ["OpenTelemetry", "Semantic Caching", "Model Routing"],
        "description": (
            "Architect resilient API gateways, rate limiters, semantic caches, and trace "
            "collection backing FinPilot's internal LLM copilots."
        ),
        "poster_id": "u_rohan",
        "trust_score": 0.94,
        "created_at": _ts(36),
    },
    {
        "id": "j_06",
        "title": "MLOps Engineer (LLM Observability & Cost)",
        "company": "CloudScale AI",
        "location": "Remote",
        "is_remote": True,
        "employment_type": "full-time",
        "experience_level": "senior",
        "salary_range": "₹35 – ₹50 LPA",
        "required_skills": [
            "Python",
            "MLOps",
            "Model Routing",
            "Semantic Caching",
            "Observability",
        ],
        "preferred_skills": ["Redis", "FastAPI", "Evaluations"],
        "description": (
            "Drive tiered model routing, latency SLAs, automated fallback strategies, and cost "
            "telemetry across multi-provider LLM workloads."
        ),
        "poster_id": "u_dev",
        "trust_score": 0.95,
        "created_at": _ts(44),
    },
    {
        "id": "j_07",
        "title": "Frontend Engineer — AI Copilot UX",
        "company": "CraftUI",
        "location": "Pune, India",
        "is_remote": True,
        "employment_type": "full-time",
        "experience_level": "mid",
        "salary_range": "₹18 – ₹28 LPA",
        "required_skills": ["Next.js", "TypeScript", "React", "Tailwind CSS"],
        "preferred_skills": ["SSE Streaming", "UX", "Python"],
        "description": (
            "Craft transparent, responsive AI interfaces—citation chips, live agent traces, "
            "ranking explainers, and observability dashboards."
        ),
        "poster_id": "u_ananya",
        "trust_score": 0.92,
        "created_at": _ts(55),
    },
    {
        "id": "j_08",
        "title": "Applied NLP Engineer — Healthcare RAG",
        "company": "MedGraph",
        "location": "Mumbai, India",
        "is_remote": False,
        "employment_type": "full-time",
        "experience_level": "mid",
        "salary_range": "₹22 – ₹34 LPA",
        "required_skills": ["Python", "NLP", "RAG", "Evaluations", "PyTorch"],
        "preferred_skills": ["Transformers", "SQL", "Guardrails"],
        "description": (
            "Improve clinical document grounding, claim verification, and citation faithfulness "
            "with human-in-the-loop review datasets."
        ),
        "poster_id": "u_sana",
        "trust_score": 0.94,
        "created_at": _ts(63),
    },
    {
        "id": "j_09",
        "title": "Full-Stack AI Intern (Next.js + FastAPI)",
        "company": "PulseStack Labs",
        "location": "Remote",
        "is_remote": True,
        "employment_type": "internship",
        "experience_level": "fresher",
        "salary_range": "₹25k – ₹40k / month",
        "required_skills": ["Python", "FastAPI", "Next.js", "SQL"],
        "preferred_skills": ["TypeScript", "RAG", "BM25", "Embeddings"],
        "description": (
            "Build end-to-end prototypes connecting clean Next.js UIs to async FastAPI AI "
            "services. Remote-friendly internship open to strong 3rd-year students."
        ),
        "poster_id": "u_rohan",
        "trust_score": 0.90,
        "created_at": _ts(72),
    },
    {
        "id": "j_10",
        "title": "URGENT AI Developer Needed Easy Work Huge Pay",
        "company": "Stealth Global Ventures",
        "location": "Remote",
        "is_remote": True,
        "employment_type": "contract",
        "experience_level": "fresher",
        "salary_range": "Guaranteed $5000/week",
        "required_skills": ["AI", "ChatGPT"],
        "preferred_skills": [],
        "description": (
            "No experience needed! DM urgently on WhatsApp for guaranteed weekly payouts. "
            "Limited slots available, fast hiring today, copy paste AI tasks."
        ),
        "poster_id": None,
        "trust_score": 0.24,
        "created_at": _ts(96),
    },
]


async def seed_database(session: AsyncSession) -> bool:
    """Seed realistic sample records if the database is empty.

    Returns True if data was inserted, False if already seeded.
    """
    existing_count = await session.scalar(select(func.count()).select_from(User))
    if existing_count and existing_count > 0:
        return False

    for user_data in SEED_USERS:
        session.add(User(**user_data))
    await session.flush()

    for idx, (user_1, user_2, context) in enumerate(SEED_CONNECTIONS, start=1):
        a, b = canonical_pair(user_1, user_2)
        session.add(
            Connection(
                id=f"cn_{idx:02d}",
                user_a_id=a,
                user_b_id=b,
                status="accepted",
                context=context,
                created_at=_ts(200 - idx * 3),
            )
        )

    for post_data in SEED_POSTS:
        session.add(Post(**post_data))
    await session.flush()

    for comment_data in SEED_COMMENTS:
        session.add(Comment(**comment_data))

    for job_data in SEED_JOBS:
        session.add(Job(**job_data))

    await session.commit()
    return True
