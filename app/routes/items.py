"""Item routes — capture (preview/confirm), CRUD, snooze."""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Item, Project
from app.schemas import (
    ConfirmRequest,
    ItemOut,
    ItemUpdate,
    PreviewRequest,
    PreviewResponse,
    ProposedItem,
    SnoozeRequest,
)
from app.services import llm

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/items", tags=["items"])


REQUIRED_BY_TYPE: dict[str, tuple[str, ...]] = {
    "task": ("title", "project_id"),
    "deliverable": ("title", "project_id"),
    "note": ("title",),
    "idea": ("title",),
    "reference": ("title", "body"),
}

RECOMMENDED_BY_TYPE: dict[str, tuple[str, ...]] = {
    "task": ("due_date", "priority"),
    "deliverable": ("due_date",),
    "note": ("project_id", "tags"),
    "idea": ("tags",),
    "reference": ("project_id", "tags"),
}


def _missing_fields(item: ProposedItem) -> tuple[list[str], list[str]]:
    def _empty(name: str) -> bool:
        v = getattr(item, name, None)
        if v is None:
            return True
        if isinstance(v, str) and not v.strip():
            return True
        if isinstance(v, list) and not v:
            return True
        return False

    req = [f for f in REQUIRED_BY_TYPE.get(item.type, ()) if _empty(f)]
    rec = [f for f in RECOMMENDED_BY_TYPE.get(item.type, ()) if _empty(f)]
    return req, rec


def _match_project(db: Session, hint: Optional[str]) -> Optional[Project]:
    if not hint or not hint.strip():
        return None
    norm = hint.strip().lower()
    projects = db.scalars(select(Project).where(Project.archived == False)).all()  # noqa: E712
    for p in projects:
        if p.name.lower() == norm:
            return p
    for p in projects:
        pname = p.name.lower()
        if norm in pname or pname in norm:
            return p
    return None


def _match_parent(
    db: Session, hint: Optional[str], project_id: Optional[int]
) -> Optional[Item]:
    """Match a free-text parent hint to an existing deliverable in the same project."""
    if not hint or not hint.strip() or project_id is None:
        return None
    norm = hint.strip().lower()
    candidates = db.scalars(
        select(Item)
        .where(Item.project_id == project_id)
        .where(Item.type == "deliverable")
        .where(Item.status != "archived")
    ).all()
    for it in candidates:
        if it.title.lower() == norm:
            return it
    for it in candidates:
        t = it.title.lower()
        if norm in t or t in norm:
            return it
    return None


# ---------- Preview / Confirm ----------


def build_preview(
    db: Session,
    *,
    raw_text: str,
    source: Optional[str] = None,
    source_meta: Optional[dict] = None,
) -> PreviewResponse:
    """Shared preview-build used by /items/preview and /ingest/msg.

    Runs the classifier, resolves project/parent hints to real records, and
    tags each proposed item with missing required/recommended fields.
    """

    raw_items, meta = llm.classify_dump(raw_text)
    today = date.today()

    proposed: list[ProposedItem] = []
    for raw in raw_items:
        project_hint = raw.get("project_hint") or None
        parent_hint = raw.get("parent_hint") or None
        project = _match_project(db, project_hint)
        parent = _match_parent(db, parent_hint, project.id if project else None)

        resolved_source = source or raw.get("source_hint") or None

        item = ProposedItem(
            type=raw.get("type") or "note",
            title=(raw.get("title") or "").strip()[:255] or "(untitled)",
            body=raw.get("body") or "",
            status="open",
            priority=raw.get("priority"),
            start_date=_safe_date(raw.get("start_date"), today),
            due_date=_safe_date(raw.get("due_date"), today),
            tags=raw.get("tags") or [],
            source=resolved_source,
            source_meta=source_meta,
            project_id=project.id if project else None,
            project_hint=None if project else project_hint,
            parent_id=parent.id if parent else None,
            parent_hint=None if parent else parent_hint,
            raw_text=raw_text,
            classification_meta=meta,
        )
        req, rec = _missing_fields(item)
        item.missing_required = req
        item.missing_recommended = rec
        proposed.append(item)

    return PreviewResponse(items=proposed, ai_used=bool(meta.get("ai_used")))


@router.post("/preview", response_model=PreviewResponse)
def preview_items(payload: PreviewRequest, db: Session = Depends(get_db)) -> PreviewResponse:
    return build_preview(
        db,
        raw_text=payload.raw_text,
        source=payload.source,
        source_meta=payload.source_meta,
    )


def _safe_date(value, today: date) -> Optional[date]:
    if value in (None, "", "null"):
        return None
    if isinstance(value, date):
        return value
    try:
        # Accept ISO strings. Anything weirder, drop.
        return date.fromisoformat(str(value)[:10])
    except (ValueError, TypeError):
        logger.warning("Dropping unparseable date from classifier: %r (today=%s)", value, today)
        return None


@router.post("/confirm", response_model=list[ItemOut], status_code=status.HTTP_201_CREATED)
def confirm_items(payload: ConfirmRequest, db: Session = Depends(get_db)) -> list[Item]:
    if not payload.items:
        raise HTTPException(400, "items array is empty")

    created: list[Item] = []
    for ic in payload.items:
        if ic.project_id is not None and db.get(Project, ic.project_id) is None:
            raise HTTPException(400, f"project_id {ic.project_id} does not exist")
        if ic.parent_id is not None:
            parent = db.get(Item, ic.parent_id)
            if parent is None:
                raise HTTPException(400, f"parent_id {ic.parent_id} does not exist")
            if ic.project_id and parent.project_id and parent.project_id != ic.project_id:
                raise HTTPException(
                    400,
                    f"parent_id {ic.parent_id} is in a different project than {ic.project_id}",
                )

        item = Item(**ic.model_dump())
        db.add(item)
        created.append(item)

    db.commit()
    for item in created:
        db.refresh(item)
    return created


# ---------- Specific list routes (declare BEFORE /{item_id}) ----------


_PRIORITY_ORDER = {"urgent": 0, "high": 1, "medium": 2, "low": 3, None: 4}


def _priority_key(item: Item) -> tuple:
    return (
        _PRIORITY_ORDER.get(item.priority, 4),
        item.due_date or date(9999, 12, 31),
    )


# ---------- List / detail / mutate ----------


@router.get("", response_model=list[ItemOut])
def list_items(
    db: Session = Depends(get_db),
    project_id: Optional[int] = Query(default=None),
    parent_id: Optional[int] = Query(default=None),
    type: Optional[str] = Query(default=None),
    status_: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None),
    tag: Optional[str] = Query(default=None),
    limit: int = Query(default=200, le=1000),
) -> list[Item]:
    stmt = select(Item)
    if project_id is not None:
        stmt = stmt.where(Item.project_id == project_id)
    if parent_id is not None:
        stmt = stmt.where(Item.parent_id == parent_id)
    if type:
        stmt = stmt.where(Item.type == type)
    if status_:
        stmt = stmt.where(Item.status == status_)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Item.title.ilike(like), Item.body.ilike(like)))
    rows = db.scalars(stmt.order_by(Item.created_at.desc()).limit(limit)).all()
    if tag:
        # tags is a JSON list; filter in Python (small dataset).
        rows = [r for r in rows if tag in (r.tags or [])]
    return list(rows)


@router.get("/{item_id}", response_model=ItemOut)
def get_item(item_id: int, db: Session = Depends(get_db)) -> Item:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, "item not found")
    return item


@router.patch("/{item_id}", response_model=ItemOut)
def update_item(item_id: int, payload: ItemUpdate, db: Session = Depends(get_db)) -> Item:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, "item not found")

    data = payload.model_dump(exclude_unset=True)

    if "project_id" in data and data["project_id"] is not None:
        if db.get(Project, data["project_id"]) is None:
            raise HTTPException(400, f"project_id {data['project_id']} does not exist")
    if "parent_id" in data and data["parent_id"] is not None:
        if data["parent_id"] == item.id:
            raise HTTPException(400, "item cannot be its own parent")
        parent = db.get(Item, data["parent_id"])
        if parent is None:
            raise HTTPException(400, f"parent_id {data['parent_id']} does not exist")

    for k, v in data.items():
        setattr(item, k, v)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: int, db: Session = Depends(get_db)) -> None:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, "item not found")
    db.delete(item)
    db.commit()


@router.post("/{item_id}/snooze", response_model=ItemOut)
def snooze_item(
    item_id: int, payload: SnoozeRequest, db: Session = Depends(get_db)
) -> Item:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, "item not found")
    item.snoozed_until = payload.until
    db.commit()
    db.refresh(item)
    return item
