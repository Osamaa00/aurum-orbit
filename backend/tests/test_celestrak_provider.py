import httpx
import pytest

from app.domain.errors import ProviderError
from app.providers.celestrak import CelesTrakProvider


def make_provider(handler: httpx.MockTransport) -> CelesTrakProvider:
    return CelesTrakProvider(httpx.AsyncClient(transport=handler), "https://example.test")


async def test_fetch_group_builds_query_and_parses_list() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=[{"OBJECT_NAME": "X"}, "junk"])

    result = await make_provider(httpx.MockTransport(handler)).fetch_group("stations")
    assert result == [{"OBJECT_NAME": "X"}]
    assert seen[0].url.path == "/NORAD/elements/gp.php"
    assert seen[0].url.params["GROUP"] == "stations"
    assert seen[0].url.params["FORMAT"] == "json"


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(200, text="GP data has not updated since your last successful download"),
        httpx.Response(200, json={"error": "nope"}),
        httpx.Response(403, text="Forbidden"),
    ],
)
async def test_fetch_group_rejects_bad_responses(response: httpx.Response) -> None:
    provider = make_provider(httpx.MockTransport(lambda _: response))
    with pytest.raises(ProviderError):
        await provider.fetch_group("active")


async def test_fetch_group_wraps_transport_errors() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("boom", request=request)

    with pytest.raises(ProviderError):
        await make_provider(httpx.MockTransport(handler)).fetch_group("active")


@pytest.mark.parametrize("group", ["../etc", "ACTIVE", "a b", ""])
async def test_fetch_group_validates_group_name(group: str) -> None:
    provider = make_provider(httpx.MockTransport(lambda _: httpx.Response(200, json=[])))
    with pytest.raises(ProviderError):
        await provider.fetch_group(group)
