"""Strict Pydantic v2 schemas aligned 100% with SPEC_CONTRACT.md."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
class LivenessOut(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str


class ReadinessOut(BaseModel):
    status: Literal["ready"] = "ready"
    database_backend: Literal["mysql", "sqlite"]
    storage_backend: Literal["gcs", "local_signed"]
    ai_mode: Literal["google_genai_live", "simulacion_local"]
    primary_model: str


# ---------------------------------------------------------------------------
# Auth, Multi-actor & Dynamic RBAC (Roles, Permissions, Entities)
# ---------------------------------------------------------------------------
class PermissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    descripcion: str


class RoleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    nombre: str
    descripcion: Optional[str] = None
    permissions: List[str] = Field(default_factory=list)


class RolesListResponse(BaseModel):
    roles: List[RoleOut]
    available_permissions: List[PermissionOut]


class RoleCreateRequest(BaseModel):
    slug: str = Field(..., min_length=2, max_length=40)
    nombre: str = Field(..., min_length=2, max_length=100)
    descripcion: Optional[str] = Field(default=None, max_length=255)
    permissions: List[str] = Field(default_factory=list)


class RolePermissionsUpdateRequest(BaseModel):
    permissions: List[str] = Field(default_factory=list)


class RoleResponse(BaseModel):
    role: RoleOut


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo_acceso: str
    nombre: str
    email: str
    rol: str
    role_id: Optional[int] = None
    role_nombre: str
    grado: Optional[str] = None
    edad: Optional[int] = None
    centro: str
    grupo: Optional[str] = None
    activo: bool = True
    permissions: List[str] = Field(default_factory=list)


class DemoUsersResponse(BaseModel):
    users: List[UserOut]


class EntitiesListResponse(BaseModel):
    entities: List[UserOut]


class EntityCreateRequest(BaseModel):
    codigo_acceso: Optional[str] = Field(default=None, max_length=64)
    nombre: str = Field(..., min_length=2, max_length=160)
    email: str = Field(..., min_length=3, max_length=190)
    role_slug: str = Field(..., min_length=2, max_length=40)
    grado: Optional[str] = Field(default=None, max_length=16)
    edad: Optional[int] = None
    centro: str = Field(..., min_length=2, max_length=190)
    grupo: Optional[str] = Field(default=None, max_length=40)
    activo: bool = True


class EntityUpdateRequest(BaseModel):
    codigo_acceso: Optional[str] = Field(default=None, max_length=64)
    nombre: Optional[str] = Field(default=None, min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, min_length=3, max_length=190)
    role_slug: Optional[str] = Field(default=None, min_length=2, max_length=40)
    grado: Optional[str] = Field(default=None, max_length=16)
    edad: Optional[int] = None
    centro: Optional[str] = Field(default=None, min_length=2, max_length=190)
    grupo: Optional[str] = Field(default=None, max_length=40)
    activo: Optional[bool] = None


class EntityResponse(BaseModel):
    entity: UserOut


class LoginRequest(BaseModel):
    codigo: Optional[str] = None
    user_id: Optional[int] = None
    email: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class CasCallbackSimRequest(BaseModel):
    role: Literal["docente", "estudiante", "direccion", "inspeccion"] = "docente"
    ticket: Optional[str] = None


class CasCallbackSimResponse(TokenResponse):
    protocol: Literal["CAS 3.0"] = "CAS 3.0"
    cas_xml_preview: str


class LtiLaunchSimRequest(BaseModel):
    role: Literal["estudiante", "docente"] = "estudiante"
    course_context: str = "LMS-LENGUA-5TO-2026"
    grado: Literal["3ro", "4to", "5to", "6to"] = "5to"


class LtiLaunchSimResponse(TokenResponse):
    protocol: Literal["LTI 1.3 Advantage"] = "LTI 1.3 Advantage"
    lti_claims: Dict[str, Any]


class MeResponse(BaseModel):
    user: UserOut


# ---------------------------------------------------------------------------
# Activities
# ---------------------------------------------------------------------------
class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tipo_historia: Literal["A", "B"]
    grado: str
    titulo: str
    consigna: str
    texto_referencia: Optional[str] = None
    wpm_esperado_min: Optional[int] = None
    created_by_ai: bool = False
    attachment_name: Optional[str] = None
    attachment_mime: Optional[str] = None
    attachment_url: Optional[str] = None


class ActivitiesResponse(BaseModel):
    activities: List[ActivityOut]


class ActivityGenerateRequest(BaseModel):
    tipo_historia: Literal["A", "B"]
    grado: Literal["3ro", "4to", "5to", "6to"]
    tematica: str = Field(..., min_length=2, max_length=200)
    dificultad: Literal["inicial", "intermedia", "avanzada"] = "intermedia"


class ActivityGenerateResponse(BaseModel):
    activity: ActivityOut


# ---------------------------------------------------------------------------
# Submissions, Metrics & Socratic Chat
# ---------------------------------------------------------------------------
class ErrorDetectado(BaseModel):
    fragmento: str
    sugerencia: str
    tipo: str


class SubmissionMetrics(BaseModel):
    coherencia_score: Optional[int] = None
    ortografia_score: Optional[int] = None
    vocabulario_score: Optional[int] = None
    palabras_por_minuto: Optional[float] = None
    precision_lectora_pct: Optional[float] = None
    pausas_puntuacion_score: Optional[int] = None
    palabras_trancadas: List[str] = Field(default_factory=list)
    errores_detectados: List[ErrorDetectado] = Field(default_factory=list)


class ChatMessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant"]
    content: str
    created_at: str


class SubmissionSummaryOut(BaseModel):
    id: int
    tipo_historia: Literal["A", "B"]
    student_id: int
    student_nombre: str
    grado: str
    edad: Optional[int] = None
    centro: str
    grupo: Optional[str] = None
    activity_id: int
    activity_titulo: str
    texto_referencia: Optional[str] = None
    file_name: str
    mime_type: str
    evidence_url: str
    transcripcion: str
    mensaje_estudiante: str
    preguntas_socraticas: List[str] = Field(default_factory=list)
    mensaje_docente: str
    justificacion_pedagogica: str
    diagnostico_avance: str
    analisis_trazo: Optional[str] = None
    metricas: SubmissionMetrics
    nivel_alerta: Literal["Alta", "Media", "Baja"]
    modo_ia: Literal["google_genai_live", "simulacion_local"]
    modelo_utilizado: str
    tokens_entrada: int
    tokens_salida: int
    latencia_ms: int
    created_at: str


class SubmissionDetailOut(SubmissionSummaryOut):
    chat_messages: List[ChatMessageOut] = Field(default_factory=list)


class SubmissionsListResponse(BaseModel):
    submissions: List[SubmissionSummaryOut]


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)


class ChatResponse(BaseModel):
    reply: str
    chat_messages: List[ChatMessageOut]
    modelo_utilizado: str
    tokens_usados: int


class TtsSpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)


class TtsSpeakResponse(BaseModel):
    mode: Literal["audio_base64", "web_speech"]
    mime_type: Optional[str] = None
    audio_base64: Optional[str] = None
    lang: str = "es-UY"
    text: str


# ---------------------------------------------------------------------------
# Analytics & Executive Dashboards
# ---------------------------------------------------------------------------
class TeacherRosterRow(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    student_id: int
    nombre: str
    grado: str
    grupo: Optional[str] = None
    completó_a: bool = Field(alias="completó_a")
    completó_b: bool = Field(alias="completó_b")
    completo_a: bool
    completo_b: bool
    ultimo_wpm: Optional[float] = None
    coherencia_score: Optional[int] = None
    ortografia_score: Optional[int] = None
    nivel_alerta_max: Literal["Alta", "Media", "Baja", "Sin entregas"]
    motivo_alerta: str
    ultima_entrega_id: Optional[int] = None


class TeacherRosterResponse(BaseModel):
    total_estudiantes: int
    completados_historia_a: int
    completados_historia_b: int
    alertas_altas: int
    wpm_promedio_grupo: Optional[float] = None
    roster: List[TeacherRosterRow]


class ExecutiveSummaryGlobal(BaseModel):
    total_entregas: int
    estudiantes_activos: int
    centros_monitoreados: int
    wpm_promedio: Optional[float] = None
    coherencia_promedio: Optional[float] = None
    ortografia_promedio: Optional[float] = None
    alertas: Dict[str, int]
    tokens_totales: int
    costo_estimado_usd_1k_entregas: float


class GradeMetricsOut(BaseModel):
    grado: str
    entregas: int
    wpm_promedio: Optional[float] = None
    wpm_meta: int
    coherencia_promedio: Optional[float] = None
    ortografia_promedio: Optional[float] = None
    alertas_altas: int


class FrequentChallengeOut(BaseModel):
    categoria: str
    frecuencia_pct: int


class ExecutiveDashboardResponse(BaseModel):
    resumen_global: ExecutiveSummaryGlobal
    por_grado: List[GradeMetricsOut]
    desafios_frecuentes: List[FrequentChallengeOut]
