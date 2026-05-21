"""Application configuration.

Strict rule: no LLM endpoint is hardcoded anywhere. All three LLM vars
(api_key, base_url, model) must come from the environment. Partial config
disables AI and logs a warning naming the missing vars.
"""

from __future__ import annotations

import logging
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

_AI_FIELDS = ("llm_api_key", "llm_base_url", "llm_model")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    llm_api_key: str = Field(default="")
    llm_base_url: str = Field(default="")
    llm_model: str = Field(default="")

    ai_enabled: bool = Field(default=False)
    ai_status: Literal["enabled", "disabled", "partial"] = Field(default="disabled")

    @model_validator(mode="after")
    def _resolve_ai_state(self) -> "Settings":
        present = {f: bool(getattr(self, f).strip()) for f in _AI_FIELDS}
        n_present = sum(present.values())

        if n_present == len(_AI_FIELDS):
            self.ai_enabled = True
            self.ai_status = "enabled"
        elif n_present == 0:
            self.ai_enabled = False
            self.ai_status = "disabled"
        else:
            missing = [f.upper() for f, ok in present.items() if not ok]
            logger.warning(
                "AI partially configured — missing %s. AI features disabled. "
                "Set all three vars (or none) in .env to resolve.",
                ", ".join(missing),
            )
            self.ai_enabled = False
            self.ai_status = "partial"

        return self


def get_settings() -> Settings:
    return Settings()
