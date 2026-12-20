from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.domain.models import Dataset, Satellite


class DatasetOut(BaseModel):
    id: str
    label: str
    description: str
    default_enabled: bool

    @classmethod
    def from_domain(cls, dataset: Dataset) -> DatasetOut:
        return cls(
            id=dataset.id,
            label=dataset.label,
            description=dataset.description,
            default_enabled=dataset.default_enabled,
        )


class SatellitesOut(BaseModel):
    dataset: DatasetOut
    fetched_at: datetime
    stale: bool
    count: int
    satellites: list[Satellite]


class HealthOut(BaseModel):
    status: str
