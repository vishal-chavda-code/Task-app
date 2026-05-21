"""Shared FastAPI dependencies + small helpers."""

from __future__ import annotations

from typing import Any

from fastapi import Request


def is_htmx(request: Request) -> bool:
    return request.headers.get("HX-Request", "").lower() == "true"


async def parse_body(request: Request) -> dict[str, Any]:
    """Accept either a JSON body or form-encoded body and return a dict.

    Empty form-string values are dropped so that PATCH semantics (omit = no
    change) work for HTMX forms with empty optional inputs.
    """

    ctype = request.headers.get("content-type", "")
    if "application/json" in ctype:
        try:
            data = await request.json()
        except Exception:
            data = {}
        return data if isinstance(data, dict) else {}

    form = await request.form()
    out: dict[str, Any] = {}
    for k, v in form.multi_items():
        if isinstance(v, str):
            if v == "":
                continue
            out[k] = v
        else:
            out[k] = v
    return out
