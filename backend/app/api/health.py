"""Healthcheck endpoints for Cloud Run / Kubernetes liveness and readiness probes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.database import get_db
from app.schemas.schemas import LivenessOut, ReadinessOut
from app.services.ai_pedagogical import ai_service

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("/liveness", response_model=LivenessOut)
def liveness() -> LivenessOut:
    settings = get_settings()
    return LivenessOut(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
    )


@router.get("/readiness", response_model=ReadinessOut)
def readiness(db: Session = Depends(get_db)) -> ReadinessOut:
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:  # pragma: no cover
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connectivity check failed.",
        ) from exc

    return ReadinessOut(
        status="ready",
        database_backend=settings.database_backend,  # type: ignore[arg-type]
        storage_backend=settings.storage_backend,  # type: ignore[arg-type]
        ai_mode=ai_service.current_ai_mode,
        primary_model=settings.gemini_primary_model,
    )
