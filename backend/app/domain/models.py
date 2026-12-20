"""Domain models: orbital elements as received, and satellites as served."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class OrbitClass(StrEnum):
    LEO = "LEO"  # apogee below 2,000 km
    MEO = "MEO"  # between LEO and geosynchronous
    GEO = "GEO"  # geosynchronous (period ~1 sidereal day, near-circular)
    HEO = "HEO"  # highly elliptical, or beyond geosynchronous


class Constellation(StrEnum):
    STARLINK = "starlink"
    ONEWEB = "oneweb"
    KUIPER = "kuiper"
    CHINA_MEGA = "china_mega"
    GNSS = "gnss"
    STATIONS = "stations"
    OTHER = "other"


class OmmRecord(BaseModel):
    """One CCSDS Orbit Mean-Elements Message, as published by CelesTrak.

    Only the fields needed for SGP4 are validated; anything else is kept so it
    can be passed through to clients unchanged.
    """

    model_config = ConfigDict(extra="allow", frozen=True)

    OBJECT_NAME: str
    OBJECT_ID: str
    EPOCH: str
    MEAN_MOTION: float = Field(gt=0)
    ECCENTRICITY: float = Field(ge=0, lt=1)
    INCLINATION: float
    RA_OF_ASC_NODE: float
    ARG_OF_PERICENTER: float
    MEAN_ANOMALY: float
    NORAD_CAT_ID: int
    ELEMENT_SET_NO: int
    BSTAR: float
    MEAN_MOTION_DOT: float
    MEAN_MOTION_DDOT: float

    def as_payload(self) -> dict[str, Any]:
        return self.model_dump(mode="json")


class Satellite(BaseModel):
    """A satellite as exposed by the API: OMM elements plus derived facts."""

    model_config = ConfigDict(frozen=True)

    norad_id: int
    name: str
    intl_designator: str
    orbit_class: OrbitClass
    constellation: Constellation
    period_min: float
    apogee_km: float
    perigee_km: float
    inclination_deg: float
    epoch: str
    omm: dict[str, Any]


class Dataset(BaseModel):
    """A user-facing layer built from one or more upstream groups."""

    model_config = ConfigDict(frozen=True)

    id: str
    label: str
    description: str
    source_groups: tuple[str, ...]
    default_enabled: bool = False


class DatasetSnapshot(BaseModel):
    model_config = ConfigDict(frozen=True)

    dataset: Dataset
    fetched_at: datetime
    stale: bool
    satellites: tuple[Satellite, ...]
