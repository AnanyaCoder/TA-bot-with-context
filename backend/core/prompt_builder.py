"""
Builds the system prompt for a session by injecting chapter text
and teacher-specified classroom context into the template.
"""

from __future__ import annotations

from core.config_loader import cfg
from core.curriculum import get_chapter_text


def build_system_prompt(
    board: str,
    grade: str,
    subject: str,
    book: str,
    chapter: str,
    class_size: int | None = None,
    period_minutes: int | None = None,
    medium_of_instruction: str | None = None,
) -> str:
    template = cfg.system_prompt_template()
    chapter_text = get_chapter_text(board, grade, subject, book, chapter)

    context_block = f"""## Classroom Context
- **Board:** {board}
- **Grade:** {grade}
- **Subject:** {subject}
- **Textbook:** {book}
- **Chapter:** {chapter}
- **Class Size:** {class_size if class_size else "Not specified"}
- **Period Duration:** {f"{period_minutes} minutes" if period_minutes else "Not specified"}
- **Medium of Instruction:** {medium_of_instruction if medium_of_instruction else "Not specified"}

## Textbook Chapter Content
The following is the actual text extracted from the prescribed textbook chapter.
Use this as the primary source for all lesson content — do not draw from generic internet sources.

---
{chapter_text if chapter_text else "(Chapter text not available — use the chapter name and subject as guidance)"}
---"""

    return template.replace("{{CLASSROOM_CONTEXT}}", context_block)
