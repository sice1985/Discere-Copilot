"""Multimodal submissions, signed evidence serving, Socratic chat, and accessible TTS."""

from __future__ import annotations

import json
import mimetypes
from typing import Annotated, Any, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BeforeValidator
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.security import get_current_user_optional, get_user_permissions
from app.models.database import get_db
from app.models.entities import Activity, ChatMessage, Submission, User
from app.schemas.schemas import (
    ChatMessageOut,
    ChatRequest,
    ChatResponse,
    ErrorDetectado,
    SubmissionDetailOut,
    SubmissionMetrics,
    SubmissionsListResponse,
    SubmissionSummaryOut,
    TtsSpeakRequest,
    TtsSpeakResponse,
)
from app.services.ai_pedagogical import ai_service
from app.services.storage_service import storage_service
from app.services.tts_service import tts_service

router = APIRouter(tags=["Submissions & Multimodal AI"])

ALLOWED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".svg",
    ".gif",
    ".mp3",
    ".wav",
    ".ogg",
    ".webm",
    ".m4a",
    ".mp4",
    ".txt",
}


def _empty_str_to_none(value: Any) -> Any:
    if isinstance(value, str) and not value.strip():
        return None
    return value


OptionalFormInt = Annotated[Optional[int], BeforeValidator(_empty_str_to_none)]


def _serialize_submission(sub: Submission, include_chat: bool = False) -> SubmissionDetailOut | SubmissionSummaryOut:
    student = sub.student
    activity = sub.activity
    evidence_url = storage_service.generate_signed_url(submission_id=sub.id, storage_key=sub.storage_key)

    try:
        preguntas = json.loads(sub.preguntas_socraticas_json or "[]")
    except Exception:
        preguntas = []
    try:
        trancadas = json.loads(sub.palabras_trancadas_json or "[]")
    except Exception:
        trancadas = []
    try:
        raw_errors = json.loads(sub.errores_detectados_json or "[]")
        errores = [ErrorDetectado.model_validate(e) for e in raw_errors]
    except Exception:
        errores = []

    base_kwargs = dict(
        id=sub.id,
        tipo_historia=sub.tipo_historia,
        student_id=sub.student_id,
        student_nombre=student.nombre if student else "Estudiante",
        grado=(student.grado if student and student.grado else (activity.grado if activity else "5to")),
        edad=student.edad if student else None,
        centro=student.centro if student else "Centro Educativo Discere",
        grupo=student.grupo if student else None,
        activity_id=sub.activity_id,
        activity_titulo=activity.titulo if activity else "Actividad",
        texto_referencia=activity.texto_referencia if activity else None,
        file_name=sub.file_name,
        mime_type=sub.mime_type,
        evidence_url=evidence_url,
        transcripcion=sub.transcripcion,
        mensaje_estudiante=sub.mensaje_estudiante,
        preguntas_socraticas=preguntas,
        mensaje_docente=sub.mensaje_docente,
        justificacion_pedagogica=sub.justificacion_pedagogica,
        diagnostico_avance=sub.diagnostico_avance,
        analisis_trazo=sub.analisis_trazo,
        metricas=SubmissionMetrics(
            coherencia_score=sub.coherencia_score,
            ortografia_score=sub.ortografia_score,
            vocabulario_score=sub.vocabulario_score,
            palabras_por_minuto=sub.palabras_por_minuto,
            precision_lectora_pct=sub.precision_lectora_pct,
            pausas_puntuacion_score=sub.pausas_puntuacion_score,
            palabras_trancadas=trancadas,
            errores_detectados=errores,
        ),
        nivel_alerta=sub.nivel_alerta,  # type: ignore[arg-type]
        modo_ia=sub.modo_ia,  # type: ignore[arg-type]
        modelo_utilizado=sub.modelo_utilizado,
        tokens_entrada=sub.tokens_entrada,
        tokens_salida=sub.tokens_salida,
        latencia_ms=sub.latencia_ms,
        created_at=sub.created_at.isoformat() if sub.created_at else "",
    )

    if include_chat:
        chat_items = [
            ChatMessageOut(
                id=m.id,
                role=m.role,  # type: ignore[arg-type]
                content=m.content,
                created_at=m.created_at.isoformat() if m.created_at else "",
            )
            for m in (sub.chat_messages or [])
        ]
        return SubmissionDetailOut(**base_kwargs, chat_messages=chat_items)
    return SubmissionSummaryOut(**base_kwargs)


def _infer_mime_type(upload: UploadFile) -> str:
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type != "application/octet-stream":
        return content_type
    guessed, _ = mimetypes.guess_type(upload.filename or "")
    return guessed or "application/octet-stream"


@router.post("/api/v1/submissions", response_model=SubmissionDetailOut, status_code=status.HTTP_201_CREATED)
async def create_submission(
    activity_id: int = Form(...),
    tipo_historia: str = Form(...),
    student_id: OptionalFormInt = Form(default=None),
    texto_opcional: Optional[str] = Form(default=None),
    archivo: Optional[UploadFile] = File(default=None),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
) -> SubmissionDetailOut:
    """Receive multimodal student evidence (photo/audio/video/text), store privately, and evaluate via Gemini."""
    settings = get_settings()
    historia = tipo_historia.strip().upper()
    if historia not in ("A", "B"):
        raise HTTPException(status_code=400, detail="tipo_historia debe ser 'A' o 'B'.")

    activity = db.query(Activity).filter(Activity.id == activity_id).first()
    if not activity:
        raise HTTPException(status_code=404, detail="Actividad no encontrada.")

    # Resolve student with DB-backed RBAC when authenticated
    student: Optional[User] = None
    if current_user is not None:
        perms = get_user_permissions(current_user, db)
        if student_id is not None and student_id != current_user.id:
            if "submissions:create_for_student" not in perms:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="No tienes permiso para cargar entregas en nombre de otro estudiante (requiere submissions:create_for_student).",
                )
            student = db.query(User).filter(User.id == student_id).first()
        elif student_id is None:
            if current_user.rol == "estudiante" and "submissions:create_own" in perms:
                student = current_user
            elif "submissions:create_for_student" in perms:
                student = (
                    db.query(User)
                    .filter(User.rol == "estudiante", User.grado == activity.grado, User.activo.is_(True))
                    .order_by(User.id.asc())
                    .first()
                    or db.query(User)
                    .filter(User.rol == "estudiante", User.activo.is_(True))
                    .order_by(User.id.asc())
                    .first()
                )
            elif "submissions:create_own" in perms:
                student = current_user
            else:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Tu rol no cuenta con permisos para cargar entregas de tareas realizadas.",
                )
        else:
            if "submissions:create_own" not in perms and "submissions:create_for_student" not in perms:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Tu rol no cuenta con permisos para cargar entregas de tareas realizadas.",
                )
            student = current_user
    else:
        if student_id is not None:
            student = db.query(User).filter(User.id == student_id).first()
        else:
            student = (
                db.query(User)
                .filter(User.rol == "estudiante", User.grado == activity.grado)
                .order_by(User.id.asc())
                .first()
                or db.query(User).filter(User.rol == "estudiante").order_by(User.id.asc()).first()
            )
    if not student:
        raise HTTPException(status_code=404, detail="Estudiante no encontrado.")

    file_bytes: Optional[bytes] = None
    if archivo is not None:
        raw_bytes = await archivo.read()
        if len(raw_bytes) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="El archivo supera el límite máximo permitido de 25 MB.",
            )
        if len(raw_bytes) > 0:
            file_bytes = raw_bytes
        elif not (texto_opcional and texto_opcional.strip()):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El archivo adjunto está vacío.",
            )

    if file_bytes is not None and archivo is not None:
        mime_type = _infer_mime_type(archivo)
        ext = ("." + archivo.filename.rsplit(".", 1)[-1].lower()) if (archivo.filename and "." in archivo.filename) else ""
        if not (
            mime_type.startswith(("image/", "audio/", "video/", "text/"))
            or ext in ALLOWED_EXTENSIONS
        ):
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Formato multimedia no soportado: {mime_type}",
            )
        storage_key, safe_name = storage_service.save_bytes(
            data=file_bytes,
            original_filename=archivo.filename or f"evidencia_{historia}.bin",
            mime_type=mime_type,
            student_id=student.id,
            tipo_historia=historia,
        )
    elif texto_opcional and texto_opcional.strip():
        file_bytes = texto_opcional.strip().encode("utf-8")
        mime_type = "text/plain"
        storage_key, safe_name = storage_service.save_bytes(
            data=file_bytes,
            original_filename=f"borrador_historia_{historia.lower()}.txt",
            mime_type=mime_type,
            student_id=student.id,
            tipo_historia=historia,
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes adjuntar un archivo multimedia (foto/audio/video) o ingresar texto_opcional.",
        )

    evaluation = await ai_service.evaluate_submission(
        tipo_historia=historia,  # type: ignore[arg-type]
        grado=student.grado or activity.grado,
        edad=student.edad,
        student_nombre=student.nombre,
        activity_titulo=activity.titulo,
        consigna=activity.consigna,
        texto_referencia=activity.texto_referencia,
        wpm_esperado_min=activity.wpm_esperado_min,
        file_bytes=file_bytes,
        mime_type=mime_type,
        file_name=safe_name,
        texto_opcional=texto_opcional,
    )

    submission = Submission(
        tipo_historia=historia,
        student_id=student.id,
        activity_id=activity.id,
        file_name=safe_name,
        mime_type=mime_type,
        storage_key=storage_key,
        transcripcion=evaluation.get("transcripcion", ""),
        mensaje_estudiante=evaluation.get("mensaje_estudiante", ""),
        preguntas_socraticas_json=json.dumps(evaluation.get("preguntas_socraticas", []), ensure_ascii=False),
        mensaje_docente=evaluation.get("mensaje_docente", ""),
        justificacion_pedagogica=evaluation.get("justificacion_pedagogica", ""),
        diagnostico_avance=evaluation.get("diagnostico_avance", ""),
        analisis_trazo=evaluation.get("analisis_trazo"),
        coherencia_score=evaluation.get("coherencia_score"),
        ortografia_score=evaluation.get("ortografia_score"),
        vocabulario_score=evaluation.get("vocabulario_score"),
        palabras_por_minuto=evaluation.get("palabras_por_minuto"),
        precision_lectora_pct=evaluation.get("precision_lectora_pct"),
        pausas_puntuacion_score=evaluation.get("pausas_puntuacion_score"),
        palabras_trancadas_json=json.dumps(evaluation.get("palabras_trancadas", []), ensure_ascii=False),
        errores_detectados_json=json.dumps(evaluation.get("errores_detectados", []), ensure_ascii=False),
        nivel_alerta=evaluation.get("nivel_alerta", "Baja"),
        modo_ia=evaluation.get("modo_ia", "simulacion_local"),
        modelo_utilizado=evaluation.get("modelo_utilizado", settings.gemini_primary_model),
        tokens_entrada=int(evaluation.get("tokens_entrada", 0) or 0),
        tokens_salida=int(evaluation.get("tokens_salida", 0) or 0),
        latencia_ms=int(evaluation.get("latencia_ms", 0) or 0),
    )
    db.add(submission)
    db.commit()

    loaded = (
        db.query(Submission)
        .options(
            joinedload(Submission.student),
            joinedload(Submission.activity),
            joinedload(Submission.chat_messages),
        )
        .filter(Submission.id == submission.id)
        .first()
    )
    assert loaded is not None
    result = _serialize_submission(loaded, include_chat=True)
    assert isinstance(result, SubmissionDetailOut)
    return result


@router.get("/api/v1/submissions", response_model=SubmissionsListResponse)
def list_submissions(
    tipo_historia: Optional[str] = Query(default=None),
    nivel_alerta: Optional[str] = Query(default=None),
    grado: Optional[str] = Query(default=None),
    student_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
) -> SubmissionsListResponse:
    query = (
        db.query(Submission)
        .join(User, Submission.student_id == User.id)
        .options(joinedload(Submission.student), joinedload(Submission.activity))
    )
    if tipo_historia:
        query = query.filter(Submission.tipo_historia == tipo_historia.strip().upper())
    if nivel_alerta:
        query = query.filter(Submission.nivel_alerta == nivel_alerta.strip().capitalize())
    if grado:
        query = query.filter(User.grado == grado)
    if student_id is not None:
        query = query.filter(Submission.student_id == student_id)

    items = query.order_by(Submission.created_at.desc(), Submission.id.desc()).all()
    return SubmissionsListResponse(
        submissions=[_serialize_submission(s, include_chat=False) for s in items]
    )


@router.get("/api/v1/submissions/{submission_id}", response_model=SubmissionDetailOut)
def get_submission_detail(submission_id: int, db: Session = Depends(get_db)) -> SubmissionDetailOut:
    sub = (
        db.query(Submission)
        .options(
            joinedload(Submission.student),
            joinedload(Submission.activity),
            joinedload(Submission.chat_messages),
        )
        .filter(Submission.id == submission_id)
        .first()
    )
    if not sub:
        raise HTTPException(status_code=404, detail="Entrega no encontrada.")
    result = _serialize_submission(sub, include_chat=True)
    assert isinstance(result, SubmissionDetailOut)
    return result


@router.get("/api/v1/submissions/{submission_id}/media")
def get_submission_media(
    submission_id: int,
    exp: int = Query(...),
    sig: Optional[str] = Query(default=None),
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    """Serve private local evidence only when HMAC signature and 10-min TTL are valid."""
    signature = sig or token
    if not signature:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Firma temporal ausente.")

    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Entrega no encontrada.")

    if not storage_service.verify_local_signature(
        submission_id=sub.id,
        storage_key=sub.storage_key,
        exp=exp,
        sig=signature,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="URL firmada inválida o expirada.",
        )

    data = storage_service.read_local_bytes(sub.storage_key)
    if data is None:
        raise HTTPException(status_code=404, detail="Archivo multimedia no encontrado en almacenamiento.")

    return Response(
        content=data,
        media_type=sub.mime_type,
        headers={
            "Cache-Control": "private, max-age=300",
            "Content-Disposition": f'inline; filename="{sub.file_name}"',
        },
    )


@router.post("/api/v1/submissions/{submission_id}/chat", response_model=ChatResponse)
async def post_socratic_chat(
    submission_id: int,
    payload: ChatRequest,
    db: Session = Depends(get_db),
) -> ChatResponse:
    """Continue a Socratic conversation grounded on the student's draft without rewriting it."""
    sub = (
        db.query(Submission)
        .options(
            joinedload(Submission.student),
            joinedload(Submission.activity),
            joinedload(Submission.chat_messages),
        )
        .filter(Submission.id == submission_id)
        .first()
    )
    if not sub:
        raise HTTPException(status_code=404, detail="Entrega no encontrada.")

    history = [{"role": m.role, "content": m.content} for m in sub.chat_messages]
    user_msg = ChatMessage(
        submission_id=sub.id,
        role="user",
        content=payload.message.strip(),
        modelo_utilizado=None,
        tokens_usados=0,
    )
    db.add(user_msg)
    db.flush()

    reply_text, model_used, tokens_used = await ai_service.generate_socratic_reply(
        student_nombre=sub.student.nombre if sub.student else "Estudiante",
        grado=(sub.student.grado if sub.student and sub.student.grado else "5to"),
        activity_titulo=sub.activity.titulo if sub.activity else "Tu historia",
        transcripcion=sub.transcripcion,
        history=history,
        user_message=payload.message.strip(),
    )

    assistant_msg = ChatMessage(
        submission_id=sub.id,
        role="assistant",
        content=reply_text,
        modelo_utilizado=model_used,
        tokens_usados=tokens_used,
    )
    db.add(assistant_msg)
    db.commit()

    refreshed_messages: List[ChatMessage] = (
        db.query(ChatMessage)
        .filter(ChatMessage.submission_id == sub.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    return ChatResponse(
        reply=reply_text,
        chat_messages=[
            ChatMessageOut(
                id=m.id,
                role=m.role,  # type: ignore[arg-type]
                content=m.content,
                created_at=m.created_at.isoformat() if m.created_at else "",
            )
            for m in refreshed_messages
        ],
        modelo_utilizado=model_used,
        tokens_usados=tokens_used,
    )


@router.post("/api/v1/tts/speak", response_model=TtsSpeakResponse)
async def speak_tts(payload: TtsSpeakRequest) -> TtsSpeakResponse:
    """Return accessible Rioplatense TTS audio (Gemini TTS live) or es-UY Web Speech fallback."""
    result = await tts_service.synthesize(payload.text)
    return TtsSpeakResponse(**result)  # type: ignore[arg-type]
