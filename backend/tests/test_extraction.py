"""Integration tests for Phase 6 structured extraction, copilots & auto-moderation."""

from httpx import AsyncClient


async def test_parse_resume_scrubs_pii_and_extracts_schema(client: AsyncClient) -> None:
    resume = """
    Riya Sen
    3rd year B.Tech CS Student | riya.sen@example.com | +91 98765 43210
    - Built a hybrid RAG search service using Python, FastAPI, BM25, and Pydantic.
    - Wrote pytest unit tests and improved Recall@5 by 18%.
    """
    resp = await client.post("/api/ai/parse-resume", json={"raw_text": resume})
    assert resp.status_code == 200
    body = resp.json()
    assert body["detected_name"] == "Riya Sen"
    assert body["experience_level"] == "fresher"
    assert {"Python", "FastAPI", "RAG", "BM25", "Pydantic", "pytest"}.issubset(set(body["skills"]))
    assert {"email", "phone"}.issubset(set(body["pii_redacted"]))
    assert "riya.sen@example.com" not in body["summary"]
    assert body["trace_id"]


async def test_nl_recruiter_search_parses_filters_and_ranks_candidates(
    client: AsyncClient,
) -> None:
    resp = await client.post(
        "/api/ai/recruiter-search",
        json={
            "query": (
                "Find fresher AI engineers in Bengaluru who know Python, FastAPI, "
                "and RAG and are open to internships"
            ),
            "top_k": 5,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    filters = body["parsed_filters"]
    assert filters["experience_level"] == "fresher"
    assert filters["location"] == "bengaluru"
    assert filters["open_to_work"] is True
    assert {"Python", "FastAPI", "RAG"}.issubset(set(filters["skills"]))
    assert body["total_matches"] >= 1
    assert body["candidates"][0]["user_id"] == "u_aarav"


async def test_compose_post_and_thread_summarizer(client: AsyncClient) -> None:
    compose = await client.post(
        "/api/ai/compose-post",
        json={
            "idea": "Why hybrid BM25 + vector RRF beats naive cosine RAG in production",
            "tone": "technical",
        },
    )
    assert compose.status_code == 200
    c_body = compose.json()
    assert c_body["tone"] == "technical"
    assert "#HybridSearch" in c_body["hashtags"]
    assert "#RAG" in c_body["hashtags"]
    assert "Architecture highlights:" in c_body["draft"]

    # Summarize comments on seeded post p_02 (contains an open question from Vikram)
    summary = await client.post("/api/ai/summarize-thread/p_02")
    assert summary.status_code == 200
    s_body = summary.json()
    assert s_body["comment_count"] == 3
    assert len(s_body["takeaways"]) >= 2
    assert len(s_body["open_questions"]) == 1
    assert len(s_body["smart_replies"]) == 3


async def test_post_creation_runs_auto_moderation_and_auto_tagging(client: AsyncClient) -> None:
    # Auto-tagging when tags omitted
    clean_resp = await client.post(
        "/api/posts",
        json={
            "author_id": "u_aarav",
            "content": "Shipped hybrid BM25 + vector RAG evals with Recall@5 metrics in FastAPI!",
            "tags": [],
        },
    )
    assert clean_resp.status_code == 201
    clean_post = clean_resp.json()
    assert clean_post["moderation_status"] == "approved"
    assert "#RAG" in clean_post["tags"]
    assert "#HybridSearch" in clean_post["tags"]

    # Auto-moderation flags spam/scam & scrubs leaked secrets before storing
    flagged_resp = await client.post(
        "/api/posts",
        json={
            "author_id": "u_aarav",
            "content": (
                "Guaranteed payout $5000! Reach me at leak@example.com "
                "key sk-1234567890abcdefghij"
            ),
            "tags": [],
        },
    )
    assert flagged_resp.status_code == 201
    flagged_post = flagged_resp.json()
    assert flagged_post["moderation_status"] == "flagged"
    assert "leak@example.com" not in flagged_post["content"]
    assert "sk-1234567890abcdefghij" not in flagged_post["content"]
    assert "[REDACTED_EMAIL]" in flagged_post["content"]
    assert "[REDACTED_API_KEY]" in flagged_post["content"]
