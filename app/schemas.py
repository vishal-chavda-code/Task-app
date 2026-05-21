"""Pydantic request/response schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

ItemType = Literal["task", "note", "idea", "reference", "deliverable"]
ItemStatus = Literal["open", "in_progress", "blocked", "done", "archived"]
ItemPriority = Literal["low", "medium", "high", "urgent"]


# ---------- Projects ----------


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    color: str = "#5b8def"


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    color: Optional[str] = None
    archived: Optional[bool] = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str
    archived: bool
    created_at: datetime


# ---------- Items ----------


class ItemCreate(BaseModel):
    """Body of POST /items/confirm — one persisted item.

    The preview flow returns these (filled in by the LLM + server resolution);
    the user may edit any field before sending /confirm.
    """

    type: ItemType
    title: str = Field(min_length=1, max_length=255)
    body: str = ""
    status: ItemStatus = "open"
    priority: Optional[ItemPriority] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    tags: list[str] = Field(default_factory=list)
    source: Optional[str] = None
    source_meta: Optional[dict[str, Any]] = None
    project_id: Optional[int] = None
    parent_id: Optional[int] = None
    snoozed_until: Optional[datetime] = None
    raw_text: str = ""
    classification_meta: Optional[dict[str, Any]] = None


class ItemUpdate(BaseModel):
    type: Optional[ItemType] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    body: Optional[str] = None
    status: Optional[ItemStatus] = None
    priority: Optional[ItemPriority] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    tags: Optional[list[str]] = None
    source: Optional[str] = None
    source_meta: Optional[dict[str, Any]] = None
    project_id: Optional[int] = None
    parent_id: Optional[int] = None
    snoozed_until: Optional[datetime] = None


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: Optional[int]
    parent_id: Optional[int]
    raw_text: str
    type: ItemType
    title: str
    body: str
    status: ItemStatus
    priority: Optional[ItemPriority]
    start_date: Optional[date]
    due_date: Optional[date]
    tags: list[str]
    source: Optional[str]
    source_meta: Optional[dict[str, Any]]
    snoozed_until: Optional[datetime]
    surfaced_at: Optional[datetime]
    classification_meta: Optional[dict[str, Any]]
    created_at: datetime
    updated_at: datetime


class SnoozeRequest(BaseModel):
    until: datetime


# ---------- Preview / classify ----------


class PreviewRequest(BaseModel):
    raw_text: str
    source: Optional[str] = None
    source_meta: Optional[dict[str, Any]] = None


class ProposedItem(BaseModel):
    """One classifier-proposed item, sent to UI for the preview/confirm step.

    Includes resolved IDs where possible and `*_hint` strings where the LLM
    named something that didn't match an existing record. UI uses hints to
    offer "+ Create new" pickers inline.
    """

    type: ItemType
    title: str
    body: str = ""
    status: ItemStatus = "open"
    priority: Optional[ItemPriority] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    tags: list[str] = Field(default_factory=list)
    source: Optional[str] = None
    source_meta: Optional[dict[str, Any]] = None

    project_id: Optional[int] = None
    project_hint: Optional[str] = None
    parent_id: Optional[int] = None
    parent_hint: Optional[str] = None

    raw_text: str = ""
    classification_meta: Optional[dict[str, Any]] = None

    missing_required: list[str] = Field(default_factory=list)
    missing_recommended: list[str] = Field(default_factory=list)


class PreviewResponse(BaseModel):
    items: list[ProposedItem]
    ai_used: bool


class ConfirmRequest(BaseModel):
    items: list[ItemCreate]
