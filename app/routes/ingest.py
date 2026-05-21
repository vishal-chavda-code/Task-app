"""Ingest routes — Outlook .msg upload with optional user-typed context."""

from __future__ import annotations

import logging
import tempfile
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.db import get_db
from app.routes.items import build_preview
from app.schemas import PreviewResponse, ProposedItem
from app.services import msg_parser

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ingest", tags=["ingest"])


@router.post("/msg", response_model=PreviewResponse)
async def ingest_msg(
    files: list[UploadFile] = File(...),
    additional_context: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
) -> PreviewResponse:
    """Accept one or more .msg files plus optional typed context.

    Each .msg is parsed and classified separately (preserving its own sender
    metadata), but they all share the same `additional_context`. The returned
    PreviewResponse aggregates all proposed items across all files.
    """

    if not files:
        raise HTTPException(400, "no files uploaded")

    all_proposed: list[ProposedItem] = []
    any_ai_used = False

    for upload in files:
        if not (upload.filename or "").lower().endswith(".msg"):
            raise HTTPException(400, f"{upload.filename!r}: only .msg files are accepted")

        content = await upload.read()
        with tempfile.NamedTemporaryFile(suffix=".msg", delete=False) as tf:
            tf.write(content)
            tmp_path = Path(tf.name)
        try:
            parsed = msg_parser.parse(tmp_path)
        except Exception as e:  # noqa: BLE001
            logger.exception("Failed to parse .msg: %s", upload.filename)
            raise HTTPException(400, f"could not parse {upload.filename!r}: {e}") from e
        finally:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass

        dump = msg_parser.to_dump_text(parsed, additional_context=additional_context)
        source = f"Email: {parsed.sender}" if parsed.sender else "Email"
        meta = msg_parser.source_meta(parsed)

        preview = build_preview(db, raw_text=dump, source=source, source_meta=meta)
        all_proposed.extend(preview.items)
        any_ai_used = any_ai_used or preview.ai_used

    return PreviewResponse(items=all_proposed, ai_used=any_ai_used)
