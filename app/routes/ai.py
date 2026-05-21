"""AI routes — only mounted when settings.ai_enabled is True.

Keep this surface tiny on purpose. Every endpoint here is a thin wrapper around
`services.llm` and never invents endpoints/base URLs of its own.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Item, Project
from app.schemas import PreviewResponse, ProposedItem
from app.routes.items import _match_parent, _match_project, _missing_fields
from app.services import llm

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


# ---------- Chat ----------


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    project_id: Optional[int] = None


class ChatResponse(BaseModel):
    reply: str
    context_count: int


def _build_context(db: Session, project_id: Optional[int]) -> tuple[str, int]:
    today = date.today()
    horizon = today + timedelta(days=7)
    week_ago = datetime.utcnow() - timedelta(days=7)
    sections: list[str] = []
    total = 0

    due_soon = db.scalars(
        select(Item)
        .where(Item.due_date <= horizon)
        .where(Item.due_date >= today)
        .where(Item.status.in_(("open", "in_progress", "blocked")))
        .order_by(Item.due_date)
        .limit(20)
    ).all()
    if due_soon:
        lines = [
            f"- [{i.type}] \"{i.title}\" — due {i.due_date}, {i.status}"
            + (f", project: {i.project.name}" if i.project else "")
            for i in due_soon
        ]
        sections.append("DUE THIS WEEK:\n" + "\n".join(lines))
        total += len(due_soon)

    active = db.scalars(
        select(Item)
        .where(Item.status.in_(("in_progress", "blocked")))
        .order_by(Item.updated_at.desc())
        .limit(20)
    ).all()
    if active:
        lines = [
            f"- [{i.type}] \"{i.title}\" — {i.status}"
            + (f", project: {i.project.name}" if i.project else "")
            for i in active
        ]
        sections.append("IN PROGRESS / BLOCKED:\n" + "\n".join(lines))
        total += len(active)

    if project_id is not None:
        proj_items = db.scalars(
            select(Item)
            .where(Item.project_id == project_id)
            .where(Item.status != "archived")
            .order_by(Item.due_date.is_(None), Item.due_date, Item.created_at.desc())
            .limit(60)
        ).all()
        if proj_items:
            proj = db.get(Project, project_id)
            lines = [
                f"- [{i.type}] \"{i.title}\" — {i.status}"
                + (f", due: {i.due_date}" if i.due_date else "")
                + (f", parent: {i.parent.title}" if i.parent else "")
                for i in proj_items
            ]
            sections.append(
                f"PROJECT '{proj.name if proj else project_id}' ITEMS:\n" + "\n".join(lines)
            )
            total += len(proj_items)
    else:
        recent = db.scalars(
            select(Item)
            .where(Item.created_at >= week_ago)
            .order_by(Item.created_at.desc())
            .limit(20)
        ).all()
        if recent:
            lines = [
                f"- [{i.type}] \"{i.title}\""
                + (f", project: {i.project.name}" if i.project else "")
                for i in recent
            ]
            sections.append("RECENTLY CAPTURED:\n" + "\n".join(lines))
            total += len(recent)

    return "\n\n".join(sections), total


@router.get("/brief")
def brief(db: Session = Depends(get_db)) -> dict:
    """Generate a daily coaching brief with focus item. Designed for low executive function users."""
    client = llm.get_client()
    settings = get_settings()
    today = date.today()
    horizon_2 = today + timedelta(days=2)
    horizon_7 = today + timedelta(days=7)
    now = datetime.utcnow()

    # Collect context items
    overdue = db.scalars(
        select(Item)
        .where(Item.due_date < today)
        .where(Item.status.in_(("open", "in_progress", "blocked")))
        .order_by(Item.due_date)
        .limit(10)
    ).all()

    due_today = db.scalars(
        select(Item)
        .where(Item.due_date == today)
        .where(Item.status.in_(("open", "in_progress", "blocked")))
        .limit(10)
    ).all()

    due_soon = db.scalars(
        select(Item)
        .where(Item.due_date > today)
        .where(Item.due_date <= horizon_7)
        .where(Item.status.in_(("open", "in_progress", "blocked")))
        .order_by(Item.due_date)
        .limit(10)
    ).all()

    blocked = db.scalars(
        select(Item).where(Item.status == "blocked").limit(10)
    ).all()

    in_progress = db.scalars(
        select(Item).where(Item.status == "in_progress").order_by(Item.updated_at.desc()).limit(10)
    ).all()

    open_urgent = db.scalars(
        select(Item)
        .where(Item.status == "open")
        .where(Item.priority.in_(("urgent", "high")))
        .order_by(Item.due_date.is_(None), Item.due_date)
        .limit(10)
    ).all()

    # Pick focus item: overdue urgent > overdue any > due today > in_progress > open urgent
    all_candidates = overdue + due_today + in_progress + open_urgent + due_soon
    seen: set[int] = set()
    candidates: list[Item] = []
    for it in all_candidates:
        if it.id not in seen:
            seen.add(it.id)
            candidates.append(it)

    focus_item = candidates[0] if candidates else None

    # Build context text for LLM
    def _fmt(items: list, label: str) -> str:
        if not items:
            return ""
        lines = [
            f"  - \"{i.title}\" [{i.type}, {i.status}"
            + (f", {i.priority}" if i.priority else "")
            + (f", due {i.due_date}" if i.due_date else "")
            + (f", project: {i.project.name}" if i.project else "")
            + "]"
            for i in items
        ]
        return f"{label}:\n" + "\n".join(lines)

    parts = [
        _fmt(overdue, "OVERDUE"),
        _fmt(due_today, "DUE TODAY"),
        _fmt(blocked, "BLOCKED"),
        _fmt(in_progress, "IN PROGRESS"),
        _fmt(due_soon, "DUE THIS WEEK"),
        _fmt(open_urgent, "OPEN HIGH PRIORITY"),
    ]
    context = "\n\n".join(p for p in parts if p) or "No items in tracker yet."
    total = len(seen)

    focus_title = focus_item.title if focus_item else None
    focus_id = focus_item.id if focus_item else None

    if client is None:
        briefing = (
            f"AI briefing is off. "
            + (f"Start with: \"{focus_title}\"." if focus_title else "Add some tasks to get started.")
        )
        return {
            "briefing": briefing,
            "focus_id": focus_id,
            "focus_title": focus_title,
            "context_count": total,
            "generated_at": now.isoformat(),
        }

    system = (
        "You are a work coach helping someone with ADHD stay focused and make meaningful progress. "
        "Review their task state and write a brief (2-4 sentences, max 60 words). "
        "Structure: (1) name the ONE thing they should do RIGHT NOW and why it will move things forward, "
        "(2) flag the biggest risk if there is one, (3) a short grounding/encouraging close. "
        "Be direct and human — like a trusted colleague. No bullet points. No lists. "
        "Never start with 'Based on your tasks' or 'I can see'."
    )
    user_msg = f"Today is {today.isoformat()}.\n\nTask state:\n{context}"
    if focus_title:
        user_msg += f"\n\nSuggested focus: \"{focus_title}\""

    try:
        resp = client.chat.completions.create(
            model=settings.llm_model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_msg},
            ],
            temperature=0.6,
        )
        briefing = (resp.choices[0].message.content or "").strip()
    except Exception as e:
        logger.error("Brief generation failed: %s", e)
        briefing = f"Start with: \"{focus_title}\"." if focus_title else "No tasks yet — capture something."

    return {
        "briefing": briefing,
        "focus_id": focus_id,
        "focus_title": focus_title,
        "context_count": total,
        "generated_at": now.isoformat(),
    }


@router.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, db: Session = Depends(get_db)) -> ChatResponse:
    client = llm.get_client()
    if client is None:
        raise HTTPException(503, "AI is not configured — set LLM_API_KEY, LLM_BASE_URL, LLM_MODEL in .env")

    settings = get_settings()
    context_text, context_count = _build_context(db, payload.project_id)
    today = date.today().isoformat()

    system = (
        f"You are a personal work assistant with read access to the user's second-brain tracker.\n"
        f"Use the context below to answer questions, summarise status, draft messages/emails, or generate text.\n"
        f"Be concise. Today is {today}.\n\n"
        + (f"CONTEXT:\n{context_text}" if context_text else "No items in the tracker yet.")
    )

    messages = [{"role": "system", "content": system}] + [
        {"role": m.role, "content": m.content} for m in payload.messages
    ]

    try:
        resp = client.chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            temperature=0.7,
        )
        reply = (resp.choices[0].message.content or "").strip()
    except Exception as e:
        logger.error("Chat LLM call failed: %s", e)
        raise HTTPException(500, f"LLM error: {e}")

    return ChatResponse(reply=reply, context_count=context_count)


@router.post("/reclassify/{item_id}", response_model=PreviewResponse)
def reclassify(item_id: int, db: Session = Depends(get_db)) -> PreviewResponse:
    """Re-run the classifier on a stored item's raw_text. Returns proposals
    (not saved) so the user can re-confirm via /items/confirm if desired.
    """

    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, "item not found")
    if not (item.raw_text or "").strip():
        raise HTTPException(400, "item has no raw_text to reclassify")

    raw_items, meta = llm.classify_dump(item.raw_text)
    proposed: list[ProposedItem] = []
    for raw in raw_items:
        project_hint = raw.get("project_hint") or None
        parent_hint = raw.get("parent_hint") or None
        project = _match_project(db, project_hint)
        parent = _match_parent(db, parent_hint, project.id if project else None)
        p = ProposedItem(
            type=raw.get("type") or "note",
            title=(raw.get("title") or "").strip()[:255] or "(untitled)",
            body=raw.get("body") or "",
            priority=raw.get("priority"),
            tags=raw.get("tags") or [],
            source=item.source,
            source_meta=item.source_meta,
            project_id=project.id if project else None,
            project_hint=None if project else project_hint,
            parent_id=parent.id if parent else None,
            parent_hint=None if parent else parent_hint,
            raw_text=item.raw_text,
            classification_meta=meta,
        )
        req, rec = _missing_fields(p)
        p.missing_required = req
        p.missing_recommended = rec
        proposed.append(p)

    return PreviewResponse(items=proposed, ai_used=bool(meta.get("ai_used")))
