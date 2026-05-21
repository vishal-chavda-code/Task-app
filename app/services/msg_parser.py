"""Outlook .msg parser — extracts sender, subject, date, recipients, body."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)


@dataclass
class ParsedMsg:
    sender: Optional[str]
    subject: Optional[str]
    date: Optional[str]
    recipients: Optional[str]
    body_text: str


def parse(path: str | Path) -> ParsedMsg:
    """Parse an Outlook .msg file. Raises on unreadable files."""

    import extract_msg  # lazy import — keep extract-msg out of cold startup

    msg = extract_msg.Message(str(path))
    try:
        sender = (msg.sender or "").strip() or None
        subject = (msg.subject or "").strip() or None
        date_str = (str(msg.date) if msg.date else "").strip() or None
        to_field = (msg.to or "").strip() or None
        body = (msg.body or "").strip()
        return ParsedMsg(
            sender=sender,
            subject=subject,
            date=date_str,
            recipients=to_field,
            body_text=body,
        )
    finally:
        msg.close()


def to_dump_text(parsed: ParsedMsg, additional_context: Optional[str] = None) -> str:
    """Build the text blob handed to the classifier from a parsed .msg.

    User-supplied context (typed alongside the drag-and-drop) is appended
    under a separator. The classifier prompt instructs the model to treat
    the user context as authoritative when it conflicts with the email body.
    """

    lines: list[str] = []
    if parsed.sender:
        lines.append(f"Email from: {parsed.sender}")
    if parsed.date:
        lines.append(f"Date: {parsed.date}")
    if parsed.subject:
        lines.append(f"Subject: {parsed.subject}")
    if parsed.recipients:
        lines.append(f"To: {parsed.recipients}")
    if lines:
        lines.append("")
    lines.append(parsed.body_text)
    out = "\n".join(lines).strip()

    if additional_context and additional_context.strip():
        out += "\n\n--- User context ---\n" + additional_context.strip()
    return out


def source_meta(parsed: ParsedMsg) -> dict:
    return {
        "sender": parsed.sender,
        "subject": parsed.subject,
        "date": parsed.date,
        "recipients": parsed.recipients,
    }
