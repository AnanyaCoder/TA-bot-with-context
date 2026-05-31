"""
Authentication helpers.

- Google OAuth2 redirect flow (google-auth-oauthlib) for production sign-in.
- Email/password registration and login.
- Dev login bypasses OAuth for local development.
"""

from __future__ import annotations

import logging
import os
import secrets

import bcrypt
import google.auth.transport.requests
import google.oauth2.id_token
from google_auth_oauthlib.flow import Flow

from core.config_loader import cfg
from store.json_store import JsonStore, _now_iso, _new_id

logger = logging.getLogger(__name__)

_GOOGLE_SCOPES = ["openid", "https://www.googleapis.com/auth/userinfo.email",
                  "https://www.googleapis.com/auth/userinfo.profile"]

# ── Google OAuth2 redirect flow ───────────────────────────────────────

def _make_flow(redirect_uri: str, state: str | None = None) -> Flow:
    client_id = os.getenv("GOOGLE_CLIENT_ID", "")
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "")
    if not client_id or not client_secret:
        raise ValueError(
            "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in .env"
        )
    client_config = {
        "web": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [redirect_uri],
        }
    }
    kwargs = {"state": state} if state else {}
    flow = Flow.from_client_config(client_config, scopes=_GOOGLE_SCOPES,
                                   redirect_uri=redirect_uri, **kwargs)
    return flow


def get_google_auth_url(redirect_uri: str) -> tuple[str, str, str | None]:
    """
    Build the Google OAuth2 authorization URL.
    Returns (auth_url, state) — store state in session to verify on callback.
    """
    state = secrets.token_urlsafe(16)
    flow = _make_flow(redirect_uri, state=state)
    auth_url, _ = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="select_account",
    )
    # Extract the code_verifier the library generated (if any) so callers can
    # persist it across the redirect and pass it back for token exchange.
    code_verifier = flow.code_verifier  # may be None if PKCE wasn't used
    return auth_url, state, code_verifier


def exchange_google_code(code: str, state: str, redirect_uri: str, code_verifier: str | None = None) -> dict:
    """
    Exchange an OAuth2 authorization code for user info.
    Returns a dict with 'email', 'name', 'picture'.
    Raises ValueError if state doesn't match or token is invalid.
    """
    flow = _make_flow(redirect_uri, state=state)
    if code_verifier:
        flow.code_verifier = code_verifier
    flow.fetch_token(code=code)
    credentials_obj = flow.credentials

    request = google.auth.transport.requests.Request()
    id_info = google.oauth2.id_token.verify_oauth2_token(
        credentials_obj.id_token, request, clock_skew_in_seconds=10
    )
    return {
        "email": id_info.get("email", ""),
        "name": id_info.get("name", id_info.get("email", "").split("@")[0]),
        "picture": id_info.get("picture"),
        "locale": id_info.get("locale"),
    }


# ── User upsert ──────────────────────────────────────────────────────

def upsert_user(store: JsonStore, user_info: dict) -> dict:
    """
    Create or update a user record from Firebase token claims.
    Grants admin if the email is in the config admin list.
    """
    email = user_info["email"]
    user = store.find_one("users", email=email)

    is_admin = email in cfg.auth.admin_emails

    if user is None:
        user = {
            "id": _new_id(),
            "email": email,
            "display_name": user_info.get("name", email.split("@")[0]),
            "avatar_url": user_info.get("picture"),
            "is_admin": is_admin,
            "created_at": _now_iso(),
            "last_login_at": _now_iso(),
            "locale": user_info.get("locale"),
        }
        store.insert("users", user)
    else:
        store.update_one(
            "users",
            user["id"],
            display_name=user_info.get("name", user.get("display_name")),
            avatar_url=user_info.get("picture", user.get("avatar_url")),
            last_login_at=_now_iso(),
            is_admin=is_admin or user.get("is_admin", False),
        )
        user = store.find_one("users", id=user["id"])

    return user


# ── Email/password registration & login ──────────────────────────────

def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))


def register_user(store: JsonStore, *, email: str, password: str, display_name: str,
                  language: str | None = None, grade: str | None = None,
                  subject_expertise: str | None = None) -> dict:
    """
    Register a new user with email/password.
    Raises ValueError if the email is already taken.
    """
    existing = store.find_one("users", email=email)
    if existing:
        raise ValueError("A user with this email already exists")

    is_admin = email in cfg.auth.admin_emails
    user = {
        "id": _new_id(),
        "email": email,
        "password_hash": _hash_password(password),
        "display_name": display_name,
        "avatar_url": None,
        "is_admin": is_admin,
        "created_at": _now_iso(),
        "last_login_at": _now_iso(),
        "locale": None,
        "language": language,
        "grade": grade,
        "subject_expertise": subject_expertise,
    }
    store.insert("users", user)
    return user


def authenticate_user(store: JsonStore, *, email: str, password: str) -> dict:
    """
    Authenticate a user by email and password.
    Raises ValueError if credentials are invalid.
    """
    user = store.find_one("users", email=email)
    if not user or not user.get("password_hash"):
        raise ValueError("Invalid email or password")
    if not _verify_password(password, user["password_hash"]):
        raise ValueError("Invalid email or password")

    store.update_one("users", user["id"], last_login_at=_now_iso())
    user["last_login_at"] = _now_iso()
    return user
