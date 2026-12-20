"""JSON-file cache so upstream data survives restarts.

Surviving restarts matters: CelesTrak throttles clients that re-download
unchanged data, and a dev server restarts often.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

from app.cache.base import CacheEntry

logger = logging.getLogger(__name__)
_SAFE_KEY = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")


class FileCache:
    def __init__(self, directory: Path) -> None:
        self._dir = directory

    def _path(self, key: str) -> Path:
        if not _SAFE_KEY.match(key):
            raise ValueError(f"Unsafe cache key: {key!r}")
        return self._dir / f"{key.replace(':', '__')}.json"

    async def get(self, key: str) -> CacheEntry | None:
        return await asyncio.to_thread(self._read, key)

    async def set(self, entry: CacheEntry) -> None:
        await asyncio.to_thread(self._write, entry)

    def _read(self, key: str) -> CacheEntry | None:
        path = self._path(key)
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return CacheEntry(
                key=key,
                fetched_at=datetime.fromisoformat(raw["fetched_at"]),
                payload=raw["payload"],
            )
        except FileNotFoundError:
            return None
        except (ValueError, KeyError, TypeError) as exc:
            logger.warning("Ignoring corrupt cache file %s: %s", path, exc)
            return None

    def _write(self, entry: CacheEntry) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        path = self._path(entry.key)
        body = json.dumps(
            {"fetched_at": entry.fetched_at.isoformat(), "payload": entry.payload},
            separators=(",", ":"),
        )
        # Write then rename so a crash never leaves a half-written file.
        fd, tmp = tempfile.mkstemp(dir=self._dir, suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(body)
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
