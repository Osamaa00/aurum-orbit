from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest

from app.cache.memory_cache import InMemoryCache
from app.domain.datasets import DatasetRegistry
from app.domain.errors import DataUnavailableError, UnknownDatasetError
from app.domain.models import Dataset
from app.services.satellite_service import SatelliteService
from tests.conftest import FakeClock, FakeProvider

TTL = timedelta(hours=2)


def make_service(provider: FakeProvider, clock: FakeClock, **kwargs: Any) -> SatelliteService:
    return SatelliteService(
        provider=provider,
        cache=InMemoryCache(),
        registry=kwargs.pop("registry", DatasetRegistry()),
        ttl=TTL,
        clock=clock,
        **kwargs,
    )


async def test_snapshot_fetches_once_within_ttl(
    make_provider: Callable[..., FakeProvider], fake_clock: FakeClock
) -> None:
    provider = make_provider()
    service = make_service(provider, fake_clock)

    first = await service.snapshot("active")
    fake_clock.advance(minutes=119)
    second = await service.snapshot("active")

    assert provider.calls == ["active"]
    assert first is second  # memoized, not rebuilt
    assert len(first.satellites) == 13
    assert not first.stale


async def test_snapshot_refreshes_after_ttl(
    make_provider: Callable[..., FakeProvider], fake_clock: FakeClock
) -> None:
    provider = make_provider()
    service = make_service(provider, fake_clock)
    await service.snapshot("active")
    fake_clock.advance(minutes=121)
    await service.snapshot("active")
    assert provider.calls == ["active", "active"]


async def test_serves_stale_data_on_upstream_failure_and_backs_off(
    make_provider: Callable[..., FakeProvider], fake_clock: FakeClock
) -> None:
    provider = make_provider()
    service = make_service(provider, fake_clock)
    await service.snapshot("active")

    provider.fail = True
    fake_clock.advance(hours=3)
    stale = await service.snapshot("active")
    await service.snapshot("active")  # within back-off: no new upstream call

    assert stale.stale
    assert len(stale.satellites) == 13
    assert provider.calls == ["active", "active"]


async def test_raises_when_nothing_cached_and_upstream_down(
    make_provider: Callable[..., FakeProvider], fake_clock: FakeClock
) -> None:
    provider = make_provider()
    provider.fail = True
    with pytest.raises(DataUnavailableError):
        await make_service(provider, fake_clock).snapshot("active")


async def test_unknown_dataset(
    make_provider: Callable[..., FakeProvider], fake_clock: FakeClock
) -> None:
    with pytest.raises(UnknownDatasetError):
        await make_service(make_provider(), fake_clock).snapshot("nope")


async def test_multi_group_dataset_merges_dedupes_and_skips_invalid(
    sample_records: list[dict[str, Any]], fake_clock: FakeClock
) -> None:
    registry = DatasetRegistry(
        [Dataset(id="mix", label="Mix", description="", source_groups=("a", "b", "missing"))]
    )
    provider = FakeProvider(
        {"a": sample_records[:5], "b": [*sample_records[3:8], {"OBJECT_NAME": "broken"}]}
    )
    snapshot = await make_service(provider, fake_clock, registry=registry).snapshot("mix")

    assert len(snapshot.satellites) == 8
    assert len({s.norad_id for s in snapshot.satellites}) == 8
    assert snapshot.stale  # one source group was unavailable
