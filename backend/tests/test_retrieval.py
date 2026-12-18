"""Unit and integration tests for Phase 2 hybrid retrieval and job matching."""

import numpy as np
from httpx import AsyncClient

from app.ai.embeddings import LocalHybridEmbedder, cosine_similarity, tokenize
from app.ai.retrieval import compute_rrf_scores


def test_tokenize_preserves_tech_terms() -> None:
    tokens = tokenize("Built Next.js + FastAPI RAG hitting Recall@5 on pgvector")
    assert "next.js" in tokens
    assert "fastapi" in tokens
    assert "rag" in tokens
    assert "recall@5" in tokens
    assert "pgvector" in tokens


def test_embedder_is_deterministic_normalized_and_semantically_grouped() -> None:
    embedder = LocalHybridEmbedder(dim=384)
    v_a = embedder.embed_query("scalable Python backend APIs")
    v_b = embedder.embed_query("distributed FastAPI microservice server")
    v_c = embedder.embed_query("UI typography Tailwind design")

    assert np.isclose(np.linalg.norm(v_a), 1.0, atol=1e-5)
    assert np.allclose(v_a, embedder.embed_query("scalable Python backend APIs"))
    assert cosine_similarity(v_a, v_b) > cosine_similarity(v_a, v_c)


def test_rrf_fusion_formula_exact_values() -> None:
    scores = compute_rrf_scores([["doc_a", "doc_b"], ["doc_b", "doc_c"]], k=60)
    assert np.isclose(scores["doc_b"], (1 / 62) + (1 / 61))
    assert np.isclose(scores["doc_a"], 1 / 61)
    assert np.isclose(scores["doc_c"], 1 / 62)
    assert scores["doc_b"] > scores["doc_a"] > scores["doc_c"]


async def test_hybrid_search_returns_explainable_scores(client: AsyncClient) -> None:
    resp = await client.get("/api/search?q=BM25+RRF+hybrid+retrieval&mode=hybrid&top_k=5")
    assert resp.status_code == 200
    payload = resp.json()
    assert payload["mode"] == "hybrid"
    assert payload["rrf_k"] == 60
    assert payload["total_results"] == 5

    top = payload["results"][0]
    assert "scores" in top
    assert top["scores"]["rrf_score"] > 0
    assert top["scores"]["rerank_score"] > 0
    assert top["doc_id"] in {
        "p_01",
        "u_priya",
        "u_aarav",
        "pr_evalkit",
        "cr_rag_evals",
        "co_neuralgrid",
    }
    assert any(r["doc_id"] == "p_01" for r in payload["results"])


async def test_hybrid_search_handles_semantic_paraphrase_and_filters(client: AsyncClient) -> None:
    # Paraphrase query without exact keyword "claim verifier"
    resp = await client.get(
        "/api/search?q=stopping+fake+ai+claims+in+agents&mode=hybrid&entity_types=post&top_k=5"
    )
    assert resp.status_code == 200
    results = resp.json()["results"]
    assert all(r["entity_type"] == "post" for r in results)
    top_ids = [r["doc_id"] for r in results[:3]]
    assert "p_03" in top_ids

    # Metadata filters for remote fresher jobs
    job_resp = await client.get(
        "/api/search?q=Python+FastAPI+RAG&entity_types=job&is_remote=true"
        "&experience_level=fresher&min_trust_score=0.8"
    )
    assert job_resp.status_code == 200
    jobs = job_resp.json()["results"]
    assert len(jobs) >= 1
    assert jobs[0]["doc_id"] == "j_01"
    assert all(j["metadata"]["is_remote"] is True for j in jobs)
    assert all(j["doc_id"] != "j_10" for j in jobs)

    # Invalid entity type returns 400
    bad_resp = await client.get("/api/search?q=python&entity_types=invalid")
    assert bad_resp.status_code == 400


async def test_job_match_scores_and_trust_warning(client: AsyncClient) -> None:
    # Aarav vs VectorFlow AI Intern (strong match)
    good_resp = await client.get("/api/jobs/j_01/match?user_id=u_aarav")
    assert good_resp.status_code == 200
    good = good_resp.json()
    assert good["match_percentage"] >= 75
    assert "FastAPI" in good["matched_required_skills"]
    assert good["trust_warning"] is None
    assert "Matched required skills" in good["explanation"]

    # Aarav vs low-trust scam listing (flagged + penalized)
    scam_resp = await client.get("/api/jobs/j_10/match?user_id=u_aarav")
    assert scam_resp.status_code == 200
    scam = scam_resp.json()
    assert scam["trust_warning"] is not None
    assert scam["match_percentage"] < good["match_percentage"]

    # Ranked list returns descending percentages
    rank_resp = await client.get("/api/jobs/matches/for-user/u_aarav?min_trust_score=0.8")
    assert rank_resp.status_code == 200
    ranked = rank_resp.json()
    assert len(ranked) == 9
    percentages = [item["match_percentage"] for item in ranked]
    assert percentages == sorted(percentages, reverse=True)
    assert ranked[0]["job_id"] in {"j_01", "j_02", "j_09"}


async def test_search_suggest_prefix_and_degree_ranking(client: AsyncClient) -> None:
    resp = await client.get("/api/search/suggest?q=a&viewer_id=u_aarav&limit=6")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["suggestions"]) >= 2
    top = body["suggestions"][0]
    assert top["doc_id"] == "u_aarav"
    assert top["degree"] == "You"

    # Degree check: Priya is 1st degree, Meera is 2nd degree for Aarav
    p_resp = await client.get("/api/search/suggest?q=priya&viewer_id=u_aarav")
    assert p_resp.json()["suggestions"][0]["degree"] == "1st"
    m_resp = await client.get("/api/search/suggest?q=meera&viewer_id=u_aarav")
    assert m_resp.json()["suggestions"][0]["degree"] == "2nd"


async def test_vertical_search_intent_and_no_random_results(client: AsyncClient) -> None:
    # Topic query returns multi-vertical facets across posts, companies, courses, etc.
    ai_resp = await client.get("/api/search?q=artificial+intelligence&top_k=15")
    assert ai_resp.status_code == 200
    ai_data = ai_resp.json()
    assert ai_data["total_results"] >= 5
    facets = ai_data["facet_counts"]
    assert "company" in facets and "course" in facets and "event" in facets

    # Explicit vertical filter returns ONLY that vertical
    school_resp = await client.get("/api/search?q=artificial+intelligence&entity_types=school")
    assert school_resp.status_code == 200
    schools = school_resp.json()["results"]
    assert len(schools) >= 1
    assert all(item["entity_type"] == "school" for item in schools)

    # Intent detection
    ev_resp = await client.get("/api/search?q=AI+meetup+Bengaluru")
    assert ev_resp.json()["detected_intent"] == "event"

    # Strict relevance gate: nonsense query returns ZERO random unrelated profiles
    junk_resp = await client.get("/api/search?q=quantum+banana+underwater+volcano")
    assert junk_resp.status_code == 200
    assert junk_resp.json()["total_results"] == 0
    assert junk_resp.json()["results"] == []
