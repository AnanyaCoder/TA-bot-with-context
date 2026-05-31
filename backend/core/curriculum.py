"""
Curriculum loader — indexes sample_chapters/ and extracts text from pages.jsonl.

Directory structure under sample_chapters/:
  <board>/<grade>/<subject>/<book>/<chapter>/metadata.csv
  <board>/<grade>/<subject>/<book>/<chapter>/pages.jsonl
"""

from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

_SAMPLE_CHAPTERS_DIR = Path(__file__).resolve().parent.parent.parent / "sample_chapters"


def _extract_page_text(jsonl_path: Path) -> str:
    """
    Parse pages.jsonl and extract all readable text content.
    Each line is a JSON object with response.candidates[0].content.parts[0].text
    which itself is a JSON string containing structured page content.
    """
    texts: list[str] = []
    try:
        with open(jsonl_path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    candidates = (
                        entry.get("response", {})
                        .get("candidates", [])
                    )
                    if not candidates:
                        continue
                    raw_text = candidates[0]["content"]["parts"][0]["text"]
                    page_data = json.loads(raw_text)
                    for item in page_data.get("content", []):
                        t = item.get("text", "")
                        if t and not t.startswith("[VERBOSE DESCRIPTION"):
                            texts.append(t.strip())
                except (json.JSONDecodeError, KeyError, IndexError):
                    continue
    except OSError as e:
        logger.warning("Could not read %s: %s", jsonl_path, e)
    return "\n".join(texts)


def _build_index() -> dict[str, Any]:
    """
    Returns nested dict:
      board -> grade -> subject -> book -> chapter -> {path, metadata}
    """
    index: dict[str, Any] = {}
    chapters_dir = _SAMPLE_CHAPTERS_DIR

    if not chapters_dir.exists():
        logger.error("sample_chapters directory not found at %s", chapters_dir)
        return index

    for metadata_file in sorted(chapters_dir.rglob("metadata.csv")):
        parts = metadata_file.parent.relative_to(chapters_dir).parts
        if len(parts) < 5:
            continue
        board, grade, subject, book, chapter = parts[0], parts[1], parts[2], parts[3], parts[4]

        index.setdefault(board, {})
        index[board].setdefault(grade, {})
        index[board][grade].setdefault(subject, {})
        index[board][grade][subject].setdefault(book, {})
        index[board][grade][subject][book][chapter] = {
            "path": str(metadata_file.parent),
        }

    return index


@lru_cache(maxsize=1)
def get_curriculum_index() -> dict[str, Any]:
    """Cached curriculum index."""
    return _build_index()


def get_chapter_text(board: str, grade: str, subject: str, book: str, chapter: str) -> str:
    """Load and return text content for a specific chapter."""
    chapters_dir = _SAMPLE_CHAPTERS_DIR
    chapter_path = chapters_dir / board / grade / subject / book / chapter / "pages.jsonl"

    if not chapter_path.exists():
        logger.warning("pages.jsonl not found for %s/%s/%s/%s/%s", board, grade, subject, book, chapter)
        return ""

    return _extract_page_text(chapter_path)


def get_catalog() -> list[dict]:
    """
    Returns a flat list of available chapters for the frontend dropdown.
    Each item: {board, grade, subject, book, chapter}
    """
    index = get_curriculum_index()
    catalog = []
    for board, grades in index.items():
        for grade, subjects in grades.items():
            for subject, books in subjects.items():
                for book, chapters in books.items():
                    for chapter in chapters:
                        catalog.append({
                            "board": board,
                            "grade": grade,
                            "subject": subject,
                            "book": book,
                            "chapter": chapter,
                        })
    return catalog
