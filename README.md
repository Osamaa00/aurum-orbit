# Aurum Orbit

A real-time, god's-eye 3D view of every tracked satellite orbiting Earth, in black and gold.

Live at **https://aurum-orbit.vercel.app**.

![Aurum Orbit](docs/screenshot.png)

Positions are computed live in your browser with the SGP4 orbit model from public
orbital elements published by [CelesTrak](https://celestrak.org). About 17,000 active
satellites render at 60 fps as a single GPU point cloud.

## Features

- Free camera: drag to orbit, scroll to zoom, follow any satellite in third person (`F`).
  When idle, the view drifts slowly around the globe; any click, drag, zoom or key stops it.
- Live positions for every active satellite, recomputed ~20 times per second in a Web Worker.
- Time control: pause, 1x to 3600x, jump to any UTC instant, back to live (`Now`).
- Click or search (`/`) a satellite for live altitude, speed, lat/lon and orbit facts,
  plus its full orbit drawn as a fading gold trail.
- Layers: active satellites, last 30 days of launches, major debris clouds.
- Filters by orbit regime (LEO, MEO, GEO, HEO) and constellation (Starlink, OneWeb, Kuiper,
  Qianfan/Guowang, GNSS, stations).
- Night side of the Earth shows city lights in gold; day/night follows the real Sun.

## Quick start (development)

Requirements: Python 3.12+ with [uv](https://docs.astral.sh/uv/), Node 22+.

```bash
cd backend && uv sync && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the backend.

## Deploy

### Vercel (recommended)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Osamaa00/aurum-orbit)

Import the repository on vercel.com with the default settings; `vercel.json` does the rest:

- `"framework": "vite"` pins the preset: without it Vercel detects FastAPI from
  `requirements.txt`, routes every path (including `/`) to the Python function and
  skips installing `requirements.txt`;
- the frontend is built from `frontend/` and served as static files;
- `api/index.py` runs the FastAPI app as a Python function for every `/api/*` request;
- Vercel's CDN caches API responses for 2 hours (`s-maxage`), which keeps requests to
  CelesTrak within their usage guidance even though functions keep no state.

The satellite list is sent gzipped (about 1.5 MB), below Vercel's 4.5 MB response limit.
After changing backend dependencies, regenerate `requirements.txt` (command at its top).

### Render

`render.yaml` defines one Docker web service from the `Dockerfile`: on render.com choose
New, Blueprint, and pick this repository.

## Production (Docker)

```bash
docker build -t aurum-orbit .
```

```bash
docker run -p 8000:8000 -v aurum-cache:/data aurum-orbit
```

One container serves both the API and the built frontend on port 8000. Mount `/data` so the
orbital-element cache survives restarts.

## Tests and checks

```bash
cd backend && uv run pytest && uv run ruff check . && uv run mypy app
```

```bash
cd frontend && npm test && npm run typecheck
```

## Configuration

Backend settings come from environment variables prefixed `AURUM_` (see `backend/app/config.py`):

| Variable | Default | Purpose |
|---|---|---|
| `AURUM_CACHE_TTL_MINUTES` | `120` | Minimum 120: CelesTrak asks clients not to re-download a group more often |
| `AURUM_CACHE_DIR` | `.cache/celestrak` | Where downloaded element sets are cached |
| `AURUM_FRONTEND_DIST` | unset | Serve the built frontend from this folder |
| `AURUM_CORS_ORIGINS` | `[]` | JSON list of allowed origins, if the frontend is hosted elsewhere |

## Data and credits

- Orbital elements: CelesTrak GP data (OMM format). Please respect their
  [usage guidance](https://celestrak.org/NORAD/documentation/gp-data-formats.php); the backend
  caches each group for at least 2 hours and backs off when CelesTrak is unavailable.
- Night lights and land mask textures: NASA Earth Observatory (public domain), via the three.js examples.
- Coastlines: Natural Earth (public domain), via the `world-atlas` package.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.
