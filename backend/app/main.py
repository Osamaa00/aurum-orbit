"""Composition root: wires settings, adapters and services into a FastAPI app."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.dependencies import Container
from app.api.encoding import SnapshotEncoder
from app.api.routes import router
from app.cache.base import CacheRepository
from app.cache.file_cache import FileCache
from app.config import Settings
from app.domain.datasets import DatasetRegistry
from app.providers.base import OrbitDataProvider
from app.providers.celestrak import CelesTrakProvider
from app.services.satellite_service import SatelliteService

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def create_app(
    settings: Settings | None = None,
    provider: OrbitDataProvider | None = None,
    cache: CacheRepository | None = None,
) -> FastAPI:
    """Build the app. Tests pass fakes for ``provider`` and ``cache``."""
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds,
            headers={"User-Agent": settings.user_agent},
            follow_redirects=True,
        ) as client:
            service = SatelliteService(
                provider=provider or CelesTrakProvider(client, settings.celestrak_base_url),
                cache=cache or FileCache(settings.cache_dir),
                registry=DatasetRegistry(),
                ttl=settings.cache_ttl,
            )
            app.state.container = Container(satellite_service=service, encoder=SnapshotEncoder())
            yield

    app = FastAPI(title="Aurum Orbit API", version="0.1.0", lifespan=lifespan)
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["GET"],
            allow_headers=["If-None-Match"],
            expose_headers=["ETag", "X-Data-Stale"],
        )
    app.include_router(router)

    if settings.frontend_dist and settings.frontend_dist.is_dir():
        app.mount("/", StaticFiles(directory=settings.frontend_dist, html=True), name="frontend")
    return app


app = create_app()
