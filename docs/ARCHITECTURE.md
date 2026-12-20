# Architecture

## Goals and constraints

| Requirement | How it is met |
|---|---|
| Show every tracked satellite in real time | SGP4 runs client-side for the whole catalog (~17k objects) |
| Smooth at 60 fps | Propagation in a Web Worker; one GPU draw call; shader-side extrapolation |
| Be a good citizen to CelesTrak | Backend cache with a 2-hour floor, file-backed, single-flight, stale-on-error |
| Easy to extend with new data sources | Provider port with a CelesTrak adapter; datasets declared in one registry |
| Testable | Pure domain functions, injected dependencies, fakes for I/O on both sides |

## System overview

```
Browser                                              Server (FastAPI)
┌─────────────────────────────────────────┐          ┌──────────────────────────────────┐
│ UI components (vanilla TS)              │          │ api/routes.py   HTTP, ETag, gzip │
│   read Store, call actions              │          │        │                         │
│ App (controller / composition root)     │  /api    │ services/SatelliteService        │
│   Store (observer)  SimulationClock     │◄────────►│   cache-aside, single-flight,    │
│   ApiClient                             │          │   stale-on-error, back-off       │
│ Scene (Three.js)                        │          │        │                │        │
│   Earth  SatelliteLayer  OrbitPath      │          │ providers/        cache/         │
│   Picker  SelectionMarker               │          │  CelesTrakProvider FileCache      │
│ PropagationEngine ──postMessage──► Worker│          │        │                         │
│                       PropagationCore   │          └────────┼─────────────────────────┘
└─────────────────────────────────────────┘                   ▼
                                                     celestrak.org GP API (OMM JSON)
```

## Backend (`backend/app`)

Layered, with dependencies pointing inwards:

- `domain/`: models (`OmmRecord`, `Satellite`, `Dataset`), pure orbit maths
  (`orbit_shape`, `classify_orbit`, `classify_constellation`), the dataset registry and errors.
  No I/O.
- `providers/`: the `OrbitDataProvider` protocol (port) and `CelesTrakProvider` (adapter).
  The adapter validates group names and response shape, since CelesTrak returns some errors
  as HTTP 200 with plain text.
- `cache/`: the `CacheRepository` protocol with `FileCache` (atomic writes, survives restarts)
  and `InMemoryCache` (tests).
- `services/SatelliteService`: the use case. For each upstream group it does a cache-aside read
  with a TTL, holds one lock per group so a cold cache triggers one fetch, serves stale data if
  upstream fails, and backs off for 5 minutes before retrying. Validated and enriched snapshots
  are memoized per upstream version.
- `api/`: routes, response schemas and `SnapshotEncoder`, which serializes and gzips each
  snapshot once (the active set is ~8 MB of JSON, ~1.5 MB gzipped) and answers
  `If-None-Match` with 304.
- `main.py`: `create_app()` factory and composition root. Tests inject fake providers and caches.

### API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Liveness |
| GET | `/api/datasets` | Available layers |
| GET | `/api/datasets/{id}/satellites` | Satellites with OMM elements and derived fields. `ETag`, `X-Data-Stale`, gzip. 404 unknown id, 503 when no data at all |

Each satellite carries the raw OMM record (passed straight to `satellite.js`) plus
`orbit_class`, `constellation`, `period_min`, `apogee_km`, `perigee_km`.

## Frontend (`frontend/src`)

- `domain/`: DTO types mirroring the backend, catalog merging, filtering and search. Pure.
- `sim/`
  - `SimulationClock`: simulated time at an adjustable rate, rebased on every change so time never jumps.
  - `PropagationCore`: SGP4 over the catalog into flat `Float32Array`s. Pure and synchronous, unit tested.
  - `propagation.worker.ts` + `protocol.ts`: typed message protocol; buffers are transferred, not copied.
  - `PropagationEngine`: main-thread facade. Self-pacing loop (next frame requested when the
    previous one returns, at most every 50 ms); request/response correlation for `load` and `orbit`.
- `scene/`
  - `SatelliteLayer`: one `THREE.Points` draw call. Vertex shader computes
    `position + velocity * dt`, so motion is smooth at any time rate between worker frames.
    Highlighting uses `gl_VertexID`, avoiding per-frame attribute writes.
  - `Earth`: custom shader (night lights in gold, Sun-driven terminator, rim light), coastlines
    and graticule in the Earth-fixed group rotated by GMST, plus an atmosphere glow.
  - `Picker`: CPU picking by projecting points to screen space, with an Earth-occlusion ray test.
  - `SceneManager`: renderer, camera, orbit controls, bloom, render loop and third-person follow.
- `app/`: `Store` (observer pattern with slice selectors), `AppState`, and `App`, the
  controller that reacts to state changes and wires everything together.
- `ui/`: small DOM components. Text is always inserted as text, never as HTML.

### Coordinate frames

SGP4 outputs TEME, used here as inertial ECI (Z towards the North Pole), in km. The scene is
Three.js (Y up) in Earth radii: `scene = (x, z, -y) / 6371`. The satellites stay in the
inertial frame, so orbits are fixed ellipses, and the Earth mesh is rotated about Y by GMST.

## Deployment

- Vercel: static frontend plus `api/index.py`, a thin adapter that puts `backend/` on the import
  path, points the cache at `/tmp` and exposes the same `create_app()` application. The CDN
  (`s-maxage=7200, stale-while-revalidate`) is the shared cache, because function instances
  are short-lived.
- Docker (and Render via `render.yaml`): one long-running process serving API and frontend,
  with the file cache on a volume.

## Testing

- Backend (pytest): orbit maths, constellation rules, provider error handling via
  `httpx.MockTransport`, cache round-trip and path-safety, service TTL / stale / back-off /
  merge behaviour with a fake clock, and API contract tests including ETag and gzip.
- Frontend (vitest): clock, filters and search, catalog merging, store, SGP4 sanity
  (ISS altitude and speed, GEO radius, decay detection, closed orbit), engine with an
  in-process fake worker, API client errors.

## Extending

- New layer from CelesTrak: add a `Dataset` to `backend/app/domain/datasets.py`.
- New source (e.g. Space-Track, full debris catalog): implement `OrbitDataProvider` and wire it in `main.py`.
- Other Earth-observation data (Sentinel-5P, FIRMS, etc.): add a separate provider and API
  route, and a new scene layer that draws onto the Earth-fixed group.
