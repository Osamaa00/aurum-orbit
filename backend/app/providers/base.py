from __future__ import annotations

from typing import Any, Protocol


class OrbitDataProvider(Protocol):
    """Port for any source of orbital elements (CelesTrak, Space-Track, files...)."""

    name: str

    async def fetch_group(self, group: str) -> list[dict[str, Any]]:
        """Return raw OMM dictionaries for one upstream group.

        Raises ``ProviderError`` on any transport or format problem.
        """
        ...
