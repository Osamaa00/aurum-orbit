from __future__ import annotations

import json
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from app.domain.errors import ProviderError

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def sample_records() -> list[dict[str, Any]]:
    data: list[dict[str, Any]] = json.loads((FIXTURES / "celestrak_sample.json").read_text())
    return data


class FakeProvider:
    """Test double for OrbitDataProvider that records calls."""

    name = "fake"

    def __init__(self, groups: dict[str, list[dict[str, Any]]]) -> None:
        self.groups = groups
        self.calls: list[str] = []
        self.fail = False

    async def fetch_group(self, group: str) -> list[dict[str, Any]]:
        self.calls.append(group)
        if self.fail:
            raise ProviderError("simulated outage")
        if group not in self.groups:
            raise ProviderError(f"unknown group {group}")
        return self.groups[group]


class FakeClock:
    def __init__(self, start: datetime | None = None) -> None:
        self.now = start or datetime(2026, 12, 20, 12, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **kwargs: float) -> None:
        self.now += timedelta(**kwargs)


@pytest.fixture
def fake_clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def make_provider(sample_records: list[dict[str, Any]]) -> Callable[..., FakeProvider]:
    def factory(**groups: list[dict[str, Any]]) -> FakeProvider:
        return FakeProvider(groups or {"active": sample_records})

    return factory
