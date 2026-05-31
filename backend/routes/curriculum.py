"""
Curriculum routes — expose available boards/grades/subjects/chapters.
"""

from __future__ import annotations

from fastapi import APIRouter

from core.curriculum import get_catalog, get_curriculum_index

router = APIRouter(prefix="/api/curriculum", tags=["curriculum"])


@router.get("/catalog")
async def get_curriculum_catalog():
    """Return flat list of all available chapters."""
    return get_catalog()


@router.get("/index")
async def get_curriculum_tree():
    """Return nested dict: board -> grade -> subject -> book -> [chapters]."""
    return get_curriculum_index()
