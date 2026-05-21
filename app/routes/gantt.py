"""Gantt routes — chart data feed + snapshot to disk."""

from __future__ import annotations

import csv
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Item, Project

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/gantt", tags=["gantt"])

SNAPSHOTS_DIR = Path(__file__).resolve().parent.parent.parent / "snapshots"


def _progress_for(item: Item) -> int:
    return {"done": 100, "in_progress": 50, "blocked": 25}.get(item.status, 0)


def _build_data(db: Session) -> dict[str, Any]:
    projects = {p.id: p for p in db.scalars(select(Project)).all()}
    items = db.scalars(
        select(Item)
        .where(Item.start_date.is_not(None))
        .where(Item.due_date.is_not(None))
        .where(Item.status != "archived")
        .order_by(Item.start_date)
    ).all()

    tasks: list[dict[str, Any]] = []
    for it in items:
        proj = projects.get(it.project_id) if it.project_id else None
        tasks.append(
            {
                "id": str(it.id),
                "name": it.title,
                "start": it.start_date.isoformat(),
                "end": it.due_date.isoformat(),
                "progress": _progress_for(it),
                "custom_class": f"proj-{it.project_id}" if it.project_id else "proj-none",
                "_color": proj.color if proj else "#5b8def",
                "_project": proj.name if proj else None,
                "_project_id": it.project_id,
                "_parent_id": it.parent_id,
                "_type": it.type,
                "_status": it.status,
            }
        )
    return {"tasks": tasks}


@router.get("/data")
def gantt_data(db: Session = Depends(get_db)) -> dict[str, Any]:
    return _build_data(db)


@router.post("/snapshot")
def gantt_snapshot(db: Session = Depends(get_db)) -> dict[str, str]:
    SNAPSHOTS_DIR.mkdir(exist_ok=True)
    data = _build_data(db)
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")

    json_path = SNAPSHOTS_DIR / f"gantt-{ts}.json"
    csv_path = SNAPSHOTS_DIR / f"gantt-{ts}.csv"

    json_path.write_text(json.dumps(data, indent=2), encoding="utf-8")

    fieldnames = [
        "id",
        "name",
        "start",
        "end",
        "progress",
        "_project",
        "_project_id",
        "_parent_id",
        "_type",
        "_status",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in data["tasks"]:
            writer.writerow(row)

    return {
        "json_path": str(json_path),
        "csv_path": str(csv_path),
        "count": str(len(data["tasks"])),
    }
