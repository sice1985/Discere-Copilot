"""Unified Cloud-Native FastAPI application for Discere · Copiloto Multimodal Educativo (GCP)."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import activities, analytics, auth, health, submissions
from app.core.config import REPO_ROOT, get_settings
from app.core.telemetry import configure_telemetry
from app.models.database import SessionLocal, init_db
from app.models.seed import seed_initial_data

logger = logging.getLogger("discere.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize relational schema and load rich seed data automatically if empty."""
    settings = get_settings()
    init_db()
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()

    logger.info(
        "Discere · Copiloto Multimodal Educativo started",
        extra={
            "structured": {
                "database_backend": settings.database_backend,
                "storage_backend": settings.storage_backend,
                "primary_model": settings.gemini_primary_model,
                "environment": settings.environment,
            }
        },
    )
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    configure_telemetry()

    app = FastAPI(
        title="Discere · Copiloto Multimodal Educativo API (Google Cloud)",
        description=(
            "Plataforma educativa multimodal Cloud-Native para Primaria (3ro a 6to) en Uruguay. "
            "Historia A: Producción Escrita + Chat Socrático. Historia B: Fluidez Lectora en Voz Alta."
        ),
        version=settings.app_version,
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # OWASP Security Headers + Structured Request Logging Middleware
    @app.middleware("http")
    async def security_and_observability_middleware(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        latency_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "microphone=(self), camera=(self)"
        if settings.x_frame_options and settings.x_frame_options.upper() != "DISABLE":
            response.headers["X-Frame-Options"] = settings.x_frame_options
        response.headers["Content-Security-Policy"] = (
            f"frame-ancestors {settings.lti_allowed_frame_ancestors};"
        )

        if not request.url.path.startswith("/health"):
            logger.info(
                "http_request",
                extra={
                    "structured": {
                        "http_method": request.method,
                        "http_path": request.url.path,
                        "status_code": response.status_code,
                        "latency_ms": latency_ms,
                    }
                },
            )
        return response

    # Mount domain routers
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(activities.router)
    app.include_router(submissions.router)
    app.include_router(analytics.router)

    # Mount OpenTelemetry FastAPI instrumentation
    configure_telemetry(app)

    # Automatic SPA serving for unified Cloud Run container when frontend/dist exists
    frontend_dist = (REPO_ROOT / "frontend" / "dist").resolve()
    if frontend_dist.exists() and (frontend_dist / "index.html").exists():
        assets_dir = frontend_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str):
            if full_path.startswith(("api/", "health/")):
                return JSONResponse(status_code=404, content={"detail": "Endpoint not found."})
            candidate = (frontend_dist / full_path).resolve()
            try:
                candidate.relative_to(frontend_dist)
                if candidate.is_file():
                    return FileResponse(str(candidate))
            except ValueError:
                pass
            return FileResponse(str(frontend_dist / "index.html"))
    else:
        @app.get("/", include_in_schema=False)
        async def root_info():
            return {
                "service": settings.app_name,
                "version": settings.app_version,
                "docs": "/docs",
                "health": "/health/readiness",
            }

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    cfg = get_settings()
    uvicorn.run("app.main:app", host=cfg.host, port=cfg.port, reload=False)
