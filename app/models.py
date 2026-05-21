"""SQLAlchemy ORM models."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

ITEM_TYPES = ("task", "note", "idea", "reference", "deliverable")
ITEM_STATUSES = ("open", "in_progress", "blocked", "done", "archived")
ITEM_PRIORITIES = ("low", "medium", "high", "urgent")


class Base(DeclarativeBase):
    pass


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    color: Mapped[str] = mapped_column(String(9), default="#5b8def")
    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    items: Mapped[list["Item"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="Item.created_at.desc()",
    )


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(primary_key=True)

    project_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=True
    )
    parent_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("items.id", ondelete="CASCADE"), index=True, nullable=True
    )

    raw_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    type: Mapped[str] = mapped_column(String(16), default="note", index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, default="", nullable=False)

    status: Mapped[str] = mapped_column(String(20), default="open", index=True, nullable=False)
    priority: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)

    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)

    tags: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    source: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source_meta: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    snoozed_until: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True, index=True)
    surfaced_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    classification_meta: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    project: Mapped[Optional[Project]] = relationship(back_populates="items")
    parent: Mapped[Optional["Item"]] = relationship(
        back_populates="children", remote_side="Item.id"
    )
    children: Mapped[list["Item"]] = relationship(
        back_populates="parent",
        cascade="all, delete-orphan",
        order_by="Item.created_at",
    )
