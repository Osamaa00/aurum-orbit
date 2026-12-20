"""Use-case layer: turn cached/upstream groups into dataset snapshots.

Responsibilities:
* cache-aside reads with a TTL, so upstream is hit at most once per TTL;
* one in-flight fetch per group (no thundering herd on a cold cache);
* serve stale data when upstream fails, and back off before retrying;
* validate and enrich raw OMM records exactly once per upstream refresh.
"""

from __future__ import annotations

import asyncio
import logging
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from pydantic import ValidationError

from app.cache.base import CacheEntry, CacheRepository
from app.domain.datasets import DatasetRegistry
from app.domain.errors import DataUnavailableError, ProviderError, UnknownDatasetError
from app.domain.models import Dataset, DatasetSnapshot, OmmRecord, Satellite
from app.domain.orbit import to_satellite
from app.providers.base import OrbitDataProvider

logger = logging.getLogger(__name__)

Clock = Callable[[], datetime]


def utc_now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True, slots=True)
class _GroupResult:
    entry: CacheEntry
    stale: bool


class SatelliteService:
    def __init__(
        self,
        provider: OrbitDataProvider,
        cache: CacheRepository,
        registry: DatasetRegistry,
        ttl: timedelta,
        failure_backoff: timedelta = timedelta(minutes=5),
        clock: Clock = utc_now,
    ) -> None:
        self._provider = provider
        self._cache = cache
        self._registry = registry
        self._ttl = ttl
        self._failure_backoff = failure_backoff
        self._clock = clock
        self._locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self._last_failure: dict[str, datetime] = {}
        self._snapshots: dict[str, tuple[tuple[datetime, ...], DatasetSnapshot]] = {}

    def datasets(self) -> list[Dataset]:
        return self._registry.all()

    async def snapshot(self, dataset_id: str) -> DatasetSnapshot:
        dataset = self._registry.get(dataset_id)
        if dataset is None:
            raise UnknownDatasetError(dataset_id)

        outcomes = await asyncio.gather(
            *(self._load_group(g) for g in dataset.source_groups), return_exceptions=True
        )
        results = [o for o in outcomes if isinstance(o, _GroupResult)]
        for outcome in outcomes:
            if isinstance(outcome, BaseException) and not isinstance(outcome, DataUnavailableError):
                raise outcome
        if not results:
            raise DataUnavailableError(f"No data available for dataset {dataset_id}")

        version = tuple(r.entry.fetched_at for r in results)
        stale = any(r.stale for r in results) or len(results) < len(dataset.source_groups)
        memo = self._snapshots.get(dataset_id)
        if memo is not None and memo[0] == version and memo[1].stale == stale:
            return memo[1]

        snapshot = DatasetSnapshot(
            dataset=dataset,
            fetched_at=min(version),
            stale=stale,
            satellites=tuple(self._build_satellites(r.entry for r in results)),
        )
        self._snapshots[dataset_id] = (version, snapshot)
        return snapshot

    async def _load_group(self, group: str) -> _GroupResult:
        key = f"{self._provider.name}:{group}"
        async with self._locks[key]:
            now = self._clock()
            cached = await self._cache.get(key)
            if cached is not None and now - cached.fetched_at < self._ttl:
                return _GroupResult(cached, stale=False)

            last_failure = self._last_failure.get(key)
            if last_failure is not None and now - last_failure < self._failure_backoff:
                return self._fallback(key, cached, "upstream recently failed")

            try:
                payload = await self._provider.fetch_group(group)
            except ProviderError as exc:
                self._last_failure[key] = now
                logger.warning("Upstream fetch failed for %s: %s", key, exc)
                return self._fallback(key, cached, str(exc))

            self._last_failure.pop(key, None)
            entry = CacheEntry(key=key, fetched_at=now, payload=payload)
            await self._cache.set(entry)
            return _GroupResult(entry, stale=False)

    @staticmethod
    def _fallback(key: str, cached: CacheEntry | None, reason: str) -> _GroupResult:
        if cached is None:
            raise DataUnavailableError(f"{key}: {reason}")
        return _GroupResult(cached, stale=True)

    @staticmethod
    def _build_satellites(entries: Iterable[CacheEntry]) -> list[Satellite]:
        seen: set[int] = set()
        satellites: list[Satellite] = []
        skipped = 0
        for entry in entries:
            for raw in entry.payload:
                try:
                    record = OmmRecord.model_validate(raw)
                    satellite = to_satellite(record)
                except (ValidationError, ValueError):
                    skipped += 1
                    continue
                if satellite.norad_id in seen:
                    continue
                seen.add(satellite.norad_id)
                satellites.append(satellite)
        if skipped:
            logger.info("Skipped %d invalid element sets", skipped)
        return satellites
