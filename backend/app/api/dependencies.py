from __future__ import annotations

from dataclasses import dataclass

from fastapi import Request

from app.api.encoding import SnapshotEncoder
from app.services.satellite_service import SatelliteService


@dataclass(frozen=True, slots=True)
class Container:
    """Composition root contents, stored on ``app.state``."""

    satellite_service: SatelliteService
    encoder: SnapshotEncoder


def get_container(request: Request) -> Container:
    container: Container = request.app.state.container
    return container


def get_service(request: Request) -> SatelliteService:
    return get_container(request).satellite_service


def get_encoder(request: Request) -> SnapshotEncoder:
    return get_container(request).encoder
