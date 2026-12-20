from typing import Any

import pytest

from app.domain.models import Constellation, OmmRecord, OrbitClass
from app.domain.orbit import classify_constellation, classify_orbit, orbit_shape, to_satellite


def test_orbit_shape_for_iss_like_orbit() -> None:
    shape = orbit_shape(15.5, 0.0005)
    assert shape.period_min == pytest.approx(92.9, abs=0.1)
    assert 400 < shape.perigee_km < 430
    assert shape.apogee_km > shape.perigee_km


def test_orbit_shape_rejects_non_positive_mean_motion() -> None:
    with pytest.raises(ValueError):
        orbit_shape(0, 0.0)


@pytest.mark.parametrize(
    ("mean_motion", "ecc", "expected"),
    [
        (15.5, 0.0005, OrbitClass.LEO),
        (2.0056, 0.01, OrbitClass.MEO),  # GPS
        (1.0027, 0.0002, OrbitClass.GEO),
        (2.0, 0.72, OrbitClass.HEO),  # Molniya
        (0.5, 0.01, OrbitClass.HEO),  # beyond GEO
    ],
)
def test_classify_orbit(mean_motion: float, ecc: float, expected: OrbitClass) -> None:
    assert classify_orbit(orbit_shape(mean_motion, ecc), ecc) is expected


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("ISS (ZARYA)", Constellation.STATIONS),
        ("ISS OBJECT YM", Constellation.OTHER),
        ("STARLINK-1008", Constellation.STARLINK),
        ("ONEWEB-0012", Constellation.ONEWEB),
        ("KUIPER-00042", Constellation.KUIPER),
        ("QIANFAN-12", Constellation.CHINA_MEGA),
        ("NAVSTAR 43 (USA 132)", Constellation.GNSS),
        ("COSMOS 2433 [GLONASS-M]", Constellation.GNSS),
        ("GSAT0101 (GALILEO-PFM)", Constellation.GNSS),
        ("BEIDOU-2 G1", Constellation.GNSS),
        ("INTELSAT 902 (IS-902)", Constellation.OTHER),
    ],
)
def test_classify_constellation(name: str, expected: Constellation) -> None:
    assert classify_constellation(name) is expected


def test_to_satellite_enriches_and_passes_omm_through(
    sample_records: list[dict[str, Any]],
) -> None:
    iss = next(r for r in sample_records if r["OBJECT_NAME"] == "ISS (ZARYA)")
    sat = to_satellite(OmmRecord.model_validate(iss))
    assert sat.norad_id == 25544
    assert sat.orbit_class is OrbitClass.LEO
    assert sat.constellation is Constellation.STATIONS
    assert sat.omm["NORAD_CAT_ID"] == 25544
    assert sat.omm["CLASSIFICATION_TYPE"] == "U"  # extra field kept


def test_sample_fixture_covers_all_orbit_classes(sample_records: list[dict[str, Any]]) -> None:
    classes = {to_satellite(OmmRecord.model_validate(r)).orbit_class for r in sample_records}
    assert classes == set(OrbitClass)
