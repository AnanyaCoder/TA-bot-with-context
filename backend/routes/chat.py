"""
Chat routes — session management and message sending with SSE streaming.
Sessions are curriculum-anchored: board/grade/subject/book/chapter are
stored at session creation and the system prompt is built with chapter text.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from core.config_loader import cfg
from core.chat import (
    get_response_stream_async,
    save_message,
    get_session_messages,
)
from core.prompt_builder import build_system_prompt
from core.voice import save_audio_file, transcribe_audio
from middleware import get_current_user
from store import store
from store.json_store import _new_id, _now_iso

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/chat", tags=["chat"])


class CreateSessionRequest(BaseModel):
    board: str
    grade: str
    subject: str
    book: str
    chapter: str
    class_size: Optional[int] = None
    period_minutes: Optional[int] = None
    medium_of_instruction: Optional[str] = None


class SendMessageRequest(BaseModel):
    session_id: str
    content: str
    audio_path: Optional[str] = None
    language: Optional[str] = None


@router.post("/sessions")
async def create_chat_session(req: CreateSessionRequest, user: dict = Depends(get_current_user)):
    system_prompt = build_system_prompt(
        board=req.board,
        grade=req.grade,
        subject=req.subject,
        book=req.book,
        chapter=req.chapter,
        class_size=req.class_size,
        period_minutes=req.period_minutes,
        medium_of_instruction=req.medium_of_instruction,
    )
    session = {
        "id": _new_id(),
        "user_id": user["id"],
        "started_at": _now_iso(),
        "ended_at": None,
        "message_count": 0,
        "board": req.board,
        "grade": req.grade,
        "subject": req.subject,
        "book": req.book,
        "chapter": req.chapter,
        "class_size": req.class_size,
        "period_minutes": req.period_minutes,
        "medium_of_instruction": req.medium_of_instruction,
        "system_prompt": system_prompt,
    }
    store.insert("sessions", session)
    logger.info("Session created: %s user=%s chapter=%s/%s/%s/%s/%s",
                session["id"], user["id"], req.board, req.grade, req.subject, req.book, req.chapter)
    return {k: v for k, v in session.items() if k != "system_prompt"}


@router.get("/sessions")
async def list_sessions(user: dict = Depends(get_current_user)):
    sessions = store.find("sessions", sort_by="started_at", reverse=True, user_id=user["id"])
    return [
        {k: v for k, v in s.items() if k != "system_prompt"}
        for s in sessions
        if (s.get("message_count") or 0) > 0
    ]


@router.get("/sessions/{session_id}/messages")
async def get_messages(session_id: str, user: dict = Depends(get_current_user)):
    session = store.find_one("sessions", id=session_id)
    if not session or session["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Session not found")
    return get_session_messages(store, session_id)


@router.post("/sessions/{session_id}/end")
async def end_chat_session(session_id: str, user: dict = Depends(get_current_user)):
    session = store.find_one("sessions", id=session_id)
    if not session or session["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Session not found")
    store.update_one("sessions", session_id, ended_at=_now_iso())
    return {"status": "ok"}


@router.post("/send")
async def send_message(req: SendMessageRequest, user: dict = Depends(get_current_user)):
    session = store.find_one("sessions", id=req.session_id)
    if not session or session["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Session not found")

    system_prompt = session.get("system_prompt", "You are a helpful teaching assistant.")
    user_metadata = {"language": req.language} if req.language else None
    save_message(store, req.session_id, "user", req.content,
                 audio_path=req.audio_path, metadata=user_metadata)

    messages = get_session_messages(store, req.session_id)

    async def event_stream():
        full_content = []
        start = time.time()
        try:
            async for chunk in get_response_stream_async(messages, system_prompt):
                full_content.append(chunk)
                yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"

            latency_ms = int((time.time() - start) * 1000)
            assistant_content = "".join(full_content)
            save_message(
                store, req.session_id, "assistant", assistant_content,
                latency_ms=latency_ms,
                metadata={"model": cfg.chat.model, "streamed": True},
            )
            yield f"data: {json.dumps({'type': 'done', 'content': assistant_content, 'latency_ms': latency_ms})}\n\n"
        except Exception as e:
            logger.error("Stream error session=%s: %s", req.session_id, e, exc_info=True)
            error_content = f"Sorry, I encountered an error: {e}"
            save_message(store, req.session_id, "assistant", error_content, metadata={"error": str(e)})
            yield f"data: {json.dumps({'type': 'error', 'content': error_content})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.post("/voice/transcribe")
async def transcribe_voice(
    audio: UploadFile = File(...),
    session_id: str = Form(...),
    language: str = Form("English"),
    user: dict = Depends(get_current_user),
):
    audio_bytes = await audio.read()
    path = save_audio_file(audio_bytes, user["id"], session_id, role="user")
    try:
        transcript = transcribe_audio(path, language=language)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")
    return {"transcript": transcript, "audio_path": path}
