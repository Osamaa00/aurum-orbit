from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Response, status

from app.api.dependencies import get_encoder, get_service
from app.api.encoding import SnapshotEncoder
from app.api.schemas import DatasetOut, HealthOut, SatellitesOut
from app.domain.errors import DataUnavailableError, UnknownDatasetError
from app.services.satellite_service import SatelliteService

# Browsers re-check every 5 minutes. Shared caches (a CDN such as Vercel's edge)
# keep a copy for the 2-hour upstream TTL, then serve it stale for up to a day
# while revalidating, so CelesTrak sees at most one request per TTL per region
# even when the server itself keeps no state between invocations.
SNAPSHOT_CACHE_CONTROL = "public, max-age=300, s-maxage=7200, stale-while-revalidate=86400"

router = APIRouter(prefix="/api")

ServiceDep = Annotated[SatelliteService, Depends(get_service)]
EncoderDep = Annotated[SnapshotEncoder, Depends(get_encoder)]


@router.get("/health", response_model=HealthOut)
async def health() -> HealthOut:
    return HealthOut(status="ok")


@router.get("/datasets", response_model=list[DatasetOut])
async def list_datasets(service: ServiceDep, response: Response) -> list[DatasetOut]:
    response.headers["Cache-Control"] = SNAPSHOT_CACHE_CONTROL
    return [DatasetOut.from_domain(d) for d in service.datasets()]


@router.get(
    "/datasets/{dataset_id}/satellites",
    response_model=SatellitesOut,
    responses={304: {"description": "Not modified"}, 404: {}, 503: {}},
)
async def dataset_satellites(
    service: ServiceDep,
    encoder: EncoderDep,
    dataset_id: Annotated[str, Path(pattern=r"^[a-z0-9-]{1,32}$")],
    if_none_match: Annotated[str | None, Header()] = None,
    accept_encoding: Annotated[str | None, Header()] = None,
) -> Response:
    try:
        snapshot = await service.snapshot(dataset_id)
    except UnknownDatasetError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc
    except DataUnavailableError as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Orbital data is temporarily unavailable. Try again in a few minutes.",
        ) from exc

    encoded = encoder.encode(snapshot)
    headers = {
        "ETag": encoded.etag,
        "Cache-Control": SNAPSHOT_CACHE_CONTROL,
        "Vary": "Accept-Encoding",
        "X-Data-Stale": "true" if encoded.stale else "false",
    }
    if if_none_match is not None and encoded.etag in {t.strip() for t in if_none_match.split(",")}:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)

    if accept_encoding and "gzip" in accept_encoding.lower():
        headers["Content-Encoding"] = "gzip"
        return Response(encoded.gzipped, media_type="application/json", headers=headers)
    return Response(encoded.body, media_type="application/json", headers=headers)
