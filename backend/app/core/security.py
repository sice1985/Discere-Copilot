"""JWT authentication and Multi-Actor DB-backed RBAC (roles, permissions, entities)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

import jwt
from fastapi import Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.database import get_db
from app.models.entities import Role, User
from app.schemas.schemas import UserOut

VALID_ROLES = {"estudiante", "docente", "direccion", "inspeccion"}


def _resolve_user_role(user: User, db: Optional[Session] = None) -> Optional[Role]:
    """Load the Role ORM object for a user (with fallback to Role.slug == user.rol)."""
    if db is not None:
        if user.role_id is not None:
            role = (
                db.query(Role)
                .options(joinedload(Role.permissions))
                .filter(Role.id == user.role_id)
                .first()
            )
            if role is not None:
                return role
        if user.rol:
            return (
                db.query(Role)
                .options(joinedload(Role.permissions))
                .filter(Role.slug == user.rol)
                .first()
            )
        return None
    return user.role_obj


def get_user_permissions(user: User, db: Session) -> set[str]:
    """Return the set of permission codes granted to the user's role in DB."""
    role = _resolve_user_role(user, db)
    if not role:
        return set()
    return {perm.code for perm in (role.permissions or [])}


def serialize_user(user: User, db: Optional[Session] = None) -> UserOut:
    """Serialize a User entity including codigo_acceso, role metadata, and DB permissions."""
    role = _resolve_user_role(user, db)
    permissions = sorted({perm.code for perm in (role.permissions or [])}) if role else []
    role_slug = role.slug if role else user.rol
    role_nombre = role.nombre if role else (user.rol or "Usuario").capitalize()
    codigo_acceso = user.codigo_acceso or f"{(role_slug or 'USR')[:3].upper()}-{user.id}"
    return UserOut(
        id=user.id,
        codigo_acceso=codigo_acceso,
        nombre=user.nombre,
        email=user.email,
        rol=role_slug,
        role_id=role.id if role else user.role_id,
        role_nombre=role_nombre,
        grado=user.grado,
        edad=user.edad,
        centro=user.centro,
        grupo=user.grupo,
        activo=bool(user.activo),
        permissions=permissions,
    )


def create_access_token(user: User, protocol: str = "local_jwt") -> str:
    """Create a signed HS256 JWT token for the authenticated Discere actor."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.jwt_expire_minutes)
    payload = {
        "sub": str(user.id),
        "codigo_acceso": user.codigo_acceso,
        "email": user.email,
        "rol": user.rol,
        "nombre": user.nombre,
        "grado": user.grado,
        "centro": user.centro,
        "protocol": protocol,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "iss": "discere-copiloto-multimodal",
    }
    return jwt.encode(payload, settings.resolved_jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Validate and decode a Bearer JWT token."""
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.resolved_jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer="discere-copiloto-multimodal",
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="El token de sesión ha expirado.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de autenticación inválido.",
        ) from exc


def get_current_user_optional(
    authorization: Optional[str] = Header(default=None),
    user_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Resolve current user from Bearer JWT if present, or optional query user_id for demo."""
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Encabezado Authorization inválido. Use 'Bearer <token>'.",
            )
        payload = decode_access_token(token.strip())
        sub = payload.get("sub")
        if not sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token sin sujeto.")
        user = db.query(User).filter(User.id == int(sub)).first()
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuario no encontrado.")
        if not user.activo:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Esta entidad se encuentra desactivada.",
            )
        return user

    if user_id is not None:
        user = db.query(User).filter(User.id == user_id).first()
        if user and not user.activo:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Esta entidad se encuentra desactivada.",
            )
        return user

    return None


def require_roles(allowed_roles: Iterable[str], allow_unauthenticated_demo: bool = False):
    """FastAPI dependency enforcing multi-actor RBAC by role slug."""
    allowed_set = set(allowed_roles)

    def _dependency(
        current_user: Optional[User] = Depends(get_current_user_optional),
    ) -> Optional[User]:
        if current_user is None:
            if allow_unauthenticated_demo:
                return None
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Se requiere autenticación para esta operación.",
            )
        if current_user.rol not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Acceso denegado para el rol '{current_user.rol}'. "
                    f"Roles permitidos: {', '.join(sorted(allowed_set))}."
                ),
            )
        return current_user

    return _dependency


def require_permissions(
    required_perms: Iterable[str],
    require_all: bool = False,
    allow_unauthenticated_demo: bool = False,
):
    """FastAPI dependency enforcing fine-grained DB-backed permissions."""
    required_set = set(required_perms)

    def _dependency(
        current_user: Optional[User] = Depends(get_current_user_optional),
        db: Session = Depends(get_db),
    ) -> Optional[User]:
        if current_user is None:
            if allow_unauthenticated_demo:
                return None
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Se requiere autenticación para esta operación.",
            )
        perms = get_user_permissions(current_user, db)
        if require_all:
            authorized = required_set.issubset(perms)
        else:
            authorized = bool(required_set & perms) if required_set else True

        if not authorized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Acceso denegado para el rol '{current_user.rol}'. "
                    f"Permiso requerido: {', '.join(sorted(required_set))}."
                ),
            )
        return current_user

    return _dependency
