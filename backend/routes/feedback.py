"""
Feedback routes — submit NCF-aligned lesson plan feedback.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

from core.feedback import FeedbackRecord, save_feedback
from middleware import get_current_user
from store import store

router = APIRouter(prefix="/api/feedback", tags=["feedback"])


class FeedbackRequest(BaseModel):
    session_id: str
    # Section A (max 3)
    a1_structure: int = Field(ge=0, le=3)
    # Section B (max 6)
    b1_curriculum_grounding: int = Field(ge=0, le=3)
    b2_content_accuracy: int = Field(ge=0, le=3)
    # Section C (max 9)
    c1_inquiry_active_learning: int = Field(ge=0, le=3)
    c2_formative_assessment: int = Field(ge=0, le=3)
    c3_inclusion_differentiation: int = Field(ge=0, le=3)
    # Section D (max 6)
    d1_cultural_contextual: int = Field(ge=0, le=3)
    d2_time_classroom_fit: int = Field(ge=0, le=3)
    # Section E (max 3)
    e1_clarity_adaptability: int = Field(ge=0, le=3)
    # Holistic (1-5, reported separately)
    h1_overall_impression: int = Field(ge=1, le=5)
    # Open text
    biggest_problem: Optional[str] = None
    what_worked_best: Optional[str] = None


@router.post("")
async def submit_feedback(req: FeedbackRequest, user: dict = Depends(get_current_user)):
    session = store.find_one("sessions", id=req.session_id)
    if not session or session["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Session not found")

    record = FeedbackRecord(
        session_id=req.session_id,
        user_id=user["id"],
        a1_structure=req.a1_structure,
        b1_curriculum_grounding=req.b1_curriculum_grounding,
        b2_content_accuracy=req.b2_content_accuracy,
        c1_inquiry_active_learning=req.c1_inquiry_active_learning,
        c2_formative_assessment=req.c2_formative_assessment,
        c3_inclusion_differentiation=req.c3_inclusion_differentiation,
        d1_cultural_contextual=req.d1_cultural_contextual,
        d2_time_classroom_fit=req.d2_time_classroom_fit,
        e1_clarity_adaptability=req.e1_clarity_adaptability,
        h1_overall_impression=req.h1_overall_impression,
        biggest_problem=req.biggest_problem,
        what_worked_best=req.what_worked_best,
    )
    fb = save_feedback(store, record)
    return {"feedback": fb}


@router.get("/session/{session_id}")
async def get_session_feedback(session_id: str, user: dict = Depends(get_current_user)):
    session = store.find_one("sessions", id=session_id)
    if not session or session["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Session not found")
    return store.find("feedback", sort_by="submitted_at", reverse=True, session_id=session_id)
