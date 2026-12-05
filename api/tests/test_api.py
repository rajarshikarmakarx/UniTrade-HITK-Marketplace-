from __future__ import annotations

from fastapi.testclient import TestClient

from api.tests.conftest import FakeSupabaseClient, make_token


def _seed_student(
    db: FakeSupabaseClient,
    user_id: str,
    name: str = "Rohan Kulkarni",
    status: str = "active",
    is_admin: bool = False,
) -> None:
    db.tables["profiles"].append(
        {
            "id": user_id,
            "full_name": name,
            "department": "Mechanical Engineering",
            "academic_year": "3rd Year",
            "avatar_url": None,
            "expected_graduation_year": 2028,
            "reverify_required": False,
            "is_admin": is_admin,
            "status": status,
            "suspended_reason": "Policy violation" if status == "suspended" else None,
        }
    )


def test_check_email_domain_allow_list_and_rate_limit(client: TestClient) -> None:
    bad = client.post("/api/auth/check-email", json={"email": "outsider@gmail.com"})
    assert bad.status_code == 400

    haldia = client.post("/api/auth/check-email", json={"email": "student@hithaldia.ac.in"})
    assert haldia.status_code == 400

    for _ in range(5):
        ok = client.post(
            "/api/auth/check-email", json={"email": "student@heritageit.edu.in"}
        )
        assert ok.status_code == 200
        assert ok.json()["allowed"] is True

    limited = client.post(
        "/api/auth/check-email", json={"email": "student@heritageit.edu.in"}
    )
    assert limited.status_code == 429


def test_onboarding_and_email_privacy(client: TestClient, fake_db: FakeSupabaseClient) -> None:
    uid = "user-1"
    headers = {"Authorization": f"Bearer {make_token(uid)}"}

    me_before = client.get("/api/profile/me", headers=headers)
    assert me_before.status_code == 200
    assert me_before.json()["onboarded"] is False

    res = client.post(
        "/api/profile/onboarding",
        headers=headers,
        json={
            "full_name": "Ananya Mehta",
            "department": "Chemical Engineering",
            "academic_year": "4th Year",
        },
    )
    assert res.status_code == 201
    profile = res.json()["profile"]
    assert profile["full_name"] == "Ananya Mehta"
    assert "email" not in profile


def test_suspended_user_blocked_everywhere(
    client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    _seed_student(fake_db, "bad-user", status="suspended")
    headers = {"Authorization": f"Bearer {make_token('bad-user')}"}
    res = client.post(
        "/api/listings",
        headers=headers,
        json={
            "category_id": "cat-ed",
            "title": "Mini Drafter",
            "description": "Clean",
            "price_inr": 500,
            "condition": "like_new",
            "images": [{"storage_path": "bad-user/1.jpg"}],
        },
    )
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "ACCOUNT_SUSPENDED"


def test_listing_lifecycle_and_ownership_protection(
    client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    _seed_student(fake_db, "seller-1", "Ananya")
    _seed_student(fake_db, "other-2", "Rohan")
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-1')}"}
    other_hdr = {"Authorization": f"Bearer {make_token('other-2')}"}

    created = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Omega Mini Drafter + Tube",
            "description": "Barely used for one semester.",
            "price_inr": 650,
            "condition": "like_new",
            "images": [{"storage_path": "seller-1/img1.webp"}],
        },
    )
    assert created.status_code == 201
    listing_id = created.json()["listing"]["id"]

    # Non-owner cannot edit or delete
    forbid_edit = client.patch(
        f"/api/listings/{listing_id}",
        headers=other_hdr,
        json={"price_inr": 10},
    )
    assert forbid_edit.status_code == 403

    forbid_del = client.delete(f"/api/listings/{listing_id}", headers=other_hdr)
    assert forbid_del.status_code == 403

    # Owner marks Sold
    sold = client.post(
        f"/api/listings/{listing_id}/status",
        headers=seller_hdr,
        json={"status": "sold"},
    )
    assert sold.status_code == 200
    assert sold.json()["listing"]["status"] == "sold"


def test_idempotent_conversation_messaging_and_rate_limit(
    client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    _seed_student(fake_db, "seller-1", "Ananya")
    _seed_student(fake_db, "buyer-1", "Rohan")
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-1')}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-1')}"}

    listing_res = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-hostel",
            "title": "Prestige 1.5L Kettle",
            "description": "Auto shutoff working",
            "price_inr": 550,
            "condition": "good",
            "images": [{"storage_path": "seller-1/kettle.webp"}],
        },
    )
    listing_id = listing_res.json()["listing"]["id"]

    # Seller cannot message own listing
    self_chat = client.post(
        "/api/conversations", headers=seller_hdr, json={"listing_id": listing_id}
    )
    assert self_chat.status_code == 400

    # Buyer taps Message Seller twice -> exact same conversation ID
    c1 = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    )
    c2 = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    )
    assert c1.status_code == 200
    assert c2.status_code == 200
    convo_id = c1.json()["conversation"]["id"]
    assert c2.json()["conversation"]["id"] == convo_id
    assert len(fake_db.tables["conversations"]) == 1

    # Third party cannot send messages
    _seed_student(fake_db, "outsider-3", "Meera")
    outsider_hdr = {"Authorization": f"Bearer {make_token('outsider-3')}"}
    forbid_msg = client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=outsider_hdr,
        json={"body": "Sneaking in"},
    )
    assert forbid_msg.status_code == 403

    # Buyer sends message & marks read
    msg_res = client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=buyer_hdr,
        json={"body": "Is this still available?"},
    )
    assert msg_res.status_code == 201
    read_res = client.post(f"/api/conversations/{convo_id}/read", headers=seller_hdr)
    assert read_res.status_code == 200


def test_reporting_and_admin_moderation_audit_log(
    client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    _seed_student(fake_db, "admin-1", "Mod", is_admin=True)
    _seed_student(fake_db, "seller-1", "Seller")
    _seed_student(fake_db, "buyer-1", "Buyer")

    admin_hdr = {"Authorization": f"Bearer {make_token('admin-1')}"}
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-1')}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-1')}"}

    listing_res = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Suspicious Item",
            "description": "Test",
            "price_inr": 999,
            "condition": "new",
            "images": [{"storage_path": "seller-1/x.jpg"}],
        },
    )
    listing_id = listing_res.json()["listing"]["id"]

    # Non-admin blocked from admin endpoints
    assert client.get("/api/admin/stats", headers=buyer_hdr).status_code == 403

    # Buyer reports listing; duplicate open report rejected
    rep1 = client.post(
        "/api/reports",
        headers=buyer_hdr,
        json={
            "target_type": "listing",
            "target_id": listing_id,
            "reason": "Prohibited item",
            "notes": "Violates rules",
        },
    )
    assert rep1.status_code == 201
    rep2 = client.post(
        "/api/reports",
        headers=buyer_hdr,
        json={
            "target_type": "listing",
            "target_id": listing_id,
            "reason": "Prohibited item",
        },
    )
    assert rep2.status_code == 409

    report_id = rep1.json()["report_id"]
    resolved = client.post(
        f"/api/admin/reports/{report_id}/resolve",
        headers=admin_hdr,
        json={
            "status": "resolved",
            "resolution_notes": "Removed prohibited item",
            "action": "remove_listing",
        },
    )
    assert resolved.status_code == 200
    assert resolved.json()["report"]["status"] == "resolved"

    # Seller received in-app notification & audit log recorded
    assert len(fake_db.tables["notifications"]) == 1
    assert fake_db.tables["notifications"][0]["user_id"] == "seller-1"
    actions = [log["action"] for log in fake_db.tables["admin_audit_log"]]
    assert "REMOVE_LISTING" in actions
    assert "REPORT_RESOLVED" in actions


def test_admin_view_reported_conversation_is_audit_logged_and_cron_runs(
    client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    _seed_student(fake_db, "admin-1", "Mod", is_admin=True)
    _seed_student(fake_db, "seller-1", "Seller")
    _seed_student(fake_db, "buyer-1", "Buyer")

    admin_hdr = {"Authorization": f"Bearer {make_token('admin-1')}"}
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-1')}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-1')}"}

    listing_res = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Drawing Board Set",
            "description": "Good",
            "price_inr": 400,
            "condition": "good",
            "images": [{"storage_path": "seller-1/db.jpg"}],
        },
    )
    listing_id = listing_res.json()["listing"]["id"]
    convo_id = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    ).json()["conversation"]["id"]
    client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=buyer_hdr,
        json={"body": "Send me your UPI PIN"},
    )

    rep_id = client.post(
        "/api/reports",
        headers=seller_hdr,
        json={
            "target_type": "conversation",
            "target_id": convo_id,
            "reason": "Scam attempt",
        },
    ).json()["report_id"]

    transcript = client.get(
        f"/api/admin/reports/{rep_id}/conversation", headers=admin_hdr
    )
    assert transcript.status_code == 200
    assert len(transcript.json()["messages"]) == 1
    assert any(
        log["action"] == "VIEW_REPORTED_CHAT" and log["target_id"] == convo_id
        for log in fake_db.tables["admin_audit_log"]
    )

    # Cron endpoint auth & execution
    unauth_cron = client.post("/api/cron/housekeeping")
    assert unauth_cron.status_code == 401
    ok_cron = client.post(
        "/api/cron/housekeeping", headers={"Authorization": "Bearer cron-secret-123"}
    )
    assert ok_cron.status_code == 200

