"""Pedagogical activities listing, manual multimodal creation, signed media, and AI generator."""

from __future__ import annotations

import mimetypes
from typing import Annotated, Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BeforeValidator
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import require_permissions
from app.models.database import get_db
from app.models.entities import Activity, User
from app.schemas.schemas import (
    ActivitiesResponse,
    ActivityGenerateRequest,
    ActivityGenerateResponse,
    ActivityOut,
)
from app.services.ai_pedagogical import ai_service
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api/v1/activities", tags=["Activities"])

VALID_GRADES = ("3ro", "4to", "5to", "6to")
DEFAULT_WPM_BY_GRADE = {"3ro": 75, "4to": 90, "5to": 100, "6to": 115}
ALLOWED_ACTIVITY_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".svg", ".gif"}


def _empty_str_to_none(value: Any) -> Any:
    if isinstance(value, str) and not value.strip():
        return None
    return value


OptionalFormInt = Annotated[Optional[int], BeforeValidator(_empty_str_to_none)]


def _infer_mime_type(upload: UploadFile) -> str:
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type != "application/octet-stream":
        return content_type
    guessed, _ = mimetypes.guess_type(upload.filename or "")
    return guessed or "application/octet-stream"


def _serialize_activity(act: Activity) -> ActivityOut:
    attachment_url: Optional[str] = None
    if act.attachment_storage_key:
        attachment_url = storage_service.generate_activity_signed_url(
            activity_id=act.id,
            storage_key=act.attachment_storage_key,
        )
    return ActivityOut(
        id=act.id,
        tipo_historia=act.tipo_historia,  # type: ignore[arg-type]
        grado=act.grado,
        titulo=act.titulo,
        consigna=act.consigna,
        texto_referencia=act.texto_referencia,
        wpm_esperado_min=act.wpm_esperado_min,
        created_by_ai=bool(act.created_by_ai),
        attachment_name=act.attachment_name,
        attachment_mime=act.attachment_mime,
        attachment_url=attachment_url,
    )


@router.get("", response_model=ActivitiesResponse)
def list_activities(
    grado: Optional[str] = Query(default=None),
    tipo_historia: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> ActivitiesResponse:
    query = db.query(Activity)
    if grado:
        query = query.filter(Activity.grado == grado)
    if tipo_historia:
        query = query.filter(Activity.tipo_historia == tipo_historia.upper())
    items = query.order_by(Activity.id.asc()).all()
    return ActivitiesResponse(activities=[_serialize_activity(a) for a in items])


@router.post("", response_model=ActivityGenerateResponse, status_code=status.HTTP_201_CREATED)
async def create_activity_manual(
    tipo_historia: str = Form(...),
    grado: str = Form(...),
    titulo: str = Form(...),
    consigna: str = Form(...),
    texto_referencia: Optional[str] = Form(default=None),
    wpm_esperado_min: OptionalFormInt = Form(default=None),
    archivo: Optional[UploadFile] = File(default=None),
    actor: Optional[User] = Depends(require_permissions({"activities:create"})),
    db: Session = Depends(get_db),
) -> ActivityGenerateResponse:
    """Create a manual pedagogical activity ('Tarea a realizar') with text and/or optional prompt image."""
    settings = get_settings()
    historia = tipo_historia.strip().upper()
    if historia not in ("A", "B"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="tipo_historia debe ser 'A' o 'B'.",
        )

    grado_clean = grado.strip()
    if grado_clean not in VALID_GRADES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="grado debe ser '3ro', '4to', '5to' o '6to'.",
        )

    titulo_clean = titulo.strip()
    if len(titulo_clean) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El título debe tener al menos 2 caracteres.",
        )

    consigna_clean = consigna.strip()
    if len(consigna_clean) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La consigna debe tener al menos 3 caracteres.",
        )

    texto_ref_clean = texto_referencia.strip() if (texto_referencia and texto_referencia.strip()) else None
    resolved_wpm: Optional[int] = None
    if historia == "B":
        resolved_wpm = wpm_esperado_min if wpm_esperado_min is not None else DEFAULT_WPM_BY_GRADE[grado_clean]
        if resolved_wpm < 10 or resolved_wpm > 400:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="wpm_esperado_min debe estar entre 10 y 400.",
            )

    attachment_name: Optional[str] = None
    attachment_mime: Optional[str] = None
    attachment_storage_key: Optional[str] = None

    if archivo is not None:
        raw_bytes = await archivo.read()
        if len(raw_bytes) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="El archivo adjunto supera el límite máximo permitido de 25 MB.",
            )
        if len(raw_bytes) > 0:
            mime_type = _infer_mime_type(archivo)
            ext = (
                "." + archivo.filename.rsplit(".", 1)[-1].lower()
                if (archivo.filename and "." in archivo.filename)
                else ""
            )
            if not (mime_type.startswith("image/") or ext in ALLOWED_ACTIVITY_IMAGE_EXTENSIONS):
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail=f"Formato de imagen no soportado para consigna: {mime_type}",
                )
            storage_key, safe_name = storage_service.save_activity_bytes(
                data=raw_bytes,
                original_filename=archivo.filename or f"consigna_{historia.lower()}.png",
                mime_type=mime_type,
                grado=grado_clean,
                tipo_historia=historia,
            )
            attachment_name = safe_name
            attachment_mime = mime_type
            attachment_storage_key = storage_key

    activity = Activity(
        tipo_historia=historia,
        grado=grado_clean,
        titulo=titulo_clean,
        consigna=consigna_clean,
        texto_referencia=texto_ref_clean,
        wpm_esperado_min=resolved_wpm,
        created_by_ai=False,
        attachment_name=attachment_name,
        attachment_mime=attachment_mime,
        attachment_storage_key=attachment_storage_key,
        created_by_user_id=actor.id if actor else None,
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return ActivityGenerateResponse(activity=_serialize_activity(activity))


@router.get("/{activity_id}/media")
def get_activity_media(
    activity_id: int,
    exp: int = Query(...),
    sig: Optional[str] = Query(default=None),
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    """Serve private activity attachment only when HMAC signature and TTL are valid."""
    signature = sig or token
    if not signature:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Firma temporal ausente.")

    act = db.query(Activity).filter(Activity.id == activity_id).first()
    if not act or not act.attachment_storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Adjunto de actividad no encontrado.")

    if not storage_service.verify_activity_signature(
        activity_id=act.id,
        storage_key=act.attachment_storage_key,
        exp=exp,
        sig=signature,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="URL firmada inválida o expirada.",
        )

    data = storage_service.read_local_bytes(act.attachment_storage_key)
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Archivo multimedia de actividad no encontrado en almacenamiento.",
        )

    return Response(
        content=data,
        media_type=act.attachment_mime or "application/octet-stream",
        headers={
            "Cache-Control": "private, max-age=300",
            "Content-Disposition": f'inline; filename="{act.attachment_name or "actividad"}"',
        },
    )


@router.post("/generate", response_model=ActivityGenerateResponse, status_code=status.HTTP_201_CREATED)
async def generate_activity(
    payload: ActivityGenerateRequest,
    actor: Optional[User] = Depends(require_permissions({"activities:generate_ai"})),
    db: Session = Depends(get_db),
) -> ActivityGenerateResponse:
    """Generate and persist a grade-calibrated pedagogical activity with Gemini (RBAC activities:generate_ai)."""
    draft = await ai_service.generate_activity(
        tipo_historia=payload.tipo_historia,
        grado=payload.grado,
        tematica=payload.tematica,
        dificultad=payload.dificultad,
    )
    activity = Activity(
        tipo_historia=payload.tipo_historia,
        grado=payload.grado,
        titulo=draft["titulo"],
        consigna=draft["consigna"],
        texto_referencia=draft.get("texto_referencia"),
        wpm_esperado_min=draft.get("wpm_esperado_min"),
        created_by_ai=True,
        created_by_user_id=actor.id if actor else None,
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return ActivityGenerateResponse(activity=_serialize_activity(activity))
