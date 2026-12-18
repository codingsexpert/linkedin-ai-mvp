# LinkAI — AI-Powered LinkedIn Clone MVP

A production-style **LinkedIn Clone MVP** engineered from the ground up with real **AI Engineering** patterns: **Hybrid Retrieval (BM25 + Dense Vectors + RRF + Reranking)**, **Grounded RAG with Citations & Claim Verification**, a **Stateful Multi-Agent Career Copilot** with live SSE traces, **Guardrails**, **Semantic Caching**, **Tiered Model Routing**, **Observability**, and **Automated Offline Evaluations**.

> **Zero-Key Demo Mode:** Designed so reviewers and recruiters can run the entire app locally without paid API keys — deterministic local fallbacks power the full AI pipeline out of the box, while real LLM providers (`Gemini` / `OpenAI` / `Groq`) can be plugged in via `.env`.

---

## Project Status

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | Repo foundation, structured README, architecture spec & roadmap | ✅ Completed |
| **Phase 1** | Backend skeleton (FastAPI + Pydantic v2 + DB + realistic seed data) | ✅ Completed |
| **Phase 2** | Hybrid Retrieval Engine (BM25 + Vector + RRF + Reranker) | ✅ Completed |
| **Phase 3** | AI Core (Model Router, Semantic Cache, Guardrails, Telemetry) | ✅ Completed |
| **Phase 4** | Grounded RAG ("Ask My Network") & Personal AI Career Twin | ✅ Completed |
| **Phase 5** | Multi-Agent Career Copilot (State Graph + Self-Check + SSE Trace) | ✅ Completed |
| **Phase 6** | Structured Extraction (Resume Parser, Post Copilot, NL Filters) | ✅ Completed |
| **Phase 7** | Next.js Frontend MVP (Feed, Jobs, Network, Twin, Copilot, AI Console) | ✅ Completed |
| **Phase 8** | Offline Evals Suite (`Recall@5`, `MRR`, `NDCG@5`), CI & Final Benchmarks | ✅ Completed |
| **Phase 9** | Persistent Incremental Index (`BLOB` vectors), Alembic Migrations & Async Offload | ✅ Completed |
| **Phase 10** | Indirect Injection Defense, Versioned Prompts, Circuit Breaker, Auth/RBAC, Rate Limit & Service/Repo Layering | ✅ Completed |
| **Phase 11** | Persona Switcher (Bearer Auth), Next.js Error/Loading Boundaries & Upgraded AI Console | ✅ Completed |

See [`docs/ROADMAP.md`](docs/ROADMAP.md) for detailed deliverables and exit criteria for every phase.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Next.js + TS + Tailwind)"]
        UI["LinkedIn UI: Feed · Jobs · Network · Profile · Copilot · AI Console"]
    end

    subgraph API["AI Backend (Python · FastAPI · Pydantic v2)"]
        GW["API Layer (REST + SSE Streaming)"]
        GR["Guardrails (Prompt-Injection · PII · Toxicity)"]
        SC["Semantic Cache (Cosine >= 0.88)"]
        RT["Model Router (Fast vs Reasoning · Fallback · Demo Mode)"]
        LG["Multi-Agent Career Copilot (State Graph + Verifier Loop)"]
        RAG["Grounded RAG (Citations + Claim Verifier)"]
        RET["Hybrid Retrieval (BM25 + Vector + RRF + Reranker)"]
        EXT["Structured Extraction (Resume + Post + NL Filters)"]
        TEL["Telemetry (Spans · Latency · Tokens · Cost)"]
    end

    subgraph Data["Data, Cache & Evaluation"]
        DB["SQLite (zero-setup local) / Managed Postgres (optional)"]
        RD["In-Memory LRU / Redis (optional)"]
        EV["Offline Eval Suite (Recall@5 · MRR · NDCG@5 · Faithfulness)"]
    end

    UI <-->|"REST + SSE Trace"| GW
    GW --> GR --> SC --> RT
    RT --> LG & RAG & EXT
    LG --> RET
    RAG --> RET
    RET --> DB
    SC -.-> RD
    LG & RAG & EXT --> TEL
    TEL --> DB
    EV --> RET & RAG & LG
```

For full module-level design, math formulas (RRF, semantic cache thresholding), and state-graph transitions, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Key AI Engineering Capabilities

1. **Hybrid Search & Explainable Job Matching**
   - Combines **BM25** lexical search with **dense vector similarity** via **Reciprocal Rank Fusion (RRF)** and a **reranking pass**.
   - Returns score breakdowns (`bm25_score`, `vector_score`, `rrf_score`, `rerank_score`) plus matched/missing skill explanations on every job card.
2. **Grounded RAG — "Ask My Network" & AI Career Twin**
   - Metadata-filtered retrieval across posts, profiles, and jobs with strict citation mapping (`[P1]`, `[U2]`, `[J3]`).
   - Post-generation **Claim Verifier** flags or rejects unsupported claims not grounded in retrieved records.
   - Each profile supports a grounded **"Ask My AI Twin"** chat scoped solely to that user's verified data.
3. **Stateful Multi-Agent Career Copilot**
   - Explicit node graph: `Intake → Retrieve → Gap Analyzer → Roadmap Builder → Outreach Drafter → Claim Verifier`.
   - Includes a bounded **self-correction loop** (up to 2 retries) when the verifier detects ungrounded skills or weak drafts.
   - Streams live step-by-step execution traces over **SSE** to the UI.
4. **Structured Extraction & Content Copilots**
   - **Resume → Profile Auto-Fill:** Parses raw text/PDF into Pydantic-validated JSON with retry/repair.
   - **Natural-Language Recruiter Filter:** Converts plain English queries into validated structured filters + semantic query.
   - **Smart Post Composer & Thread Summarizer:** Generates tone-aware posts, hashtags, and concise comment syntheses.
5. **Production Guardrails, Caching & Model Routing**
   - **Guardrails:** Prompt-injection detection, PII scrubbing (email/phone/API keys), and spam/toxicity screening.
   - **Semantic Cache:** Embedding-similarity lookup (`cosine ≥ 0.88`) with tracked hit rate and cost savings.
   - **Model Router:** Routes lightweight tasks to fast/cheap models and complex reasoning to stronger models, with retries, fallback, and Zero-Key Demo Mode.
6. **Observability (`/ai-console`) & Automated Evals**
   - Persists per-request trace spans (`trace_id`, node latency, tokens, estimated cost, cache hit/miss, model tier).
   - Automated offline evaluation suite measuring **`Recall@5`**, **`MRR`**, **`NDCG@5`**, **JSON Schema Pass Rate**, **Citation Faithfulness**, and **Guardrail Catch Rate**.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy (async) |
| **Retrieval & AI** | BM25 (`rank_bm25`), vector embeddings, RRF fusion, reranker, state-graph orchestration |
| **Database** | SQLite + NumPy vector store (zero-setup, no Docker) / optional managed PostgreSQL |
| **Cache** | In-memory LRU + embedding cosine cache (Redis optional) |
| **LLM Providers** | Gemini / OpenAI / Groq via router + deterministic Zero-Key Demo Mode |
| **Tests & Evals** | 34 `pytest` tests, offline eval runner with CI `--check-gates`, Alembic migration check, GitHub Actions CI |

---

## Repository Structure

```text
linkedin-ai-mvp/
├── docs/
│   ├── ARCHITECTURE.md         # Deep-dive system & AI pipeline design
│   └── ROADMAP.md              # Phased build plan & exit criteria
├── backend/                    # Python FastAPI AI backend
│   ├── app/
│   │   ├── api/                # REST + SSE endpoints (core, search, observability, rag, copilot, extraction)
│   │   ├── ai/                 # Embeddings, hybrid retrieval, matching, RAG, agents, guardrails, cache, router, telemetry
│   │   ├── db/                 # Async SQLAlchemy models & deterministic seed data
│   │   ├── schemas/            # Pydantic v2 contracts
│   │   └── main.py
│   ├── evals/                  # Offline retrieval, schema, RAG & guardrail benchmarks
│   ├── tests/                  # 29 pytest unit & integration tests
│   └── pyproject.toml
├── frontend/                   # Next.js 15 App Router UI + AI Console (7 pages)
├── .github/workflows/ci.yml    # CI: ruff, pytest, evals, tsc & next build
├── .env.example                # Environment variable reference
├── .gitignore
└── README.md
```

---

## Quickstart

> Setup instructions will expand as backend (Phase 1) and frontend (Phase 7) are committed.

```bash
# 1. Clone the repository
git clone https://github.com/codingsexpert/linkedin-ai-mvp.git
cd linkedin-ai-mvp

# 2. Configure environment (works with blank API keys in Demo Mode)
cp .env.example .env

# 3. Run the FastAPI backend (zero Docker, Alembic migrations + auto-seed)
cd backend
uv sync --dev
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
# API docs: http://127.0.0.1:8000/docs | Health: http://127.0.0.1:8000/health

# 4. Run backend lint, tests & CI-gated offline AI evaluations
uv run ruff check .
uv run pytest -v
uv run python -m evals.run --check-gates

# 5. Run the Next.js frontend (in a second terminal)
cd ../frontend
npm install
npm run dev
# Frontend: http://localhost:3000
```

---

## Engineering Standards & Commit Convention

This project is built incrementally in small, verifiable phases using **Conventional Commits**:

| Prefix | Usage |
|---|---|
| `feat:` | New feature or AI module (e.g., `feat(retrieval): implement BM25 + vector RRF fusion`) |
| `docs:` | Architecture, README, roadmap, or API documentation |
| `test:` | Unit, integration, or offline evaluation tests |
| `refactor:` | Code restructuring without behavior change |
| `fix:` | Bug fixes |
| `chore:` | Repo config, tooling, dependencies, CI |

---

## Evaluation Benchmarks

Measured locally via `cd backend && uv run python -m evals.run` on the deterministic seed corpus (15 retrieval queries, 6 extraction cases, 6 RAG/Twin cases, 12 guardrail cases).

### Retrieval Comparison (`k=5`)

| Mode | `Recall@5` | `MRR@5` | `NDCG@5` |
|---|---|---|---|
| **BM25 (Sparse)** | **0.9111** | **0.9556** | **0.8892** |
| **Vector (Local 384-d Hashed)** | 0.7222 | 0.8689 | 0.6824 |
| **Hybrid (RRF k=60 + Reranker)** | **0.8667** | **0.9222** | **0.8395** |

> **Honest Engineering Takeaway:** On a compact 32-document technical corpus with exact acronym-heavy queries, BM25 outperforms the zero-key feature-hashed local embedder (`0.9111` vs `0.7222`). Fusing both via RRF (`k=60`) lifts `Recall@5` by **+14.4 pts** over Vector-only while keeping the `EmbeddingProvider` interface ready for a neural embedding upgrade.

### Generation, Grounding & Safety

| Metric | Measured Result |
|---|---|
| Structured Extraction Schema Pass Rate | **100.00%** (6/6) |
| RAG Citation Faithfulness | **100.00%** |
| RAG Out-of-Scope / Missing-Skill Refusal Accuracy | **100.00%** |
| Valid Citation ID Rate | **100.00%** |
| Guardrail Catch Rate (injection, PII, secrets, spam, Hinglish, zero-width) | **100.00%** (12/12) |
| Indirect Prompt-Injection Neutralization Rate | **100.00%** (3/3) |
| Guardrail False Positive Rate | **0.00%** (0/3) |

> **Note:** Zero-Key Demo Mode produces deterministic outputs suitable for testing pipeline mechanics, contracts, guardrails, caching, and retrieval math. Live LLM evaluation variance should be measured separately when real API keys are enabled.

---

## License

MIT License — built as a portfolio MVP demonstrating applied AI Engineering.
