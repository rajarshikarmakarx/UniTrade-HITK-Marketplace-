from __future__ import annotations

from datetime import datetime, timezone
from fastapi.testclient import TestClient

from api.tests.conftest import FakePostgresDB, make_token


def _seed_student(
    db: FakePostgresDB,
    user_id: str,
    name: str = "Rohan Kulkarni",
    status: str = "active",
    is_admin: bool = False,
) -> None:
    db.users.append(
        {
            "id": user_id,
            "email": f"{user_id}@heritageit.edu.in",
            "full_name": name,
            "department": "Mechanical Engineering",
            "academic_year": "3rd Year",
            "avatar_url": None,
            "expected_graduation_year": 2028,
            "reverify_required": False,
            "is_admin": is_admin,
            "status": status,
            "suspended_reason": "Policy violation" if status == "suspended" else None,
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        }
    )


def test_brevo_otp_domain_allow_list_rate_limit_and_verification(
    client: TestClient, monkeypatch
) -> None:
    sent_otps: list[tuple[str, str]] = []

    async def fake_send_otp(email: str, code: str, _settings) -> None:
        sent_otps.append((email, code))

    monkeypatch.setattr("api.routers.auth.send_otp_email", fake_send_otp)

    assert client.post("/api/auth/request-otp", json={"email": "outsider@gmail.com"}).status_code == 400
    assert client.post("/api/auth/request-otp", json={"email": "student@hithaldia.ac.in"}).status_code == 400

    for _ in range(5):
        ok = client.post(
            "/api/auth/request-otp", json={"email": "meera@heritageit.edu.in"}
        )
        assert ok.status_code == 200
        assert ok.json()["allowed"] is True

    assert (
        client.post(
            "/api/auth/request-otp", json={"email": "meera@heritageit.edu.in"}
        ).status_code
        == 429
    )

    latest_email, latest_code = sent_otps[-1]
    assert latest_email == "meera@heritageit.edu.in"

    # Wrong OTP decrements attempts
    bad_verify = client.post(
        "/api/auth/verify-otp", json={"email": latest_email, "otp": "000000"}
    )
    assert bad_verify.status_code == 400

    # Correct OTP issues JWT access + refresh tokens
    good_verify = client.post(
        "/api/auth/verify-otp", json={"email": latest_email, "otp": latest_code}
    )
    assert good_verify.status_code == 200
    body = good_verify.json()
    assert body["is_new_user"] is True
    assert "access_token" in body
    assert "refresh_token" in body

    # Refresh & logout
    refreshed = client.post(
        "/api/auth/refresh", json={"refresh_token": body["refresh_token"]}
    )
    assert refreshed.status_code == 200
    assert "access_token" in refreshed.json()

    client.post("/api/auth/logout", json={"refresh_token": body["refresh_token"]})
    assert (
        client.post(
            "/api/auth/refresh", json={"refresh_token": body["refresh_token"]}
        ).status_code
        == 401
    )


def test_onboarding_email_privacy_and_public_browse(
    client: TestClient, fake_db: FakePostgresDB, monkeypatch
) -> None:
    sent_otps: list[tuple[str, str]] = []

    async def fake_send_otp(email: str, code: str, _settings) -> None:
        sent_otps.append((email, code))

    monkeypatch.setattr("api.routers.auth.send_otp_email", fake_send_otp)

    client.post("/api/auth/request-otp", json={"email": "ananya@heritageit.edu.in"})
    token = client.post(
        "/api/auth/verify-otp",
        json={"email": "ananya@heritageit.edu.in", "otp": sent_otps[0][1]},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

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

    # Public listings endpoint works WITHOUT Authorization header
    public_list = client.get("/api/listings")
    assert public_list.status_code == 200


def test_suspended_user_blocked_everywhere(
    client: TestClient, fake_db: FakePostgresDB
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
    client: TestClient, fake_db: FakePostgresDB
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
            "images": [{"storage_path": "/api/media/seller-1/img1.webp"}],
        },
    )
    assert created.status_code == 201
    listing_id = created.json()["listing"]["id"]

    # Public visitor can read listing detail without email exposure
    detail = client.get(f"/api/listings/{listing_id}")
    assert detail.status_code == 200
    assert "email" not in detail.json()["listing"]

    # Non-owner cannot edit or delete
    assert (
        client.patch(
            f"/api/listings/{listing_id}",
            headers=other_hdr,
            json={"price_inr": 10},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/listings/{listing_id}", headers=other_hdr).status_code == 403

    sold = client.post(
        f"/api/listings/{listing_id}/status",
        headers=seller_hdr,
        json={"status": "sold"},
    )
    assert sold.status_code == 200
    assert sold.json()["listing"]["status"] == "sold"


def test_idempotent_conversation_messaging_and_admin_audit(
    client: TestClient, fake_db: FakePostgresDB
) -> None:
    _seed_student(fake_db, "admin-1", "Mod", is_admin=True)
    _seed_student(fake_db, "seller-1", "Ananya")
    _seed_student(fake_db, "buyer-1", "Rohan")
    admin_hdr = {"Authorization": f"Bearer {make_token('admin-1')}"}
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-1')}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-1')}"}

    listing_id = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-hostel",
            "title": "Prestige 1.5L Kettle",
            "description": "Working",
            "price_inr": 550,
            "condition": "good",
            "images": [{"storage_path": "seller-1/kettle.webp"}],
        },
    ).json()["listing"]["id"]

    c1 = client.post("/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id})
    c2 = client.post("/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id})
    convo_id = c1.json()["conversation"]["id"]
    assert c2.json()["conversation"]["id"] == convo_id

    msg_res = client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=buyer_hdr,
        json={"body": "Is this still available?"},
    )
    assert msg_res.status_code == 201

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
        log["action"] == "VIEW_REPORTED_CHAT" for log in fake_db.admin_audit_log
    )

    assert client.post("/api/cron/housekeeping").status_code == 401
    assert (
        client.post(
            "/api/cron/housekeeping", headers={"Authorization": "Bearer cron-secret-123"}
        ).status_code
        == 200
    )
