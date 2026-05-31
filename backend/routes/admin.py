"""
Admin routes — users, sessions, feedback analytics, data export.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from core.chat import get_session_messages
from middleware import get_admin_user
from store import store

from fastapi import Depends

router = APIRouter(prefix="/api/admin", tags=["admin"])

RUBRIC_FIELDS = [
    "a1_structure",
    "b1_curriculum_grounding", "b2_content_accuracy",
    "c1_inquiry_active_learning", "c2_formative_assessment", "c3_inclusion_differentiation",
    "d1_cultural_contextual", "d2_time_classroom_fit",
    "e1_clarity_adaptability",
]


@router.get("/users")
async def list_users(user: dict = Depends(get_admin_user)):
    users = store.find("users", sort_by="created_at", reverse=True)
    result = []
    for u in users:
        session_count = store.count("sessions", user_id=u["id"])
        feedback_count = store.count("feedback", user_id=u["id"])
        result.append({
            **{k: v for k, v in u.items() if k != "password_hash"},
            "session_count": session_count,
            "feedback_count": feedback_count,
        })
    return result


@router.get("/users/{user_id}")
async def get_user_detail(user_id: str, user: dict = Depends(get_admin_user)):
    target = store.find_one("users", id=user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    sessions = store.find("sessions", sort_by="started_at", reverse=True, user_id=user_id)
    feedbacks = store.find("feedback", sort_by="submitted_at", reverse=True, user_id=user_id)

    # Strip system_prompt from sessions (too large)
    clean_sessions = [{k: v for k, v in s.items() if k != "system_prompt"} for s in sessions]

    return {
        "user": {k: v for k, v in target.items() if k != "password_hash"},
        "sessions": clean_sessions,
        "feedbacks": feedbacks,
    }


@router.get("/users/{user_id}/sessions/{session_id}/messages")
async def get_session_messages_admin(user_id: str, session_id: str, user: dict = Depends(get_admin_user)):
    return get_session_messages(store, session_id)


@router.get("/analytics")
async def get_analytics(user: dict = Depends(get_admin_user)):
    feedbacks = store.find("feedback")
    if not feedbacks:
        return {"total_feedback": 0, "avg_rubric_total": None, "avg_by_dimension": {}, "avg_holistic": None, "band_distribution": {}}

    total = len(feedbacks)
    rubric_sums = {f: 0 for f in RUBRIC_FIELDS}
    rubric_total_sum = 0
    holistic_sum = 0

    bands = {"Excellent (23-27)": 0, "Good (16-22)": 0, "Acceptable (9-15)": 0, "Poor (0-8)": 0}

    for fb in feedbacks:
        rt = fb.get("rubric_total") or 0
        rubric_total_sum += rt
        holistic_sum += fb.get("h1_overall_impression") or 0
        for f in RUBRIC_FIELDS:
            rubric_sums[f] += fb.get(f) or 0
        if rt >= 23: bands["Excellent (23-27)"] += 1
        elif rt >= 16: bands["Good (16-22)"] += 1
        elif rt >= 9: bands["Acceptable (9-15)"] += 1
        else: bands["Poor (0-8)"] += 1

    return {
        "total_feedback": total,
        "avg_rubric_total": round(rubric_total_sum / total, 1),
        "avg_holistic": round(holistic_sum / total, 1),
        "avg_by_dimension": {k: round(v / total, 1) for k, v in rubric_sums.items()},
        "band_distribution": bands,
    }


@router.get("/export/{export_type}")
async def export_data(export_type: str, token: str | None = None):
    from middleware import decode_token
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(token)
    if not payload.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")

    if export_type == "sessions":
        data = store.find("sessions")
        for s in data:
            s.pop("system_prompt", None)  # too large
    elif export_type == "feedback":
        data = store.find("feedback")
    elif export_type == "users":
        data = [{k: v for k, v in u.items() if k != "password_hash"}
                for u in store.find("users")]
    else:
        raise HTTPException(status_code=400, detail="Invalid type. Use: sessions, feedback, users")

    return Response(
        content=json.dumps(data, indent=2, default=str, ensure_ascii=False),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={export_type}_export.json"},
    )
