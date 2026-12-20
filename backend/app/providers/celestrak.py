"""Adapter for the CelesTrak GP (general perturbations) API."""

from __future__ import annotations

import logging
import re
from typing import Any

import httpx

from app.domain.errors import ProviderError

logger = logging.getLogger(__name__)

_GROUP_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")


class CelesTrakProvider:
    name = "celestrak"

    def __init__(self, client: httpx.AsyncClient, base_url: str = "https://celestrak.org") -> None:
        self._client = client
        self._base_url = base_url.rstrip("/")

    async def fetch_group(self, group: str) -> list[dict[str, Any]]:
        if not _GROUP_NAME.match(group):
            raise ProviderError(f"Invalid group name: {group!r}")

        url = f"{self._base_url}/NORAD/elements/gp.php"
        try:
            response = await self._client.get(url, params={"GROUP": group, "FORMAT": "json"})
        except httpx.HTTPError as exc:
            raise ProviderError(f"CelesTrak request failed for {group}: {exc}") from exc

        if response.status_code != httpx.codes.OK:
            raise ProviderError(
                f"CelesTrak returned HTTP {response.status_code} for {group}: "
                f"{response.text[:200]!r}"
            )

        # CelesTrak answers some errors (unknown group, throttling) with
        # HTTP 200 and a plain-text message, so validate the body shape.
        try:
            payload = response.json()
        except ValueError as exc:
            raise ProviderError(
                f"CelesTrak sent non-JSON for {group}: {response.text[:200]!r}"
            ) from exc

        if not isinstance(payload, list):
            raise ProviderError(f"CelesTrak sent unexpected JSON for {group}")

        logger.info("Fetched %d records for group %s", len(payload), group)
        return [item for item in payload if isinstance(item, dict)]
