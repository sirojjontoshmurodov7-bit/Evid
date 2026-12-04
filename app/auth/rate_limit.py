"""In-memory limit on failed logins.

State lives in this process only: it resets on restart and is not shared
between several workers. Behind a reverse proxy, request.client.host is the
proxy's address, so run uvicorn with --proxy-headers there.
"""

import math
import time
from collections import deque
from threading import Lock

from app.config import LOGIN_MAX_ATTEMPTS, LOGIN_MAX_ATTEMPTS_PER_IP, LOGIN_WINDOW_SECONDS


class LoginRateLimiter:
    def __init__(self, max_per_account: int, max_per_ip: int, window_seconds: int):
        self.max_per_account = max_per_account
        self.max_per_ip = max_per_ip
        self.window_seconds = window_seconds
        self._failures: dict[str, deque[float]] = {}
        self._lock = Lock()

    @staticmethod
    def _keys(ip: str, email: str) -> tuple[str, str]:
        return f"acct:{ip}:{email.strip().lower()}", f"ip:{ip}"

    def _recent(self, key: str, now: float) -> deque[float]:
        attempts = self._failures.get(key)
        if attempts is None:
            return deque()
        while attempts and now - attempts[0] >= self.window_seconds:
            attempts.popleft()
        if not attempts:
            del self._failures[key]
        return attempts

    def retry_after(self, ip: str, email: str) -> int | None:
        """Seconds until another attempt is allowed, or None if allowed now."""
        now = time.monotonic()
        account_key, ip_key = self._keys(ip, email)
        waits = []
        with self._lock:
            for key, limit in ((account_key, self.max_per_account), (ip_key, self.max_per_ip)):
                attempts = self._recent(key, now)
                if len(attempts) >= limit:
                    waits.append(attempts[0] + self.window_seconds - now)
        if not waits:
            return None
        return max(1, math.ceil(max(waits)))

    def register_failure(self, ip: str, email: str) -> None:
        now = time.monotonic()
        with self._lock:
            for key in self._keys(ip, email):
                self._failures.setdefault(key, deque()).append(now)

    def register_success(self, ip: str, email: str) -> None:
        account_key, _ = self._keys(ip, email)
        with self._lock:
            self._failures.pop(account_key, None)

    def reset(self) -> None:
        with self._lock:
            self._failures.clear()


login_rate_limiter = LoginRateLimiter(
    max_per_account=LOGIN_MAX_ATTEMPTS,
    max_per_ip=LOGIN_MAX_ATTEMPTS_PER_IP,
    window_seconds=LOGIN_WINDOW_SECONDS,
)
