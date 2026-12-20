"""Registry of datasets (layers) the viewer can switch on.

Each dataset maps to one or more CelesTrak GP groups. Adding a layer is a
one-line change here; nothing else needs to know about upstream group names.
"""

from __future__ import annotations

from collections.abc import Iterable

from app.domain.models import Dataset

DATASETS: tuple[Dataset, ...] = (
    Dataset(
        id="active",
        label="Active satellites",
        description="Every payload CelesTrak currently lists as operational.",
        source_groups=("active",),
        default_enabled=True,
    ),
    Dataset(
        id="recent",
        label="Launched in last 30 days",
        description="Objects from launches in the past month, including rocket bodies.",
        source_groups=("last-30-days",),
    ),
    Dataset(
        id="debris",
        label="Major debris clouds",
        description=(
            "Fragments from the Fengyun-1C, Cosmos 2251, Iridium 33 and Cosmos 1408 breakups."
        ),
        source_groups=(
            "fengyun-1c-debris",
            "cosmos-2251-debris",
            "iridium-33-debris",
            "cosmos-1408-debris",
        ),
    ),
)


class DatasetRegistry:
    def __init__(self, datasets: Iterable[Dataset] = DATASETS) -> None:
        self._by_id = {d.id: d for d in datasets}

    def all(self) -> list[Dataset]:
        return list(self._by_id.values())

    def get(self, dataset_id: str) -> Dataset | None:
        return self._by_id.get(dataset_id)
