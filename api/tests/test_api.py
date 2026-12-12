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


def test_local_and_cloudflare_r2_image_storage(
    client: TestClient, fake_db: FakePostgresDB, monkeypatch
) -> None:
    _seed_student(fake_db, "seller-img", "Priya")
    hdr = {"Authorization": f"Bearer {make_token('seller-img')}"}

    # 1. Local storage upload & retrieval
    up = client.post(
        "/api/uploads/listing-image",
        headers=hdr,
        files={
            "full": ("photo.webp", b"fake-webp-bytes", "image/webp"),
            "thumb": ("thumb.webp", b"fake-thumb-bytes", "image/webp"),
        },
    )
    assert up.status_code == 200
    paths = up.json()
    assert paths["storage_path"].startswith("/api/media/seller-img/")
    assert paths["thumb_path"].startswith("/api/media/seller-img/")

    fetched = client.get(paths["storage_path"])
    assert fetched.status_code == 200
    assert fetched.content == b"fake-webp-bytes"

    # Reject disallowed MIME types
    bad_mime = client.post(
        "/api/uploads/listing-image",
        headers=hdr,
        files={"full": ("bad.pdf", b"%PDF", "application/pdf")},
    )
    assert bad_mime.status_code == 400

    # 2. Cloudflare R2 backend upload & R2 public CDN path validation
    from api.core.config import Settings, get_settings
    from api.core.storage import R2StorageBackend
    from api.index import app

    put_calls: list[dict] = []

    class FakeS3Client:
        def put_object(self, **kwargs) -> None:
            put_calls.append(kwargs)

    monkeypatch.setattr("api.core.storage.boto3.client", lambda *a, **kw: FakeS3Client())
    r2_settings = Settings(
        _env_file=None,
        database_url="postgresql://fake/fake",
        jwt_secret="test-super-secret-jwt-key-at-least-32-chars",
        allowed_email_domains="heritageit.edu.in",
        storage_backend="r2",
        r2_account_id="acct-123",
        r2_access_key_id="key-123",
        r2_secret_access_key="sec-123",
        r2_bucket_name="unitrade-media",
        r2_public_base_url="https://media.unitrade.in",
    )
    app.dependency_overrides[get_settings] = lambda: r2_settings

    r2_up = client.post(
        "/api/uploads/listing-image",
        headers=hdr,
        files={"full": ("cycle.webp", b"r2-bytes", "image/webp")},
    )
    assert r2_up.status_code == 200
    r2_url = r2_up.json()["storage_path"]
    assert r2_url.startswith("https://media.unitrade.in/seller-img/")
    assert len(put_calls) == 1
    assert put_calls[0]["Bucket"] == "unitrade-media"

    # R2 URL accepted on listing create; arbitrary external URL rejected
    ok_listing = client.post(
        "/api/listings",
        headers=hdr,
        json={
            "category_id": "cat-ed",
            "title": "Hero Cycle 26T",
            "description": "Clean",
            "price_inr": 3000,
            "condition": "good",
            "images": [{"storage_path": r2_url}],
        },
    )
    assert ok_listing.status_code == 201

    bad_listing = client.post(
        "/api/listings",
        headers=hdr,
        json={
            "category_id": "cat-ed",
            "title": "Spoofed URL",
            "description": "Test",
            "price_inr": 500,
            "condition": "good",
            "images": [{"storage_path": "https://evil.example.com/seller-img/x.webp"}],
        },
    )
    assert bad_listing.status_code == 400
    assert isinstance(R2StorageBackend(r2_settings), R2StorageBackend)


def test_dev_login_no_otp_and_disabled_in_prod(
    client: TestClient, fake_db: FakePostgresDB
) -> None:
    from api.core.config import Settings, get_settings
    from api.index import app

    # 1. Disabled by default (production safety)
    assert client.get("/api/auth/config").json()["dev_login_enabled"] is False
    disabled_res = client.post(
        "/api/auth/dev-login",
        json={"email": "dev.student@heritageit.edu.in", "password": "unitrade-dev"},
    )
    assert disabled_res.status_code == 403

    # 2. Enabled in local dev -> issues JWT without sending any OTP
    dev_settings = Settings(
        _env_file=None,
        database_url="postgresql://fake/fake",
        jwt_secret="test-super-secret-jwt-key-at-least-32-chars",
        allowed_email_domains="heritageit.edu.in",
        allow_dev_login=True,
        dev_login_password="unitrade-dev",
    )
    app.dependency_overrides[get_settings] = lambda: dev_settings

    assert client.get("/api/auth/config").json()["dev_login_enabled"] is True

    wrong_pw = client.post(
        "/api/auth/dev-login",
        json={"email": "dev.student@heritageit.edu.in", "password": "wrong"},
    )
    assert wrong_pw.status_code == 401

    ok = client.post(
        "/api/auth/dev-login",
        json={
            "email": "dev.admin@heritageit.edu.in",
            "password": "unitrade-dev",
            "is_admin": True,
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert "access_token" in body
    assert "refresh_token" in body
    assert fake_db.users[-1]["is_admin"] is True
    assert len(fake_db.otp_codes) == 0


def test_realtime_websocket_inbox_pushes_messages(
    client: TestClient, fake_db: FakePostgresDB
) -> None:
    _seed_student(fake_db, "seller-ws", "Seller")
    _seed_student(fake_db, "buyer-ws", "Buyer")
    seller_tok = make_token("seller-ws")
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-ws')}"}
    seller_hdr = {"Authorization": f"Bearer {seller_tok}"}

    listing_id = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Realtime Test Kit",
            "description": "Test",
            "price_inr": 350,
            "condition": "good",
            "images": [{"storage_path": "seller-ws/item.webp"}],
        },
    ).json()["listing"]["id"]

    convo_id = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    ).json()["conversation"]["id"]

    with client.websocket_connect(f"/api/ws/inbox?token={seller_tok}") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"type": "pong"}

        res = client.post(
            f"/api/conversations/{convo_id}/messages",
            headers=buyer_hdr,
            json={"body": "Hello in realtime!"},
        )
        assert res.status_code == 201
        event = ws.receive_json()
        assert event["type"] == "message.created"
        assert event["conversation_id"] == convo_id
        assert event["message"]["body"] == "Hello in realtime!"


def test_brevo_email_sent_after_more_than_3_pending_messages_with_cooldown(
    client: TestClient, fake_db: FakePostgresDB, monkeypatch
) -> None:
    sent_alerts: list[tuple[str, int, str]] = []

    async def fake_send_pending(
        email: str, unread_count: int, inbox_url: str, _settings
    ) -> None:
        sent_alerts.append((email, unread_count, inbox_url))

    monkeypatch.setattr(
        "api.routers.conversations.send_pending_messages_email", fake_send_pending
    )

    _seed_student(fake_db, "seller-alert", "Aarav")
    _seed_student(fake_db, "buyer-alert", "Meera")
    seller_hdr = {"Authorization": f"Bearer {make_token('seller-alert')}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-alert')}"}

    listing_id = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Engineering Drawing Kit",
            "description": "Complete set",
            "price_inr": 450,
            "condition": "good",
            "images": [{"storage_path": "seller-alert/kit.webp"}],
        },
    ).json()["listing"]["id"]

    convo_id = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    ).json()["conversation"]["id"]

    # First 3 unread messages should NOT trigger a Brevo email
    for i in range(1, 4):
        res = client.post(
            f"/api/conversations/{convo_id}/messages",
            headers=buyer_hdr,
            json={"body": f"Message {i}"},
        )
        assert res.status_code == 201
    assert sent_alerts == []

    # 4th unread message (> 3) while seller is offline triggers exactly 1 Brevo email
    res4 = client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=buyer_hdr,
        json={"body": "Message 4"},
    )
    assert res4.status_code == 201
    assert len(sent_alerts) == 1
    assert sent_alerts[0][0] == "seller-alert@heritageit.edu.in"
    assert sent_alerts[0][1] == 4
    assert sent_alerts[0][2].endswith("/inbox")

    # 5th unread message within cooldown should NOT send another email
    res5 = client.post(
        f"/api/conversations/{convo_id}/messages",
        headers=buyer_hdr,
        json={"body": "Message 5"},
    )
    assert res5.status_code == 201
    assert len(sent_alerts) == 1


def test_no_pending_message_email_when_recipient_online_on_websocket(
    client: TestClient, fake_db: FakePostgresDB, monkeypatch
) -> None:
    sent_alerts: list[tuple[str, int]] = []

    async def fake_send_pending(
        email: str, unread_count: int, _inbox_url: str, _settings
    ) -> None:
        sent_alerts.append((email, unread_count))

    monkeypatch.setattr(
        "api.routers.conversations.send_pending_messages_email", fake_send_pending
    )

    _seed_student(fake_db, "seller-on", "Seller")
    _seed_student(fake_db, "buyer-on", "Buyer")
    seller_tok = make_token("seller-on")
    seller_hdr = {"Authorization": f"Bearer {seller_tok}"}
    buyer_hdr = {"Authorization": f"Bearer {make_token('buyer-on')}"}

    listing_id = client.post(
        "/api/listings",
        headers=seller_hdr,
        json={
            "category_id": "cat-ed",
            "title": "Casio Calculator",
            "description": "Clean",
            "price_inr": 750,
            "condition": "like_new",
            "images": [{"storage_path": "seller-on/calc.webp"}],
        },
    ).json()["listing"]["id"]

    convo_id = client.post(
        "/api/conversations", headers=buyer_hdr, json={"listing_id": listing_id}
    ).json()["conversation"]["id"]

    with client.websocket_connect(f"/api/ws/inbox?token={seller_tok}"):
        for i in range(1, 6):
            res = client.post(
                f"/api/conversations/{convo_id}/messages",
                headers=buyer_hdr,
                json={"body": f"Online ping {i}"},
            )
            assert res.status_code == 201

    assert sent_alerts == []


