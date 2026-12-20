from __future__ import annotations

from app.cache.base import CacheEntry


class InMemoryCache:
    """Process-local cache; handy for tests and single-process dev runs."""

    def __init__(self) -> None:
        self._entries: dict[str, CacheEntry] = {}

    async def get(self, key: str) -> CacheEntry | None:
        return self._entries.get(key)

    async def set(self, entry: CacheEntry) -> None:
        self._entries[entry.key] = entry
