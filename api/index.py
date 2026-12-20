"""Vercel entry point: exposes the FastAPI app as a Python serverless function.

Vercel routes /api/* here (see vercel.json). The application code lives in
backend/app; this file only adapts it to Vercel's environment.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# Make ``backend/app`` importable as the ``app`` package.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

# The deployment filesystem is read-only apart from /tmp. A cache there only
# lives as long as one function instance; Vercel's CDN is the shared cache
# (see SNAPSHOT_CACHE_CONTROL in app/api/routes.py).
os.environ.setdefault("AURUM_CACHE_DIR", "/tmp/aurum-cache")

from app.main import app

__all__ = ["app"]
