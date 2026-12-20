"""Application settings, loaded from environment variables (prefix ``AURUM_``)."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AURUM_", env_file=".env", extra="ignore")

    celestrak_base_url: str = "https://celestrak.org"
    http_timeout_seconds: float = 30.0
    # CelesTrak asks clients not to download the same group more than once
    # every two hours; elements only change a few times per day anyway.
    cache_ttl_minutes: int = Field(default=120, ge=120)
    cache_dir: Path = Path(".cache/celestrak")
    cors_origins: list[str] = Field(default_factory=list)
    # When set and present, the built frontend is served from "/".
    frontend_dist: Path | None = None
    user_agent: str = "aurum-orbit/0.1 (open-source satellite viewer)"

    @property
    def cache_ttl(self) -> timedelta:
        return timedelta(minutes=self.cache_ttl_minutes)
