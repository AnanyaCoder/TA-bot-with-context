"""
Chat message handling via LiteLLM.
"""

from __future__ import annotations

import asyncio
import threading
import time

import litellm

from core.config_loader import cfg
from store.json_store import JsonStore, _now_iso, _new_id


def get_response(messages: list[dict], system_prompt: str) -> dict:
    """
    Send messages to the configured chat model and return the assistant reply
    along with metadata (latency, token counts, model used).
    """
    full_messages = [{"role": "system", "content": system_prompt}] + messages

    start = time.time()
    response = litellm.completion(
        model=cfg.chat.model,
        messages=full_messages,
        temperature=cfg.chat.temperature,
        max_tokens=cfg.chat.max_tokens,
        stream=False,
        **cfg.chat.litellm_kwargs(),
    )
    latency_ms = int((time.time() - start) * 1000)

    choice = response.choices[0]
    usage = response.usage

    return {
        "content": choice.message.content,
        "latency_ms": latency_ms,
        "prompt_tokens": usage.prompt_tokens if usage else 0,
        "completion_tokens": usage.completion_tokens if usage else 0,
        "total_tokens": (usage.prompt_tokens + usage.completion_tokens) if usage else 0,
        "model": response.model,
        "finish_reason": choice.finish_reason,
    }


def get_response_stream(messages: list[dict], system_prompt: str):
    """
    Yield content chunks from the configured chat model (streaming mode).
    Returns a generator of string chunks.
    """
    full_messages = [{"role": "system", "content": system_prompt}] + messages

    response = litellm.completion(
        model=cfg.chat.model,
        messages=full_messages,
        temperature=cfg.chat.temperature,
        max_tokens=cfg.chat.max_tokens,
        stream=True,
        **cfg.chat.litellm_kwargs(),
    )

    for chunk in response:
        delta = chunk.choices[0].delta
        if delta and delta.content:
            yield delta.content


async def get_response_stream_async(messages: list[dict], system_prompt: str):
    """
    Async generator that yields content chunks without blocking the event loop.
    Runs the synchronous litellm stream in a background thread and bridges
    chunks back to the async context via a queue.
    """
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def _produce():
        try:
            for chunk in get_response_stream(messages, system_prompt):
                loop.call_soon_threadsafe(queue.put_nowait, chunk)
        except Exception as exc:
            loop.call_soon_threadsafe(queue.put_nowait, exc)
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    threading.Thread(target=_produce, daemon=True).start()

    while True:
        item = await queue.get()
        if item is None:
            break
        if isinstance(item, Exception):
            raise item
        yield item


def create_session(store: JsonStore, user_id: str, prompt_version_id: str) -> dict:
    """Create a new chat session."""
    session = {
        "id": _new_id(),
        "user_id": user_id,
        "prompt_version_id": prompt_version_id,
        "started_at": _now_iso(),
        "ended_at": None,
        "message_count": 0,
        "language_detected": None,
    }
    store.insert("sessions", session)
    return session


def end_session(store: JsonStore, session_id: str) -> None:
    """Mark a chat session as ended. Delete if no messages."""
    session = store.find_one("sessions", id=session_id)
    if session and (session.get("message_count") or 0) == 0:
        # Delete empty sessions
        store.delete("sessions", session_id)
    else:
        # Save sessions with messages
        store.update_one("sessions", session_id, ended_at=_now_iso())


def save_message(
    store: JsonStore,
    session_id: str,
    role: str,
    content: str,
    latency_ms: int | None = None,
    token_count: int | None = None,
    audio_path: str | None = None,
    metadata: dict | None = None,
) -> dict:
    """Persist a chat message and update the session's message count."""
    session = store.find_one("sessions", id=session_id)
    if not session:
        raise ValueError(f"Cannot save message for unknown session: {session_id}")

    msg = {
        "id": _new_id(),
        "user_id": session["user_id"],
        "session_id": session_id,
        "role": role,
        "content": content,
        "audio_path": audio_path,
        "created_at": _now_iso(),
        "latency_ms": latency_ms,
        "token_count": token_count,
        "metadata": metadata,
    }
    store.insert("messages", msg)

    # Update session message count
    store.update_one(
        "sessions",
        session_id,
        message_count=(session.get("message_count") or 0) + 1,
    )

    return msg


def get_session_messages(store: JsonStore, session_id: str) -> list[dict]:
    """Return all messages for a session as dicts (for LLM context)."""
    messages = store.find("messages", sort_by="created_at", session_id=session_id)
    return [{"role": m["role"], "content": m["content"]} for m in messages]
