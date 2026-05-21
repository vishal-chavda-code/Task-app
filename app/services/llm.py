"""Thin OpenAI-compatible LLM wrapper.

Construction is lazy and gated on `settings.ai_enabled`. The `base_url` MUST be
provided explicitly via env — never defaulted, never falling back to a public
host. Works with any OpenAI-compatible endpoint (Ollama, OpenRouter, LM Studio,
Azure, vLLM, OpenAI, etc.).
"""

from __future__ import annotations

import json
import logging
from datetime import date
from typing import Any, Optional

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

_client = None

# Bump when the classifier prompt/output schema changes — stored in
# classification_meta so we can recognize stale classifications later.
PROMPT_VERSION = "1.0.0"


def get_client(settings: Optional[Settings] = None):
    global _client
    if _client is not None:
        return _client
    s = settings or get_settings()
    if not s.ai_enabled:
        return None
    if not s.llm_base_url.strip():
        logger.error("Refusing to construct LLM client: LLM_BASE_URL is empty.")
        return None
    from openai import OpenAI  # imported lazily so unconfigured deployments are fine

    _client = OpenAI(api_key=s.llm_api_key, base_url=s.llm_base_url)
    return _client


_CLASSIFIER_SYSTEM = """You classify free-text dumps into structured items for a personal work tracker.

Output strict JSON with this shape:
{
  "items": [
    {
      "type": "task" | "note" | "idea" | "reference" | "deliverable",
      "title": "5-10 word title",
      "body": "any extra detail; empty string if none",
      "priority": "low" | "medium" | "high" | "urgent" | null,
      "start_date": "YYYY-MM-DD" | null,
      "due_date": "YYYY-MM-DD" | null,
      "tags": ["short", "lowercase"],
      "project_hint": "free text project name or null",
      "parent_hint": "free text deliverable/parent name or null",
      "source_hint": "if the dump says 'this came from X' or 'from John in Teams', extract X; else null"
    }
  ]
}

Rules:
- One dump can produce MULTIPLE items. "x, y, and z by friday" = three items, each with the same due_date.
- Resolve relative dates ("today", "tomorrow", "next friday", "two weeks from today") to ISO dates using TODAY (provided in user message).
- "task" = something to do. "deliverable" = a parent grouping that has child tasks (e.g., a dashboard name). "note" = something to remember. "idea" = a thought to revisit. "reference" = info to look up later.
- If the dump mentions an email/Teams sender or 'from <person>', use source_hint.
- The user may append a block beginning with '--- User context ---'. That block is AUTHORITATIVE — when it conflicts with the rest of the text (e.g., explicit due date), follow the user context.
- Output JSON only, no prose."""


def _fallback_classification(raw_text: str) -> list[dict[str, Any]]:
    """Used when AI is disabled. Treat the dump as a single note."""
    title = raw_text.strip().splitlines()[0] if raw_text.strip() else "(empty)"
    if len(title) > 60:
        title = title[:60].rstrip() + "…"
    return [
        {
            "type": "note",
            "title": title,
            "body": raw_text.strip() if len(raw_text) > 60 else "",
            "priority": None,
            "start_date": None,
            "due_date": None,
            "tags": [],
            "project_hint": None,
            "parent_hint": None,
            "source_hint": None,
        }
    ]


def classify_dump(
    raw_text: str,
    *,
    today: Optional[date] = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Classify a raw text dump into one or more proposed items.

    Returns (items, meta). `meta` includes the model name, prompt version, and
    raw LLM output for debugging; stored on each persisted item.
    `items` is a list of dicts matching the schema in `_CLASSIFIER_SYSTEM`.

    If AI is disabled (no client), returns a single-note fallback.
    """

    settings = get_settings()
    client = get_client(settings)
    today = today or date.today()

    if client is None:
        return _fallback_classification(raw_text), {
            "ai_used": False,
            "prompt_version": PROMPT_VERSION,
            "model": None,
        }

    user_msg = f"TODAY = {today.isoformat()}\n\n--- DUMP ---\n{raw_text}"

    # response_format is only supported by some providers (e.g. OpenAI, vLLM).
    # Anthropic's OpenAI-compatible endpoint does not support it, so we omit it
    # and rely on the system prompt's explicit JSON instruction instead.
    try:
        resp = client.chat.completions.create(
            model=settings.llm_model,
            messages=[
                {"role": "system", "content": _CLASSIFIER_SYSTEM},
                {"role": "user", "content": user_msg},
            ],
            temperature=0.2,
        )
    except Exception as e:
        logger.error("LLM API call failed: %s", e)
        return _fallback_classification(raw_text), {
            "ai_used": False,
            "prompt_version": PROMPT_VERSION,
            "model": settings.llm_model,
            "api_error": str(e),
        }

    content = (resp.choices[0].message.content or "").strip()

    # Strip markdown code fences that some models add despite JSON-only instruction.
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        if content.endswith("```"):
            content = content.rsplit("```", 1)[0].strip()

    meta = {
        "ai_used": True,
        "prompt_version": PROMPT_VERSION,
        "model": settings.llm_model,
        "raw_output": content,
    }

    try:
        parsed = json.loads(content)
        items = parsed.get("items") if isinstance(parsed, dict) else None
        if not isinstance(items, list) or not items:
            raise ValueError("response did not contain a non-empty items array")
    except (json.JSONDecodeError, ValueError) as e:
        logger.error("Classifier returned malformed output: %s\nContent: %r", e, content)
        return _fallback_classification(raw_text), {**meta, "parse_error": str(e)}

    return items, meta
