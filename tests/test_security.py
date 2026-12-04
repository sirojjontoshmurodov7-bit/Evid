from datetime import datetime, timedelta, timezone

import pytest
from jose import jwt

from app.config import SECRET_KEY, validate_secret_key
from app.routers import admin as admin_router


# --- 1. Secret key and tokens -------------------------------------------------

@pytest.mark.parametrize(
    "weak_key",
    [
        None,
        "",
        "short-key",
        "your-super-secret-key-change-this-in-production-min-32-chars",
        "fallback-secret-key-change-in-production",
        "your_secret_key_here_please_0123456789",
    ],
)
def test_weak_secret_keys_are_refused(weak_key):
    with pytest.raises(RuntimeError):
        validate_secret_key(weak_key)


def test_random_secret_key_is_accepted():
    key = "Qm9vbGVhbnMtYXJlLWZ1bi0xMjM0NTY3ODkwLXJhbmRvbS1rZXk"
    assert validate_secret_key(key) == key


def test_token_without_expiry_is_rejected(client):
    token = jwt.encode({"sub": "1", "role": "admin"}, SECRET_KEY, algorithm="HS256")
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_token_signed_with_another_key_is_rejected(client):
    expires = datetime.now(timezone.utc) + timedelta(minutes=5)
    token = jwt.encode({"sub": "1", "exp": expires}, "some-other-key-" + "x" * 40, algorithm="HS256")
    response = client.get("/api/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_valid_token_still_works(client, student_headers):
    response = client.get("/api/auth/me", headers=student_headers)
    assert response.status_code == 200
    assert response.json()["email"] == "demo@evid.uz"


def test_students_cannot_use_admin_api(client, student_headers):
    assert client.get("/api/admin/users", headers=student_headers).status_code == 403


# --- 2. Path traversal through video_url ---------------------------------------

@pytest.mark.parametrize(
    "bad_url",
    [
        "/uploads/videos/../../main.py",
        "/uploads/videos/..\\..\\main.py",
        "/uploads/videos/sub/clip.mp4",
        "/app/main.py",
        "javascript:alert(1)",
        "file:///C:/Windows/win.ini",
    ],
)
def test_admin_cannot_store_unsafe_video_url(client, admin_headers, bad_url):
    response = client.post(
        "/api/admin/videos",
        headers=admin_headers,
        json={"course_id": 1, "title": "Unsafe link", "video_url": bad_url},
    )
    assert response.status_code == 422


def test_admin_can_store_web_and_uploaded_urls(client, admin_headers):
    for url in ("https://example.com/lesson.mp4", "/uploads/videos/0a1b2c3d.mp4"):
        response = client.post(
            "/api/admin/videos",
            headers=admin_headers,
            json={"course_id": 1, "title": "Good link", "video_url": url},
        )
        assert response.status_code == 201, response.text
        client.delete(f"/api/admin/videos/{response.json()['id']}", headers=admin_headers)


def test_file_removal_never_leaves_upload_dir(tmp_path, monkeypatch):
    upload_dir = tmp_path / "uploads" / "videos"
    upload_dir.mkdir(parents=True)
    monkeypatch.setattr(admin_router, "UPLOAD_DIR", upload_dir)

    outside = tmp_path / "canary.txt"
    outside.write_text("keep me")
    for url in ("/uploads/videos/../../canary.txt", "/uploads/videos/..\\..\\canary.txt"):
        admin_router._delete_uploaded_file(url)
    assert outside.exists()

    stored = upload_dir / "abc123.mp4"
    stored.write_bytes(b"video")
    admin_router._delete_uploaded_file("/uploads/videos/abc123.mp4")
    assert not stored.exists()


# --- 3. Locked lessons ----------------------------------------------------------

def _course_videos(client, headers=None):
    response = client.get("/api/courses/1", headers=headers or {})
    assert response.status_code == 200
    return response.json()["videos"]


def test_anonymous_gets_only_preview_links(client):
    videos = _course_videos(client)
    assert any(video["is_preview"] for video in videos)
    assert any(not video["is_preview"] for video in videos)
    for video in videos:
        if video["is_preview"]:
            assert video["video_url"] and not video["locked"]
        else:
            assert video["video_url"] is None and video["locked"]


def test_logged_in_user_gets_all_links(client, student_headers):
    for video in _course_videos(client, student_headers):
        assert video["video_url"] and not video["locked"]


def test_video_endpoints_hide_locked_links_too(client):
    locked_id = next(video["id"] for video in _course_videos(client) if not video["is_preview"])
    assert client.get(f"/api/videos/{locked_id}").json()["video_url"] is None
    by_course = client.get("/api/videos/course/1").json()
    assert all(video["video_url"] is None for video in by_course if not video["is_preview"])


def test_invalid_token_is_treated_as_anonymous(client):
    videos = _course_videos(client, {"Authorization": "Bearer not-a-token"})
    assert all(video["video_url"] is None for video in videos if not video["is_preview"])


# --- 4. Login rate limit --------------------------------------------------------

def test_login_is_blocked_after_repeated_failures(client):
    for _ in range(5):
        response = client.post("/api/auth/login", json={"email": "admin@evid.uz", "password": "wrong-pass"})
        assert response.status_code == 401

    blocked = client.post("/api/auth/login", json={"email": "admin@evid.uz", "password": "wrong-pass"})
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0

    # Even the right password waits until the window passes.
    correct = client.post("/api/auth/login", json={"email": "admin@evid.uz", "password": "admin12345"})
    assert correct.status_code == 429


def test_other_accounts_are_not_blocked_by_one_account(client):
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "admin@evid.uz", "password": "wrong-pass"})
    ok = client.post("/api/auth/login", json={"email": "demo@evid.uz", "password": "demo12345"})
    assert ok.status_code == 200


def test_ip_is_blocked_after_spraying_many_accounts(client):
    for index in range(20):
        client.post("/api/auth/login", json={"email": f"user{index}@evid.uz", "password": "wrong-pass"})
    blocked = client.post("/api/auth/login", json={"email": "demo@evid.uz", "password": "demo12345"})
    assert blocked.status_code == 429


# --- 5. CORS and demo flag -------------------------------------------------------

def test_cors_is_closed_to_other_origins(client):
    response = client.options(
        "/api/auth/me",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_meta_reports_demo_mode(client):
    assert client.get("/api/meta").json() == {"demo_mode": True}
