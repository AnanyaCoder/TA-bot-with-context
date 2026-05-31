"""
Authentication routes — email/password and Google OAuth2.
"""

from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from core.config_loader import cfg
from core.auth import get_google_auth_url, exchange_google_code, upsert_user, register_user, authenticate_user
from middleware import create_token, get_current_user
from store import store

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])


def _safe_user(user: dict) -> dict:
    return {k: v for k, v in user.items() if k != "password_hash"}


_OAUTH_STATE_TTL = 600
_OAUTH_STATE_FILE = Path(cfg.storage.versioned_store_dir) / "_oauth_states.json"


def _load_states() -> dict:
    try:
        return json.loads(_OAUTH_STATE_FILE.read_text())
    except Exception:
        return {}


def _save_states(states: dict) -> None:
    _OAUTH_STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    _OAUTH_STATE_FILE.write_text(json.dumps(states))


def _register_oauth_state(state: str, code_verifier: str | None) -> None:
    states = _load_states()
    now = time.time()
    states = {k: v for k, v in states.items() if isinstance(v, dict) and v["expiry"] > now}
    states[state] = {"expiry": now + _OAUTH_STATE_TTL, "code_verifier": code_verifier}
    _save_states(states)


def _consume_oauth_state(state: str) -> tuple[bool, str | None]:
    states = _load_states()
    entry = states.pop(state, None)
    if entry is None or time.time() >= entry["expiry"]:
        return False, None
    _save_states(states)
    return True, entry.get("code_verifier")


class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str
    school: Optional[str] = None
    language: Optional[str] = None


class EmailLoginRequest(BaseModel):
    email: str
    password: str


class DevLoginRequest(BaseModel):
    email: str = "dev@localhost"
    name: str = "Dev User"


@router.get("/google")
async def google_auth_start():
    redirect_uri = os.getenv("OAUTH_REDIRECT_URI", "http://localhost:8231/api/auth/google/callback")
    try:
        auth_url, state, code_verifier = get_google_auth_url(redirect_uri)
        _register_oauth_state(state, code_verifier)
        return {"auth_url": auth_url}
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/google/callback")
async def google_auth_callback(code: str = "", state: str = ""):
    if not code:
        raise HTTPException(status_code=400, detail="Missing authorization code")
    valid, code_verifier = _consume_oauth_state(state)
    if not valid:
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state")
    redirect_uri = os.getenv("OAUTH_REDIRECT_URI", "http://localhost:8231/api/auth/google/callback")
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
    try:
        user_info = exchange_google_code(code, state, redirect_uri, code_verifier)
        user = upsert_user(store, user_info)
        token = create_token(user)
        return RedirectResponse(url=f"{frontend_url}/auth/callback?token={token}")
    except Exception as e:
        logger.error("Google OAuth exchange failed: %s", e)
        return RedirectResponse(url=f"{frontend_url}/auth/callback?error={str(e)}")


@router.post("/register")
async def email_register(req: RegisterRequest):
    if cfg.auth.method != "email_password":
        raise HTTPException(status_code=403, detail="Email/password registration is disabled")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    try:
        user = register_user(
            store,
            email=req.email,
            password=req.password,
            display_name=req.name,
            language=req.language,
        )
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    token = create_token(user)
    return {"token": token, "user": _safe_user(user)}


@router.post("/login")
async def email_login(req: EmailLoginRequest):
    if cfg.auth.method != "email_password":
        raise HTTPException(status_code=403, detail="Email/password login is disabled")
    try:
        user = authenticate_user(store, email=req.email, password=req.password)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user)
    return {"token": token, "user": _safe_user(user)}


@router.post("/dev-login")
async def dev_login(req: DevLoginRequest):
    if not cfg.features.dev_login:
        raise HTTPException(status_code=403, detail="Dev login is disabled")
    user_info = {"email": req.email, "name": req.name, "picture": None, "locale": "en"}
    user = upsert_user(store, user_info)
    token = create_token(user)
    return {"token": token, "user": user}


@router.get("/me")
async def get_me(user: dict = Depends(get_current_user)):
    return user
