"""Integration tests for real auth, pending connection approvals, and human-to-human DMs."""

from httpx import AsyncClient


async def test_register_login_and_invalid_password(client: AsyncClient) -> None:
    reg_resp = await client.post(
        "/api/auth/register",
        json={
            "name": "Test One",
            "email": "test.one@example.com",
            "password": "secret-password",
            "headline": "AI Engineer",
            "location": "Delhi, India",
            "role_type": "engineer",
        },
    )
    assert reg_resp.status_code == 201
    user_one = reg_resp.json()
    assert user_one["access_token"]
    assert user_one["name"] == "Test One"

    # Duplicate email returns 409
    dup_resp = await client.post(
        "/api/auth/register",
        json={
            "name": "Test One Dup",
            "email": "test.one@example.com",
            "password": "secret-password",
        },
    )
    assert dup_resp.status_code == 409

    # Valid login succeeds
    login_resp = await client.post(
        "/api/auth/login",
        json={"email": "test.one@example.com", "password": "secret-password"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user_id"] == user_one["user_id"]

    # Wrong password returns 401
    bad_resp = await client.post(
        "/api/auth/login",
        json={"email": "test.one@example.com", "password": "wrong-password"},
    )
    assert bad_resp.status_code == 401


async def test_pending_connection_accept_and_ignore_flow(client: AsyncClient) -> None:
    # Register two fresh users
    u1 = (
        await client.post(
            "/api/auth/register",
            json={
                "name": "Alice Sender",
                "email": "alice@example.com",
                "password": "pass1",
            },
        )
    ).json()["user_id"]
    u2 = (
        await client.post(
            "/api/auth/register",
            json={
                "name": "Bob Receiver",
                "email": "bob@example.com",
                "password": "pass2",
            },
        )
    ).json()["user_id"]

    # Initially none
    init_status = await client.get(f"/api/connections/status?source_id={u1}&target_id={u2}")
    assert init_status.status_code == 200
    assert init_status.json()["status"] == "none"

    # Sending request creates a PENDING connection (never auto-accepted)
    create_resp = await client.post(
        "/api/connections",
        json={
            "user_a_id": u1,
            "user_b_id": u2,
            "requester_id": u1,
            "context": "Would love to connect!",
        },
    )
    assert create_resp.status_code == 201
    conn = create_resp.json()
    assert conn["status"] == "pending"
    conn_id = conn["id"]

    # Sender sees pending_outgoing, receiver sees pending_incoming
    s_status = (await client.get(f"/api/connections/status?source_id={u1}&target_id={u2}")).json()
    r_status = (await client.get(f"/api/connections/status?source_id={u2}&target_id={u1}")).json()
    assert s_status["status"] == "pending_outgoing"
    assert r_status["status"] == "pending_incoming"

    # Receiver sees invitation in /invitations; sender does NOT
    r_invites = (await client.get(f"/api/connections/invitations?user_id={u2}")).json()
    s_invites = (await client.get(f"/api/connections/invitations?user_id={u1}")).json()
    assert len(r_invites) == 1
    assert r_invites[0]["connection_id"] == conn_id
    assert r_invites[0]["sender"]["id"] == u1
    assert s_invites == []

    # Receiver accepts -> both see accepted
    acc_resp = await client.post(f"/api/connections/{conn_id}/accept")
    assert acc_resp.status_code == 200
    assert acc_resp.json()["status"] == "accepted"
    assert (await client.get(f"/api/connections/status?source_id={u1}&target_id={u2}")).json()[
        "status"
    ] == "accepted"
    assert (await client.get(f"/api/connections/status?source_id={u2}&target_id={u1}")).json()[
        "status"
    ] == "accepted"

    # Ignore flow with a third user
    u3 = (
        await client.post(
            "/api/auth/register",
            json={
                "name": "Charlie Third",
                "email": "charlie@example.com",
                "password": "pass3",
            },
        )
    ).json()["user_id"]
    c2_id = (
        await client.post(
            "/api/connections",
            json={"user_a_id": u1, "user_b_id": u3, "requester_id": u1},
        )
    ).json()["id"]
    ign_resp = await client.post(f"/api/connections/{c2_id}/ignore")
    assert ign_resp.status_code == 204
    assert (await client.get(f"/api/connections/status?source_id={u1}&target_id={u3}")).json()[
        "status"
    ] == "none"


async def test_real_direct_messages_no_auto_reply(client: AsyncClient) -> None:
    u1 = (
        await client.post(
            "/api/auth/register",
            json={"name": "Dev Alpha", "email": "alpha@example.com", "password": "pass1"},
        )
    ).json()["user_id"]
    u2 = (
        await client.post(
            "/api/auth/register",
            json={"name": "Dev Beta", "email": "beta@example.com", "password": "pass2"},
        )
    ).json()["user_id"]

    # Send message from u1 to u2
    send_resp = await client.post(
        "/api/messages",
        json={"sender_id": u1, "recipient_id": u2, "content": "Hey Beta, testing real DM!"},
    )
    assert send_resp.status_code == 201
    assert send_resp.json()["is_read"] is False

    # Inbox for u2 shows 1 unread message and NO auto-generated AI reply
    inbox_u2 = (await client.get(f"/api/messages/inbox?user_id={u2}")).json()
    assert inbox_u2[u1]["unread_count"] == 1
    assert inbox_u2[u1]["last_message"] == "Hey Beta, testing real DM!"

    # Opening the thread as u2 returns exactly 1 message and marks it read
    thread_u2 = (await client.get(f"/api/messages?user_id={u2}&other_user_id={u1}")).json()
    assert len(thread_u2) == 1
    assert thread_u2[0]["sender_id"] == u1
    assert thread_u2[0]["is_read"] is True

    # Unread count is now 0
    inbox_u2_after = (await client.get(f"/api/messages/inbox?user_id={u2}")).json()
    assert inbox_u2_after[u1]["unread_count"] == 0

    # u2 sends a real reply
    reply_resp = await client.post(
        "/api/messages",
        json={"sender_id": u2, "recipient_id": u1, "content": "Got it, replying myself!"},
    )
    assert reply_resp.status_code == 201
    thread_u1 = (await client.get(f"/api/messages?user_id={u1}&other_user_id={u2}")).json()
    assert [m["sender_id"] for m in thread_u1] == [u1, u2]
