"""
TA-bot with Context — FastAPI backend entry point.
"""

from __future__ import annotations

import logging
import os

from dotenv import load_dotenv

load_dotenv()

import litellm

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from core.config_loader import cfg
from routes.auth import router as auth_router
from routes.chat import router as chat_router
from routes.feedback import router as feedback_router
from routes.curriculum import router as curriculum_router
from routes.admin import router as admin_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
for _noisy in ("httpx", "httpcore", "urllib3", "asyncio", "multipart", "litellm", "openai", "LiteLLM"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)

litellm.set_verbose = False
litellm.suppress_debug_info = True

app = FastAPI(title=cfg.ui.app_title, version="1.0.0")

frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_url, "http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(feedback_router)
app.include_router(curriculum_router)
app.include_router(admin_router)


@app.get("/api/config")
async def get_public_config():
    return {
        "app_title": cfg.ui.app_title,
        "features": {
            "voice_input": cfg.features.voice_input,
            "voice_output": cfg.features.voice_output,
            "dev_login": cfg.features.dev_login,
        },
        "voice_languages": cfg.ui.voice_languages,
        "max_messages_per_session": cfg.ui.max_messages_per_session,
        "auth_method": cfg.auth.method,
        "google_oauth_configured": bool(
            os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET")
        ),
    }


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}
