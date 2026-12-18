"""Integration tests for Phase 1 core REST APIs and seed data."""

from httpx import AsyncClient


async def test_health_reports_seeded_counts(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["demo_mode"] is True
    assert payload["database"] == "sqlite"
    assert payload["counts"]["users"] == 10
    assert payload["counts"]["posts"] == 12
    assert payload["counts"]["jobs"] == 10
    assert payload["counts"]["connections"] == 14
    assert payload["counts"]["comments"] == 16


async def test_user_crud_and_filtering(client: AsyncClient) -> None:
    # Filter open-to-work freshers
    list_resp = await client.get("/api/users?experience_level=fresher&open_to_work=true")
    assert list_resp.status_code == 200
    users = list_resp.json()
    assert len(users) >= 2
    assert all(u["experience_level"] == "fresher" and u["open_to_work"] for u in users)

    # Create user
    create_resp = await client.post(
        "/api/users",
        json={
            "name": "Neha Rao",
            "handle": "neha-rao-ai",
            "headline": "AI Engineer | Eval Pipelines",
            "role_type": "engineer",
            "experience_level": "mid",
            "skills": ["Python", "RAG"],
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["handle"] == "neha-rao-ai"

    # Duplicate handle returns 409
    dup_resp = await client.post(
        "/api/users",
        json={
            "name": "Neha Duplicate",
            "handle": "neha-rao-ai",
            "headline": "Duplicate",
        },
    )
    assert dup_resp.status_code == 409

    # Patch user
    patch_resp = await client.patch(
        f"/api/users/{created['id']}",
        json={"location": "Hyderabad, India", "open_to_work": True},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["location"] == "Hyderabad, India"
    assert patch_resp.json()["open_to_work"] is True


async def test_post_like_comment_and_delete_flow(client: AsyncClient) -> None:
    # Create post
    create_resp = await client.post(
        "/api/posts",
        json={
            "author_id": "u_aarav",
            "content": "Shipped Phase 1 of LinkAI backend with FastAPI and SQLAlchemy!",
            "tags": ["FastAPI", "#BuildInPublic"],
        },
    )
    assert create_resp.status_code == 201
    post = create_resp.json()
    assert post["tags"] == ["#FastAPI", "#BuildInPublic"]
    assert post["author"]["id"] == "u_aarav"
    post_id = post["id"]

    # Like post (1st click likes; 2nd click by same user unlikes — never infinite!)
    like_resp = await client.post(f"/api/posts/{post_id}/like", json={"user_id": "u_aarav"})
    assert like_resp.status_code == 200
    assert like_resp.json()["likes_count"] == 1
    assert like_resp.json()["liked_by_me"] is True

    unlike_resp = await client.post(f"/api/posts/{post_id}/like", json={"user_id": "u_aarav"})
    assert unlike_resp.status_code == 200
    assert unlike_resp.json()["likes_count"] == 0
    assert unlike_resp.json()["liked_by_me"] is False

    # Re-like by Aarav + like by Priya -> 2 distinct likes, viewer-scoped flag
    await client.post(f"/api/posts/{post_id}/like", json={"user_id": "u_aarav"})
    priya_like = await client.post(f"/api/posts/{post_id}/like", json={"user_id": "u_priya"})
    assert priya_like.json()["likes_count"] == 2
    assert (await client.get(f"/api/posts/{post_id}?viewer_id=u_aarav")).json()[
        "liked_by_me"
    ] is True
    assert (await client.get(f"/api/posts/{post_id}?viewer_id=u_meera")).json()[
        "liked_by_me"
    ] is False

    # Add comment
    comment_resp = await client.post(
        f"/api/posts/{post_id}/comments",
        json={"author_id": "u_priya", "content": "Clean structure and tests!"},
    )
    assert comment_resp.status_code == 201
    assert comment_resp.json()["author"]["name"] == "Priya Nair"

    # Verify comment count updated on post read
    get_resp = await client.get(f"/api/posts/{post_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["comments_count"] == 1

    # Filter posts by tag
    tag_resp = await client.get("/api/posts?tag=buildinpublic")
    assert tag_resp.status_code == 200
    assert any(p["id"] == post_id for p in tag_resp.json())

    # Delete post
    del_resp = await client.delete(f"/api/posts/{post_id}")
    assert del_resp.status_code == 204
    assert (await client.get(f"/api/posts/{post_id}")).status_code == 404


async def test_jobs_listing_and_trust_filter(client: AsyncClient) -> None:
    resp = await client.get("/api/jobs?is_remote=true&min_trust_score=0.8")
    assert resp.status_code == 200
    jobs = resp.json()
    assert len(jobs) >= 4
    assert all(j["is_remote"] and j["trust_score"] >= 0.8 for j in jobs)
    assert all(j["id"] != "j_10" for j in jobs)  # low-trust scam sample excluded


async def test_connection_graph_path_and_mutuals(client: AsyncClient) -> None:
    # Shortest warm-intro path: u_aarav -> u_rohan -> u_meera -> u_maya (3 hops)
    path_resp = await client.get("/api/connections/path?source_id=u_aarav&target_id=u_maya")
    assert path_resp.status_code == 200
    data = path_resp.json()
    assert data["connected"] is True
    assert data["hops"] == 3
    ids = [node["id"] for node in data["path"]]
    assert ids[0] == "u_aarav"
    assert ids[-1] == "u_maya"

    # Mutuals between Aarav and Devansh should include Priya and Rohan
    mutual_resp = await client.get("/api/connections/u_aarav/mutuals?other_user_id=u_dev")
    assert mutual_resp.status_code == 200
    mutual_ids = {u["id"] for u in mutual_resp.json()}
    assert {"u_priya", "u_rohan"}.issubset(mutual_ids)

    # Duplicate connection in reverse order returns 409
    dup_conn = await client.post(
        "/api/connections",
        json={"user_a_id": "u_rohan", "user_b_id": "u_aarav", "context": "Already connected"},
    )
    assert dup_conn.status_code == 409
