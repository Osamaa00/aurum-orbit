from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.cache.base import CacheEntry
from app.cache.file_cache import FileCache


async def test_roundtrip(tmp_path: Path) -> None:
    cache = FileCache(tmp_path / "c")
    entry = CacheEntry("celestrak:active", datetime(2026, 1, 1, tzinfo=UTC), [{"a": 1}])
    await cache.set(entry)
    assert await cache.get("celestrak:active") == entry
    assert await cache.get("celestrak:other") is None


async def test_corrupt_file_is_ignored(tmp_path: Path) -> None:
    cache = FileCache(tmp_path)
    (tmp_path / "k.json").write_text("{not json")
    assert await cache.get("k") is None


async def test_rejects_path_traversal_keys(tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        await FileCache(tmp_path).get("../../etc/passwd")
