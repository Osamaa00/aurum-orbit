import gzip
import json
from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient

from app.cache.memory_cache import InMemoryCache
from app.config import Settings
from app.main import create_app
from tests.conftest import FakeProvider


@pytest.fixture
def provider(make_provider: Callable[..., FakeProvider]) -> FakeProvider:
    return make_provider()


@pytest.fixture
def client(provider: FakeProvider) -> Iterator[TestClient]:
    app = create_app(Settings(), provider=provider, cache=InMemoryCache())
    with TestClient(app) as test_client:
        yield test_client


def test_health(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}


def test_list_datasets(client: TestClient) -> None:
    body = client.get("/api/datasets").json()
    assert [d["id"] for d in body] == ["active", "recent", "debris"]
    assert body[0]["default_enabled"] is True


def test_satellites_payload_and_conditional_get(client: TestClient) -> None:
    response = client.get("/api/datasets/active/satellites")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 13
    sat = body["satellites"][0]
    assert {"norad_id", "name", "orbit_class", "constellation", "omm"} <= sat.keys()
    assert response.headers["X-Data-Stale"] == "false"
    assert "s-maxage=7200" in response.headers["Cache-Control"]

    etag = response.headers["ETag"]
    again = client.get("/api/datasets/active/satellites", headers={"If-None-Match": etag})
    assert again.status_code == 304


def test_gzip_is_used_when_accepted(client: TestClient) -> None:
    response = client.get("/api/datasets/active/satellites", headers={"Accept-Encoding": "gzip"})
    assert response.headers["Content-Encoding"] == "gzip"
    assert response.headers["Vary"] == "Accept-Encoding"
    assert json.loads(response.content)["count"] == 13  # client decoded the gzip body


def test_identity_encoding_when_gzip_not_accepted(client: TestClient) -> None:
    response = client.get(
        "/api/datasets/active/satellites", headers={"Accept-Encoding": "identity"}
    )
    assert "Content-Encoding" not in response.headers
    assert not response.content.startswith(gzip.compress(b"")[:2])


def test_unknown_dataset_is_404(client: TestClient) -> None:
    assert client.get("/api/datasets/nope/satellites").status_code == 404


def test_invalid_dataset_id_is_422(client: TestClient) -> None:
    assert client.get("/api/datasets/BAD_ID/satellites").status_code == 422


def test_upstream_outage_without_cache_is_503(client: TestClient, provider: FakeProvider) -> None:
    provider.fail = True
    assert client.get("/api/datasets/active/satellites").status_code == 503
