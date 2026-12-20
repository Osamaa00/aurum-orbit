"""Serialize large snapshots once and reuse the bytes.

The active dataset is ~17k satellites (~8 MB JSON, ~1.3 MB gzipped).
Encoding and compressing that on every request would waste CPU, so the
encoded forms are memoized per snapshot version (its ETag).
"""

from __future__ import annotations

import gzip
import hashlib
from dataclasses import dataclass

from app.api.schemas import DatasetOut, SatellitesOut
from app.domain.models import DatasetSnapshot


@dataclass(frozen=True, slots=True)
class EncodedSnapshot:
    etag: str
    body: bytes
    gzipped: bytes
    stale: bool


class SnapshotEncoder:
    def __init__(self, max_entries: int = 8) -> None:
        self._max_entries = max_entries
        self._memo: dict[str, EncodedSnapshot] = {}

    @staticmethod
    def etag_for(snapshot: DatasetSnapshot) -> str:
        digest = hashlib.sha256(
            f"{snapshot.dataset.id}|{snapshot.fetched_at.isoformat()}|"
            f"{len(snapshot.satellites)}|{snapshot.stale}".encode()
        ).hexdigest()
        return f'"{digest[:20]}"'

    def encode(self, snapshot: DatasetSnapshot) -> EncodedSnapshot:
        etag = self.etag_for(snapshot)
        hit = self._memo.get(etag)
        if hit is not None:
            return hit

        body = (
            SatellitesOut(
                dataset=DatasetOut.from_domain(snapshot.dataset),
                fetched_at=snapshot.fetched_at,
                stale=snapshot.stale,
                count=len(snapshot.satellites),
                satellites=list(snapshot.satellites),
            )
            .model_dump_json()
            .encode()
        )
        encoded = EncodedSnapshot(
            etag=etag, body=body, gzipped=gzip.compress(body, compresslevel=6), stale=snapshot.stale
        )
        if len(self._memo) >= self._max_entries:
            self._memo.pop(next(iter(self._memo)))
        self._memo[etag] = encoded
        return encoded
