"""Settings read from the environment (and from .env in the project root)."""

import os
from pathlib import Path

from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

ALLOWED_JWT_ALGORITHMS = {"HS256", "HS384", "HS512"}
MIN_SECRET_KEY_LENGTH = 32
# Fragments of the placeholder values that ship in templates and tutorials,
# compared with everything but letters and digits stripped out.
WEAK_SECRET_MARKERS = (
    "yoursecret",
    "yoursupersecret",
    "supersecretkey",
    "secretkeyhere",
    "changethis",
    "changeinproduction",
    "changeme",
    "replaceme",
    "fallbacksecret",
)
SECRET_KEY_HINT = (
    'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))" '
    "and put it in .env as SECRET_KEY=..."
)


def validate_secret_key(value: str | None) -> str:
    """Return the key, or raise if it is missing, short or a known placeholder."""
    key = (value or "").strip()
    if not key:
        raise RuntimeError(f"SECRET_KEY is not set. {SECRET_KEY_HINT}")
    if len(key) < MIN_SECRET_KEY_LENGTH:
        raise RuntimeError(
            f"SECRET_KEY must be at least {MIN_SECRET_KEY_LENGTH} characters long. {SECRET_KEY_HINT}"
        )
    normalized = "".join(char for char in key.lower() if char.isalnum())
    if any(marker in normalized for marker in WEAK_SECRET_MARKERS):
        raise RuntimeError(f"SECRET_KEY is still a placeholder value. {SECRET_KEY_HINT}")
    return key


def validate_algorithm(value: str | None) -> str:
    algorithm = (value or "HS256").strip().upper()
    if algorithm not in ALLOWED_JWT_ALGORITHMS:
        raise RuntimeError(f"ALGORITHM must be one of {sorted(ALLOWED_JWT_ALGORITHMS)}")
    return algorithm


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_list(name: str) -> list[str]:
    raw = os.getenv(name, "")
    return [item.strip() for item in raw.split(",") if item.strip()]


SECRET_KEY = validate_secret_key(os.getenv("SECRET_KEY"))
ALGORITHM = validate_algorithm(os.getenv("ALGORITHM"))
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

# Demo accounts (with public passwords) and demo courses. Keep it off in production.
SEED_DEMO_DATA = _env_bool("SEED_DEMO_DATA", default=False)

# The SPA is served by this same app, so no cross-origin access is needed by default.
CORS_ORIGINS = _env_list("CORS_ORIGINS")

# Failed logins allowed per (IP, email) and per IP within the window.
LOGIN_MAX_ATTEMPTS = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
LOGIN_MAX_ATTEMPTS_PER_IP = int(os.getenv("LOGIN_MAX_ATTEMPTS_PER_IP", "20"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "900"))
