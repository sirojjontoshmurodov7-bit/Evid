import os
import tempfile
from pathlib import Path

import pytest

# Settings are read when app modules are imported, so set them first.
# Real environment variables win over .env, keeping the developer's files untouched.
_TMP_DIR = Path(tempfile.mkdtemp(prefix="evid-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TMP_DIR / 'test.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-only-key-0123456789abcdefghijklmnopqrstuvwxyz"
os.environ["ALGORITHM"] = "HS256"
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["CORS_ORIGINS"] = ""
os.environ["LOGIN_MAX_ATTEMPTS"] = "5"
os.environ["LOGIN_MAX_ATTEMPTS_PER_IP"] = "20"
os.environ["LOGIN_WINDOW_SECONDS"] = "900"

from fastapi.testclient import TestClient  # noqa: E402

from app.auth.rate_limit import login_rate_limiter  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def _reset_login_limiter():
    login_rate_limiter.reset()
    yield
    login_rate_limiter.reset()


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def student_headers(client):
    return _login(client, "demo@evid.uz", "demo12345")


@pytest.fixture
def admin_headers(client):
    return _login(client, "admin@evid.uz", "admin12345")
