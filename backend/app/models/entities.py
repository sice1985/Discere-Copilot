"""SQLAlchemy 2.0 ORM entities compatible with Cloud SQL MySQL 8.0 and SQLite."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RolePermission(Base):
    """Association table linking dynamic RBAC roles and permissions."""

    __tablename__ = "role_permissions"

    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True
    )
    permission_id: Mapped[int] = mapped_column(
        ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True
    )


class Role(Base):
    """Dynamic RBAC role persisted in the database."""

    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    descripcion: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    permissions: Mapped[List["Permission"]] = relationship(
        "Permission",
        secondary="role_permissions",
        back_populates="roles",
        lazy="selectin",
    )
    users: Mapped[List["User"]] = relationship("User", back_populates="role_obj")


class Permission(Base):
    """Fine-grained RBAC capability persisted in the database."""

    __tablename__ = "permissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    descripcion: Mapped[str] = mapped_column(String(255), nullable=False)

    roles: Mapped[List["Role"]] = relationship(
        "Role",
        secondary="role_permissions",
        back_populates="permissions",
    )


class User(Base):
    """Multi-actor Discere user synced from SIS / CAS / LTI."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    codigo_acceso: Mapped[Optional[str]] = mapped_column(
        String(64), unique=True, nullable=True, index=True
    )
    nombre: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(190), unique=True, nullable=False, index=True)
    rol: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    role_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("roles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    grado: Mapped[Optional[str]] = mapped_column(String(16), nullable=True, index=True)
    edad: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    centro: Mapped[str] = mapped_column(String(190), nullable=False)
    grupo: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    role_obj: Mapped[Optional["Role"]] = relationship(
        "Role", back_populates="users", lazy="selectin"
    )
    submissions: Mapped[List["Submission"]] = relationship(
        "Submission", back_populates="student", cascade="all, delete-orphan"
    )


class Activity(Base):
    """Pedagogical assignment for Story A (Writing) or Story B (Reading Fluency)."""

    __tablename__ = "activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tipo_historia: Mapped[str] = mapped_column(String(8), nullable=False, index=True)  # "A" | "B"
    grado: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # "3ro".."6to"
    titulo: Mapped[str] = mapped_column(String(200), nullable=False)
    consigna: Mapped[str] = mapped_column(Text, nullable=False)
    texto_referencia: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    wpm_esperado_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_by_ai: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    attachment_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    attachment_mime: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    attachment_storage_key: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    created_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    submissions: Mapped[List["Submission"]] = relationship(
        "Submission", back_populates="activity", cascade="all, delete-orphan"
    )


class Submission(Base):
    """Multimodal student submission evaluated by Gemini or deterministic fallback."""

    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tipo_historia: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("activities.id", ondelete="CASCADE"), nullable=False, index=True)

    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(512), nullable=False)

    transcripcion: Mapped[str] = mapped_column(Text, nullable=False, default="")
    mensaje_estudiante: Mapped[str] = mapped_column(Text, nullable=False, default="")
    preguntas_socraticas_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    mensaje_docente: Mapped[str] = mapped_column(Text, nullable=False, default="")
    justificacion_pedagogica: Mapped[str] = mapped_column(Text, nullable=False, default="")
    diagnostico_avance: Mapped[str] = mapped_column(Text, nullable=False, default="")
    analisis_trazo: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Quantitative metrics (Story A & Story B)
    coherencia_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    ortografia_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    vocabulario_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    palabras_por_minuto: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    precision_lectora_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    pausas_puntuacion_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    palabras_trancadas_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    errores_detectados_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    nivel_alerta: Mapped[str] = mapped_column(String(16), nullable=False, default="Baja", index=True)
    modo_ia: Mapped[str] = mapped_column(String(32), nullable=False, default="simulacion_local")
    modelo_utilizado: Mapped[str] = mapped_column(String(64), nullable=False, default="gemini-4-hydrogen")
    tokens_entrada: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tokens_salida: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    latencia_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    student: Mapped["User"] = relationship("User", back_populates="submissions")
    activity: Mapped["Activity"] = relationship("Activity", back_populates="submissions")
    chat_messages: Mapped[List["ChatMessage"]] = relationship(
        "ChatMessage",
        back_populates="submission",
        cascade="all, delete-orphan",
        order_by="ChatMessage.id.asc()",
    )


class ChatMessage(Base):
    """Multi-turn Socratic conversation messages tied to a student submission."""

    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        ForeignKey("submissions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text, nullable=False)
    modelo_utilizado: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    tokens_usados: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    submission: Mapped["Submission"] = relationship("Submission", back_populates="chat_messages")
