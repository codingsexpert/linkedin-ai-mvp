# Phased Build Roadmap — LinkAI

We build **one small, verifiable phase at a time**, keeping every commit structured and testable.

---

## Phase 0 — Foundation & Documentation ✅
**Goal:** Establish repository hygiene, clear architecture spec, roadmap, and structured README.
- [x] `.gitignore` (Python, Next.js, env files, caches, local DBs)
- [x] `.env.example` (Zero-Key Demo Mode defaults + optional providers)
- [x] `README.md` (status tracker, architecture diagram, stack, conventions)
- [x] `docs/ARCHITECTURE.md` (module specs, RRF formula, agent graph, telemetry, eval plan)
- [x] `docs/ROADMAP.md` (this file)

---

## Phase 1 — Backend Core & Seed Data ✅
**Goal:** Working FastAPI backend with typed Pydantic contracts, async DB, realistic seed data, and core LinkedIn CRUD APIs.
- [x] `backend/pyproject.toml` managed with `uv`
- [x] Config module (`pydantic-settings`), async SQLAlchemy setup (SQLite default + Postgres compatible)
- [x] DB models: `users`, `connections`, `posts`, `comments`, `jobs`, `ai_traces`, `ai_feedback`
- [x] Rich deterministic seed script (realistic engineers, recruiters, posts, comments, jobs)
- [x] REST endpoints: `/health`, `/api/users`, `/api/posts`, `/api/comments`, `/api/jobs`, `/api/connections` (plus mutuals & BFS warm-intro path)
- [x] `pytest` tests for core endpoints

**Exit Criteria:** Backend starts cleanly, seeds DB, passes all `pytest` tests. ✅

---

## Phase 2 — Hybrid Retrieval Engine & Job Matching ✅
**Goal:** Real sparse + dense retrieval with RRF fusion, reranking, and explainable scores.
- [x] BM25Okapi sparse index + normalized dense vector index (deterministic BLAKE2b concept-expanded embedder behind `EmbeddingProvider` protocol)
- [x] Reciprocal Rank Fusion (`k=60`) + metadata filtering + explainable reranker
- [x] Search endpoint (`/api/search`) returning score breakdown (`bm25`, `vector`, `rrf`, `rerank`, ranks, matched terms/skills)
- [x] Job ↔ Profile Match endpoints (`/api/jobs/{id}/match`, `/api/jobs/matches/for-user/{id}`) with % score, matched/missing skills, trust warning, and explanation
- [x] Unit & integration tests proving hybrid retrieval, RRF math, filtering, and job matching

**Exit Criteria:** `/api/search` and `/api/jobs/{id}/match` return ranked, explainable results. ✅

---

## Phase 3 — AI Core Layer (Router, Cache, Guardrails, Telemetry) ✅
**Goal:** Production AI middleware before building high-level AI features.
- [x] Tiered Model Router (`fast`, `reasoning`, `demo`) with retries, cost accounting, and automatic fallback
- [x] Semantic Cache (scope-isolated LRU + embedding cosine threshold `≥ 0.92`) with hit/miss & savings metrics
- [x] Guardrails: prompt-injection detector, PII/API-key scrubber, spam/toxicity check, and claim verifier helper
- [x] Telemetry logger persisting spans, tokens, latency, and estimated cost to `ai_traces`
- [x] `/api/ai/guardrails/check`, `/api/metrics`, `/api/traces`, `/api/feedback`, and `/api/ai/cache/clear` endpoints
- [x] Unit & integration tests for cache hits, PII masking, injection blocking, claim verifier, and router fallback

**Exit Criteria:** All AI calls pass through guardrails, cache, router, and telemetry. ✅

---

## Phase 4 — Grounded RAG & AI Career Twin ✅
**Goal:** Citation-backed Q&A over platform data and single-profile AI Twin.
- [x] `/api/ai/ask-network` with inline citations (`[U1]`, `[P2]`, `[J3]`), guardrails, semantic cache, low-relevance refusal, and claim verifier
- [x] `/api/ai/twin/{user_id}` strictly scoped to one user's verified data (refuses unsupported skill claims)
- [x] Integration tests checking citation integrity, semantic cache hits, injection blocking, and out-of-scope refusal

**Exit Criteria:** Grounded responses with clickable source metadata and verifier flags. ✅

---

## Phase 5 — Multi-Agent Career Copilot ✅
**Goal:** Stateful multi-agent workflow with self-correction loop and live SSE trace stream.
- [x] Nodes: `Intake → Retriever → Gap Analyzer → Roadmap Builder → Outreach Drafter → Claim Verifier`
- [x] Bounded retry loop (`max_retries=2`) when verifier flags ungrounded claims (includes demo toggle `simulate_ungrounded_first_draft`)
- [x] `/api/ai/copilot` (JSON) and `/api/ai/copilot/stream` (SSE live node traces)
- [x] Integration tests validating full graph execution, self-check retry loop, SSE events, and intake guardrail blocking

**Exit Criteria:** Live step-by-step agent trace streams cleanly end-to-end. ✅

---

## Phase 6 — Structured Extraction & Content Copilots ✅
**Goal:** High-value LinkedIn AI assistants powered by Pydantic-validated outputs.
- [x] Resume text → structured profile JSON auto-fill (`/api/ai/parse-resume`) with PII scrubbing
- [x] Natural-language recruiter query → structured filters + hybrid candidate search (`/api/ai/recruiter-search`)
- [x] Smart Post Composer with tone options & auto-hashtags (`/api/ai/compose-post`)
- [x] Comment Thread Summarizer & Smart Replies (`/api/ai/summarize-thread/{post_id}`)
- [x] Auto-moderation & auto-tagging hook wired directly into `POST /api/posts`

**Exit Criteria:** Every extraction endpoint returns strictly validated Pydantic payloads. ✅

---

## Phase 7 — Next.js Frontend MVP & AI Console ✅
**Goal:** Clean, responsive LinkedIn-style interface showcasing every backend capability.
- [x] Pages: Feed (`/`), Hybrid Search & RAG (`/search`), Jobs & Match Scores (`/jobs`), Network & Graph (`/network`), Profile + AI Twin + Resume Parser (`/profile/[id]`), Career Copilot w/ Live SSE Trace (`/copilot`), AI Observability Console (`/ai-console`)
- [x] Real SSE trace visualization, citation chips, score breakdown drawers, guardrail badges, and `👍 / 👎` feedback buttons
- [x] Responsive layout, strict TypeScript (`tsc --noEmit`), and clean `next build` (`9/9` routes)

**Exit Criteria:** Full end-to-end user flow works smoothly with zero broken states. ✅

---

## Phase 8 — Automated Evals, CI & Final Benchmarks ✅
**Goal:** Reproducible proof of quality and zero-Docker deployment readiness.
- [x] `backend/evals/` benchmark suite: `Recall@5`, `MRR@5`, `NDCG@5`, BM25 vs Vector vs Hybrid comparison, schema pass rate, citation faithfulness, refusal accuracy, and guardrail catch rate
- [x] `.github/workflows/ci.yml` (backend `ruff` + `pytest` + `evals.run`; frontend `tsc --noEmit` + `next build`)
- [x] Update `README.md` with **real measured eval numbers**, engineering takeaway, and full run commands

**Exit Criteria:** Offline evals, 29/29 `pytest` tests, `ruff`, `tsc --noEmit`, `next build`, and live startup smoke check all pass. ✅

---

## Phase 9 — Persistent Incremental Index, Alembic & Async Offload ✅
**Goal:** Eliminate per-request full re-indexing, add proper schema migrations, and keep the event loop non-blocking.
- [x] `DocumentEmbedding` & `SemanticCacheEntry` SQL tables + `ai_traces.request_id`
- [x] Alembic migration setup (`backend/alembic.ini`, `alembic/env.py`, `0001_initial_schema.py`)
- [x] `IndexManager` caching built `HybridRetriever`, persisting `float32` vectors by SHA-256 `content_hash`, invalidating on mutations, and offloading CPU work via `asyncio.to_thread()`
- [x] Optional `FastEmbedNeuralProvider` (`uv sync --extra neural`) behind `EMBEDDING_PROVIDER=neural`

---

## Phase 10 — Hardened Security, Versioned Prompts, Circuit Breaker, Auth/RBAC & Layering ✅
**Goal:** Senior-level production resilience, security boundaries, and clean backend architecture.
- [x] Indirect prompt-injection defense (`sanitize_untrusted_context` + `<untrusted_source>` delimiters + zero-width stripping + Hinglish spam detection)
- [x] YAML-versioned prompt registry (`backend/app/ai/prompts/templates.yaml`) recorded as `prompt_ref` in trace spans
- [x] Stateful `CircuitBreakerRegistry` (`closed → open → half_open`) wired into `ModelRouter`
- [x] HMAC-SHA256 bearer token auth (`POST /api/auth/token`, `GET /api/auth/me`), ownership check on `DELETE /api/posts/{id}`, and RBAC on `POST /api/ai/cache/clear`
- [x] `X-Request-ID` correlation tracking + sliding-window rate limiter middleware
- [x] Clean `Router → Service → Repository` layering (`PostService` → `PostRepository`)
- [x] Regression fail gates (`python -m evals.run --check-gates`) & Alembic verification in GitHub Actions CI

---

## Phase 11 — Persona Switcher, Resilience & Upgraded AI Console ✅
**Goal:** Polished recruiter demo UX and live operational transparency.
- [x] `PersonaProvider` + Navbar Persona Switcher (`Aarav` Candidate / `Meera` Recruiter / `Priya` Staff AI Eng) issuing signed Bearer tokens
- [x] Next.js App Router `error.tsx` & `loading.tsx` boundaries + portable `outputFileTracingRoot` config
- [x] Upgraded `/ai-console` displaying `IndexManager` stats, `CircuitBreaker` state, `prompt_versions`, and `request_id`
- [x] `34/34 pytest` tests, `evals.run --check-gates`, `ruff`, `tsc --noEmit`, and `next build` all pass. ✅
