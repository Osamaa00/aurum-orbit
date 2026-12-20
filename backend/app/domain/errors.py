class OrbitDataError(Exception):
    """Base class for errors in this application."""


class ProviderError(OrbitDataError):
    """The upstream data source failed or returned something unusable."""


class DataUnavailableError(OrbitDataError):
    """No usable data, fresh or stale, could be produced for a request."""


class UnknownDatasetError(OrbitDataError):
    def __init__(self, dataset_id: str) -> None:
        super().__init__(f"Unknown dataset: {dataset_id}")
        self.dataset_id = dataset_id
