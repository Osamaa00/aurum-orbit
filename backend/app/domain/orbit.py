"""Pure orbital-mechanics helpers used to enrich raw elements.

All functions are side-effect free so they can be unit tested in isolation.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass

from app.domain.models import Constellation, OmmRecord, OrbitClass, Satellite

MU_EARTH_KM3_S2 = 398_600.4418
EARTH_EQUATORIAL_RADIUS_KM = 6_378.137
LEO_MAX_APOGEE_KM = 2_000.0
GEO_PERIOD_RANGE_MIN = (1_300.0, 1_600.0)
GEO_MAX_ECCENTRICITY = 0.1
HEO_MIN_ECCENTRICITY = 0.25


@dataclass(frozen=True, slots=True)
class OrbitShape:
    period_min: float
    semi_major_axis_km: float
    apogee_km: float
    perigee_km: float


def orbit_shape(mean_motion_rev_per_day: float, eccentricity: float) -> OrbitShape:
    """Derive period and apsis altitudes from mean motion and eccentricity."""
    if mean_motion_rev_per_day <= 0:
        raise ValueError("mean motion must be positive")
    n_rad_s = mean_motion_rev_per_day * 2 * math.pi / 86_400
    a = (MU_EARTH_KM3_S2 / n_rad_s**2) ** (1 / 3)
    return OrbitShape(
        period_min=1_440 / mean_motion_rev_per_day,
        semi_major_axis_km=a,
        apogee_km=a * (1 + eccentricity) - EARTH_EQUATORIAL_RADIUS_KM,
        perigee_km=a * (1 - eccentricity) - EARTH_EQUATORIAL_RADIUS_KM,
    )


def classify_orbit(shape: OrbitShape, eccentricity: float) -> OrbitClass:
    if eccentricity >= HEO_MIN_ECCENTRICITY:
        return OrbitClass.HEO
    if shape.apogee_km < LEO_MAX_APOGEE_KM:
        return OrbitClass.LEO
    low, high = GEO_PERIOD_RANGE_MIN
    if low <= shape.period_min <= high and eccentricity < GEO_MAX_ECCENTRICITY:
        return OrbitClass.GEO
    if shape.period_min < low:
        return OrbitClass.MEO
    return OrbitClass.HEO


# Ordered: the first matching rule wins.
_CONSTELLATION_RULES: tuple[tuple[Constellation, re.Pattern[str]], ...] = (
    (Constellation.STATIONS, re.compile(r"^(ISS|CSS) \(|^TIANGONG")),
    (Constellation.STARLINK, re.compile(r"^STARLINK")),
    (Constellation.ONEWEB, re.compile(r"^ONEWEB")),
    (Constellation.KUIPER, re.compile(r"^KUIPER")),
    (Constellation.CHINA_MEGA, re.compile(r"^(QIANFAN|HULIANWANG)")),
    (
        Constellation.GNSS,
        re.compile(r"^(NAVSTAR|GPS |BEIDOU|GSAT0\d|GALILEO)|GLONASS|^IRNSS|^QZS"),
    ),
)


def classify_constellation(name: str) -> Constellation:
    upper = name.upper()
    for constellation, pattern in _CONSTELLATION_RULES:
        if pattern.search(upper):
            return constellation
    return Constellation.OTHER


def to_satellite(record: OmmRecord) -> Satellite:
    shape = orbit_shape(record.MEAN_MOTION, record.ECCENTRICITY)
    return Satellite(
        norad_id=record.NORAD_CAT_ID,
        name=record.OBJECT_NAME.strip(),
        intl_designator=record.OBJECT_ID,
        orbit_class=classify_orbit(shape, record.ECCENTRICITY),
        constellation=classify_constellation(record.OBJECT_NAME),
        period_min=round(shape.period_min, 3),
        apogee_km=round(shape.apogee_km, 1),
        perigee_km=round(shape.perigee_km, 1),
        inclination_deg=record.INCLINATION,
        epoch=record.EPOCH,
        omm=record.as_payload(),
    )
