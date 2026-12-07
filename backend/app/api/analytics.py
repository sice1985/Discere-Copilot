"""Analytics routers for Teacher Roster, Executive Dashboards, and BigQuery ELT Research Export."""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.security import require_permissions
from app.models.database import get_db
from app.models.entities import User
from app.schemas.schemas import ExecutiveDashboardResponse, TeacherRosterResponse
from app.services.analytics_service import (
    build_anonymized_research_export,
    build_executive_dashboard,
    build_teacher_roster,
)

router = APIRouter(prefix="/api/v1/analytics", tags=["Analytics & Research ELT"])


@router.get("/teacher-roster", response_model=TeacherRosterResponse, response_model_by_alias=True)
def get_teacher_roster(
    grado: Optional[str] = Query(default=None),
    tipo_historia: Optional[str] = Query(default=None),
    _actor: Optional[User] = Depends(
        require_permissions({"submissions:review_group"}, allow_unauthenticated_demo=True)
    ),
    db: Session = Depends(get_db),
) -> TeacherRosterResponse:
    return build_teacher_roster(db=db, grado=grado, tipo_historia=tipo_historia)


@router.get("/executive", response_model=ExecutiveDashboardResponse)
def get_executive_dashboard(
    centro: Optional[str] = Query(default=None),
    grado: Optional[str] = Query(default=None),
    _actor: Optional[User] = Depends(
        require_permissions({"analytics:school_view"}, allow_unauthenticated_demo=True)
    ),
    db: Session = Depends(get_db),
) -> ExecutiveDashboardResponse:
    return build_executive_dashboard(db=db, centro=centro, grado=grado)


@router.get("/export-research")
def export_anonymized_research(
    format: Literal["jsonl", "csv"] = Query(default="jsonl"),
    _actor: Optional[User] = Depends(
        require_permissions({"analytics:export_research"}, allow_unauthenticated_demo=True)
    ),
    db: Session = Depends(get_db),
) -> Response:
    """Export 100% anonymized dataset (salted SHA-256, zero PII) ready for Google BigQuery ELT."""
    content, media_type, filename = build_anonymized_research_export(db=db, fmt=format)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Privacy-Compliance": "Ley-18331-Uruguay-SHA256-Salted-Zero-PII",
        },
    )
