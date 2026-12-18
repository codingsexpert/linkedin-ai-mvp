# Architecture Specification — LinkAI

This document details the technical design for **LinkAI**, an AI-powered LinkedIn Clone MVP focused on verifiable, production-style AI Engineering patterns.

---

## 1. Design Principles

1. **Zero-Friction Reviewability:** Runs natively with zero Docker services, zero paid API keys (`DEMO_MODE=true`), and zero database setup (SQLite + NumPy cosine index default; optional managed PostgreSQL URL supported).
2. **Typed Contracts Everywhere:** Every API request, LLM structured output, agent state transition, and telemetry span is validated with **Pydantic v2**.
3. **Explainable & Grounded AI:** Search results expose per-stage scoring; RAG answers carry explicit citation IDs verified against retrieved context.
4. **Measurable Quality:** Retrieval, extraction, grounding, and guardrails are measured with repeatable offline evaluation datasets instead of subjective demos.

---

## 2. Layered Backend Architecture (`backend/app/`)

```text
Request → FastAPI Router → Guardrails → Semantic Cache → Model Router
                                                             │
                    ┌────────────────────────────────────────┼────────────────────────────────┐
                    ▼                                        ▼                                ▼
            Hybrid Retrieval                         Multi-Agent Graph              Structured Extraction
        (BM25 + Vector + RRF + Rerank)         (Intake → Retrieve → Gap →           (Resume JSON, NL Filter,
                    │                           Roadmap → Draft → Verifier)          Post Copilot, Summary)
                    └────────────────────────────────────────┼────────────────────────────────┘
                                                             ▼
                                                Telemetry & Trace Store
                                        (trace_id, spans, latency, tokens, cost)
```

---

## 3. Core AI Modules

### 3.1 Hybrid Retrieval Engine (`app/ai/retrieval.py`)

Each searchable entity (`profile`, `post`, `job`) is indexed with:
- Tokenized text corpus for sparse **BM25Okapi** scoring.
- Dense normalized vector embeddings (pluggable: local deterministic/hashed-ngram or neural embeddings, or API embeddings when configured).
- Structured metadata (`entity_type`, `skills`, `location`, `experience_level`, `created_at`) for pre-filtering.

**Pipeline:**
1. **Sparse Search:** Retrieve top-$K$ (`K=20`) candidates via BM25.
2. **Dense Search:** Retrieve top-$K$ (`K=20`) candidates via cosine similarity.
3. **Reciprocal Rank Fusion (RRF):** Merge rankings without brittle score normalization:

$$\text{RRF}(d) = \sum_{r \in \{\text{bm25}, \text{vector}\}} \frac{1}{k + \text{rank}_r(d)}, \quad k = 60$$

4. **Reranking Pass:** Score fused candidates with query-term coverage, exact skill overlap, semantic boost, and recency decay.
5. **Explainability Payload:** Return `bm25_score`, `vector_score`, `rrf_score`, `rerank_score`, and `matched_skills`.

---

### 3.2 Guardrails Pipeline (`app/ai/guardrails.py`)

Runs on both inputs and generated outputs:
- **Prompt-Injection Detection:** Flags instruction-override patterns, system-prompt exfiltration attempts, and delimiter smuggling.
- **PII Scrubbing:** Masks emails, phone numbers, API keys (`sk-*`, `AIza*`, bearer tokens), and private identifiers before LLM calls or post publishing.
- **Spam / Toxicity Check:** Lightweight classifier scoring promotional spam, abuse, and unsafe content; blocks or warns prior to publish.
- **Output Claim Verifier:** Cross-checks generated claims (skills, companies, metrics, citations) against the source context to prevent hallucinated credentials.

---

### 3.3 Semantic Cache (`app/ai/cache.py`)

- Stores `(query_embedding, scope, model_tier, response, metadata, created_at)`.
- Incoming queries compute cosine similarity against entries in the same scope; hits at `similarity >= 0.88` return instantly without invoking the LLM (emp. verified: reordered paraphrases score ~0.90 while different-intent queries on the same topic stay ~0.42).
- Tracks `cache_hits`, `cache_misses`, estimated latency saved, and estimated cost saved.
- Storage backend: in-memory LRU by default; Redis adapter supported via `REDIS_URL`.

---

### 3.4 Tiered Model Router (`app/ai/router.py`)

| Tier | Example Tasks | Default Routing |
|---|---|---|
| `fast` | Auto-tagging, spam/toxicity check, smart replies | Lightweight fast model (low latency/cost) |
| `reasoning` | Multi-agent Career Copilot, grounded RAG synthesis, resume analysis | Strong reasoning model |
| `demo` | Used automatically when `DEMO_MODE=true` or no API keys are set | Deterministic local engine |

Includes retry with exponential backoff, automatic fallback (`reasoning → fast → demo`), and standardized token/cost accounting.

---

### 3.5 Grounded RAG & AI Career Twin (`app/ai/rag.py`)

- **Ask My Network:** Retrieves top-`N` chunks across `profiles`, `posts`, and `jobs`, synthesizes a concise answer with inline citations (`[U1]`, `[P2]`, `[J3]`), and verifies that every cited ID exists in the retrieved set.
- **AI Career Twin:** Same grounded pipeline filtered strictly to a single user's profile, projects, skills, and authored posts — refuses to fabricate experience absent from the user's record.

---

### 3.6 Multi-Agent Career Copilot (`app/ai/agents/career_copilot.py`)

Explicit stateful workflow with SSE trace streaming per node:

```mermaid
flowchart TD
    A["Intake Node (Normalize Goal + Target JD)"] --> B["Retriever Node (Fetch User Profile + Similar Jobs)"]
    B --> C["Gap Analyzer Node (Matched vs Missing Skills)"]
    C --> D["Roadmap Builder Node (2-Week Actionable Plan)"]
    D --> E["Outreach Drafter Node (Personalized Referral DM)"]
    E --> F["Claim Verifier Node (Check Grounding vs User Profile)"]
    F -->|"Unsupported claim & retries < 2"| E
    F -->|"Verified or max retries reached"| G["Final Structured Response"]
```

Every node emits a structured trace event:
```json
{
  "trace_id": "tr_...",
  "node": "gap_analyzer",
  "status": "completed",
  "latency_ms": 14,
  "summary": "Identified 4 matched skills and 3 skill gaps",
  "attempt": 1
}
```

---

### 3.7 Telemetry & Observability (`app/ai/telemetry.py`)

Persists structured trace records in the database for inspection in `/ai-console`:
- `trace_id`, `endpoint`, `model_tier`, `model_name`
- `cache_hit`, `guardrail_flagged`, `verification_passed`
- `prompt_tokens`, `completion_tokens`, `estimated_cost_usd`
- `total_latency_ms`, `spans` (per-node breakdown)
- `created_at`

---

## 4. Data Model (Planned — Phase 1)

- `users`: profile, headline, bio, location, skills, experience, education, availability, GitHub URL
- `connections`: directed/accepted graph edges between users (enables mutuals & warm intro paths)
- `posts`: content, author, auto-tags, moderation flags, likes/engagement, timestamp
- `comments`: post thread items for discussion synthesis
- `jobs`: title, company, location, remote flag, salary range, required/preferred skills, JD text, trust score
- `ai_traces`: persisted observability spans & token/cost telemetry
- `ai_feedback`: thumbs up/down feedback tied to `trace_id` for future eval curation

---

## 5. Evaluation Strategy (Planned — Phase 8)

Offline benchmark suite under `backend/evals/`:
- **Retrieval (`eval_retrieval.py`):** Labeled queries against seed data measuring `Recall@5`, `MRR`, and `NDCG@5` — compares BM25-only vs Vector-only vs Hybrid RRF + Rerank.
- **Structured Extraction (`eval_extraction.py`):** Validates Pydantic schema compliance on sample resumes and NL recruiter filters.
- **Grounding & Citations (`eval_rag.py`):** Verifies valid citation IDs, refusal on out-of-scope prompts, and claim faithfulness.
- **Guardrails (`eval_guardrails.py`):** Precision/recall on prompt-injection, PII leakage, and spam test cases.
