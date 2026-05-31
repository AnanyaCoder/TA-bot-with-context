"""
NCF-aligned feedback schema — 9 rubric dimensions (0-3 each, max 27) +
holistic overall impression (1-5, reported separately).
"""

from __future__ import annotations

from dataclasses import dataclass

from store.json_store import JsonStore, _now_iso, _new_id


@dataclass
class FeedbackRecord:
    session_id: str
    user_id: str
    # Section A: Structure (max 3)
    a1_structure: int
    # Section B: Curriculum & Content (max 6)
    b1_curriculum_grounding: int
    b2_content_accuracy: int
    # Section C: Pedagogy (max 9)
    c1_inquiry_active_learning: int
    c2_formative_assessment: int
    c3_inclusion_differentiation: int
    # Section D: Context & Culture (max 6)
    d1_cultural_contextual: int
    d2_time_classroom_fit: int
    # Section E: Usability (max 3)
    e1_clarity_adaptability: int
    # Holistic (1-5, reported separately)
    h1_overall_impression: int
    # Open text
    biggest_problem: str | None = None
    what_worked_best: str | None = None


def save_feedback(store: JsonStore, record: FeedbackRecord) -> dict:
    rubric_total = (
        record.a1_structure +
        record.b1_curriculum_grounding + record.b2_content_accuracy +
        record.c1_inquiry_active_learning + record.c2_formative_assessment + record.c3_inclusion_differentiation +
        record.d1_cultural_contextual + record.d2_time_classroom_fit +
        record.e1_clarity_adaptability
    )
    fb = {
        "id": _new_id(),
        "session_id": record.session_id,
        "user_id": record.user_id,
        "submitted_at": _now_iso(),
        "a1_structure": record.a1_structure,
        "b1_curriculum_grounding": record.b1_curriculum_grounding,
        "b2_content_accuracy": record.b2_content_accuracy,
        "c1_inquiry_active_learning": record.c1_inquiry_active_learning,
        "c2_formative_assessment": record.c2_formative_assessment,
        "c3_inclusion_differentiation": record.c3_inclusion_differentiation,
        "d1_cultural_contextual": record.d1_cultural_contextual,
        "d2_time_classroom_fit": record.d2_time_classroom_fit,
        "e1_clarity_adaptability": record.e1_clarity_adaptability,
        "rubric_total": rubric_total,
        "h1_overall_impression": record.h1_overall_impression,
        "biggest_problem": record.biggest_problem,
        "what_worked_best": record.what_worked_best,
    }
    store.insert("feedback", fb)
    return fb


def get_feedback_for_session(store: JsonStore, session_id: str) -> list[dict]:
    return store.find("feedback", session_id=session_id)
