"""Multi-actor authentication endpoints, dynamic RBAC management, and Discere SSO simulators."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.security import (
    create_access_token,
    get_current_user_optional,
    require_permissions,
    serialize_user,
)
from app.models.database import get_db
from app.models.entities import Permission, Role, User
from app.schemas.schemas import (
    CasCallbackSimRequest,
    CasCallbackSimResponse,
    DemoUsersResponse,
    EntitiesListResponse,
    EntityCreateRequest,
    EntityResponse,
    EntityUpdateRequest,
    LoginRequest,
    LtiLaunchSimRequest,
    LtiLaunchSimResponse,
    MeResponse,
    PermissionOut,
    RoleCreateRequest,
    RoleOut,
    RolePermissionsUpdateRequest,
    RoleResponse,
    RolesListResponse,
    TokenResponse,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Auth & Discere SSO"])

_SLUG_RE = re.compile(r"[^a-z0-9_-]+")


def _serialize_role(role: Role) -> RoleOut:
    return RoleOut(
        id=role.id,
        slug=role.slug,
        nombre=role.nombre,
        descripcion=role.descripcion,
        permissions=sorted({p.code for p in (role.permissions or [])}),
    )


def _generate_unique_access_code(db: Session, role_slug: str) -> str:
    prefix = re.sub(r"[^A-Z0-9]", "", role_slug.upper())[:4] or "ENT"
    for _ in range(50):
        candidate = f"{prefix}-{uuid.uuid4().hex[:5].upper()}"
        exists = (
            db.query(User.id)
            .filter(func.upper(User.codigo_acceso) == candidate)
            .first()
        )
        if not exists:
            return candidate
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


@router.get("/demo-users", response_model=DemoUsersResponse)
def list_demo_users(db: Session = Depends(get_db)) -> DemoUsersResponse:
    users = (
        db.query(User)
        .options(joinedload(User.role_obj).joinedload(Role.permissions))
        .filter(User.activo.is_(True))
        .order_by(User.rol.asc(), User.grado.asc(), User.id.asc())
        .all()
    )
    return DemoUsersResponse(users=[serialize_user(u, db) for u in users])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user: Optional[User] = None
    if payload.codigo and payload.codigo.strip():
        code_norm = payload.codigo.strip().upper()
        user = (
            db.query(User)
            .filter(func.upper(User.codigo_acceso) == code_norm)
            .first()
        )
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Código de entidad inválido o no registrado en la base de datos.",
            )
    elif payload.codigo is not None and payload.user_id is None and not (payload.email and payload.email.strip()):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Código de entidad inválido o no registrado en la base de datos.",
        )
    elif payload.user_id is not None:
        user = db.query(User).filter(User.id == payload.user_id).first()
    elif payload.email and payload.email.strip():
        user = db.query(User).filter(User.email.ilike(payload.email.strip())).first()
    else:
        user = (
            db.query(User).filter(User.activo.is_(True), User.rol == "docente").first()
            or db.query(User).filter(User.activo.is_(True)).first()
        )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuario no encontrado en el directorio Discere / SIS (Sistema de Gestión Académica).",
        )

    if not user.activo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta entidad se encuentra desactivada.",
        )

    token = create_access_token(user, protocol="discere_code_jwt" if payload.codigo else "discere_demo_jwt")
    return TokenResponse(access_token=token, user=serialize_user(user, db))


@router.post("/cas/callback-sim", response_model=CasCallbackSimResponse)
def cas_callback_simulator(payload: CasCallbackSimRequest, db: Session = Depends(get_db)) -> CasCallbackSimResponse:
    """Simulate Discere SSO CAS 3.0 serviceValidate XML response and issue a local JWT."""
    user = (
        db.query(User)
        .filter(User.rol == payload.role, User.activo.is_(True))
        .order_by(User.id.asc())
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No existe usuario demo activo para el rol '{payload.role}'.",
        )

    ticket = payload.ticket or f"ST-{uuid.uuid4().hex[:14].upper()}-cas.discere.edu.uy"
    issued_at = datetime.now(timezone.utc).isoformat()
    cas_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">\n'
        "  <cas:authenticationSuccess>\n"
        f"    <cas:user>{user.email}</cas:user>\n"
        "    <cas:attributes>\n"
        f"      <cas:ticket>{ticket}</cas:ticket>\n"
        f"      <cas:sisId>SIS-{user.id}</cas:sisId>\n"
        f"      <cas:codigoEntidad>{user.codigo_acceso or ''}</cas:codigoEntidad>\n"
        f"      <cas:nombreCompleto>{user.nombre}</cas:nombreCompleto>\n"
        f"      <cas:rolDiscere>{user.rol}</cas:rolDiscere>\n"
        f"      <cas:centroEducativo>{user.centro}</cas:centroEducativo>\n"
        f"      <cas:grado>{user.grado or 'N/A'}</cas:grado>\n"
        f"      <cas:authenticationDate>{issued_at}</cas:authenticationDate>\n"
        "    </cas:attributes>\n"
        "  </cas:authenticationSuccess>\n"
        "</cas:serviceResponse>"
    )

    token = create_access_token(user, protocol="CAS 3.0")
    return CasCallbackSimResponse(
        access_token=token,
        user=serialize_user(user, db),
        protocol="CAS 3.0",
        cas_xml_preview=cas_xml,
    )


@router.post("/lti/launch-sim", response_model=LtiLaunchSimResponse)
def lti_launch_simulator(payload: LtiLaunchSimRequest, db: Session = Depends(get_db)) -> LtiLaunchSimResponse:
    """Simulate an IMS LTI 1.3 Advantage OIDC launch from LMS Institucional (Moodle, Canvas, Classroom, Schoology)."""
    query = db.query(User).filter(User.rol == payload.role, User.activo.is_(True))
    if payload.role == "estudiante":
        user = query.filter(User.grado == payload.grado).order_by(User.id.asc()).first() or query.first()
    else:
        user = query.order_by(User.id.asc()).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No existe usuario demo activo para LTI rol '{payload.role}'.",
        )

    role_uri = (
        "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"
        if payload.role == "docente"
        else "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"
    )
    lti_claims = {
        "iss": "https://lms.discere.edu.uy",
        "aud": "discere-copiloto-multimodal-lti13",
        "sub": f"lms-uid-{user.id}",
        "name": user.nombre,
        "email": user.email,
        "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
        "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiResourceLinkRequest",
        "https://purl.imsglobal.org/spec/lti/claim/deployment_id": "discere-lms-prod-uy-01",
        "https://purl.imsglobal.org/spec/lti/claim/roles": [role_uri],
        "https://purl.imsglobal.org/spec/lti/claim/context": {
            "id": payload.course_context,
            "label": f"Lengua {payload.grado}",
            "title": f"LMS Institucional - Lengua y Literatura {payload.grado} ({user.centro})",
        },
        "https://purl.imsglobal.org/spec/lti/claim/custom": {
            "grado": payload.grado,
            "sis_centro": user.centro,
            "grupo": user.grupo or f"{payload.grado} A",
        },
    }

    token = create_access_token(user, protocol="LTI 1.3 Advantage")
    return LtiLaunchSimResponse(
        access_token=token,
        user=serialize_user(user, db),
        protocol="LTI 1.3 Advantage",
        lti_claims=lti_claims,
    )


@router.get("/me", response_model=MeResponse)
def get_me(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
) -> MeResponse:
    user = (
        current_user
        or db.query(User).filter(User.activo.is_(True), User.rol == "docente").first()
        or db.query(User).filter(User.activo.is_(True)).first()
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sin usuarios registrados.")
    return MeResponse(user=serialize_user(user, db))


# ---------------------------------------------------------------------------
# Dynamic RBAC: Roles & Permissions Management
# ---------------------------------------------------------------------------
@router.get("/roles", response_model=RolesListResponse)
def list_roles(db: Session = Depends(get_db)) -> RolesListResponse:
    roles = (
        db.query(Role)
        .options(joinedload(Role.permissions))
        .order_by(Role.id.asc())
        .all()
    )
    perms = db.query(Permission).order_by(Permission.id.asc()).all()
    return RolesListResponse(
        roles=[_serialize_role(r) for r in roles],
        available_permissions=[
            PermissionOut(id=p.id, code=p.code, descripcion=p.descripcion)
            for p in perms
        ],
    )


@router.post("/roles", response_model=RoleResponse, status_code=status.HTTP_201_CREATED)
def create_role(
    payload: RoleCreateRequest,
    _actor: Optional[User] = Depends(require_permissions({"entities:manage"})),
    db: Session = Depends(get_db),
) -> RoleResponse:
    slug = _SLUG_RE.sub("_", payload.slug.strip().lower()).strip("_")
    if len(slug) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El slug del rol debe tener al menos 2 caracteres alfanuméricos.",
        )

    existing = db.query(Role).filter(Role.slug == slug).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe un rol con slug '{slug}'.",
        )

    perm_codes = {c.strip() for c in payload.permissions if c and c.strip()}
    matched_perms = (
        db.query(Permission).filter(Permission.code.in_(perm_codes)).all()
        if perm_codes
        else []
    )

    nombre_clean = payload.nombre.strip()
    if len(nombre_clean) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre del rol debe tener al menos 2 caracteres.",
        )

    role = Role(
        slug=slug,
        nombre=nombre_clean,
        descripcion=payload.descripcion.strip() if (payload.descripcion and payload.descripcion.strip()) else None,
        permissions=matched_perms,
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return RoleResponse(role=_serialize_role(role))


@router.put("/roles/{role_id}/permissions", response_model=RoleResponse)
def update_role_permissions(
    role_id: int,
    payload: RolePermissionsUpdateRequest,
    _actor: Optional[User] = Depends(require_permissions({"entities:manage"})),
    db: Session = Depends(get_db),
) -> RoleResponse:
    role = (
        db.query(Role)
        .options(joinedload(Role.permissions))
        .filter(Role.id == role_id)
        .first()
    )
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rol no encontrado.")

    perm_codes = {c.strip() for c in payload.permissions if c and c.strip()}
    matched_perms = (
        db.query(Permission).filter(Permission.code.in_(perm_codes)).all()
        if perm_codes
        else []
    )
    role.permissions = matched_perms
    db.commit()
    db.refresh(role)
    return RoleResponse(role=_serialize_role(role))


# ---------------------------------------------------------------------------
# Dynamic RBAC: Entities (Users + Access Codes) Management
# ---------------------------------------------------------------------------
@router.get("/entities", response_model=EntitiesListResponse)
def list_entities(
    _actor: Optional[User] = Depends(require_permissions({"entities:manage"})),
    db: Session = Depends(get_db),
) -> EntitiesListResponse:
    users = (
        db.query(User)
        .options(joinedload(User.role_obj).joinedload(Role.permissions))
        .order_by(User.id.asc())
        .all()
    )
    return EntitiesListResponse(entities=[serialize_user(u, db) for u in users])


@router.post("/entities", response_model=EntityResponse, status_code=status.HTTP_201_CREATED)
def create_entity(
    payload: EntityCreateRequest,
    _actor: Optional[User] = Depends(require_permissions({"entities:manage"})),
    db: Session = Depends(get_db),
) -> EntityResponse:
    role_slug = payload.role_slug.strip().lower()
    role = db.query(Role).filter(Role.slug == role_slug).first()
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Rol '{role_slug}' no encontrado.",
        )

    email_norm = payload.email.strip().lower()
    if db.query(User.id).filter(func.lower(User.email) == email_norm).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe una entidad registrada con el email '{email_norm}'.",
        )

    if payload.codigo_acceso and payload.codigo_acceso.strip():
        code_norm = payload.codigo_acceso.strip().upper()
        if db.query(User.id).filter(func.upper(User.codigo_acceso) == code_norm).first():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe una entidad con el código de acceso '{code_norm}'.",
            )
    else:
        code_norm = _generate_unique_access_code(db, role.slug)

    nombre_clean = payload.nombre.strip()
    centro_clean = payload.centro.strip()
    if len(nombre_clean) < 2 or len(centro_clean) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nombre y centro educativo deben tener al menos 2 caracteres.",
        )

    user = User(
        codigo_acceso=code_norm,
        nombre=nombre_clean,
        email=email_norm,
        rol=role.slug,
        role_id=role.id,
        grado=payload.grado.strip() if (payload.grado and payload.grado.strip()) else None,
        edad=payload.edad,
        centro=centro_clean,
        grupo=payload.grupo.strip() if (payload.grupo and payload.grupo.strip()) else None,
        activo=payload.activo,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return EntityResponse(entity=serialize_user(user, db))


@router.patch("/entities/{entity_id}", response_model=EntityResponse)
def update_entity(
    entity_id: int,
    payload: EntityUpdateRequest,
    _actor: Optional[User] = Depends(require_permissions({"entities:manage"})),
    db: Session = Depends(get_db),
) -> EntityResponse:
    user = db.query(User).filter(User.id == entity_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entidad no encontrada.")

    fields = payload.model_fields_set

    if "codigo_acceso" in fields and payload.codigo_acceso is not None:
        code_norm = payload.codigo_acceso.strip().upper()
        if not code_norm:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El código de acceso no puede estar vacío.",
            )
        dup_code = (
            db.query(User.id)
            .filter(func.upper(User.codigo_acceso) == code_norm, User.id != entity_id)
            .first()
        )
        if dup_code:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otra entidad con el código '{code_norm}'.",
            )
        user.codigo_acceso = code_norm

    if "email" in fields and payload.email is not None:
        email_norm = payload.email.strip().lower()
        dup_email = (
            db.query(User.id)
            .filter(func.lower(User.email) == email_norm, User.id != entity_id)
            .first()
        )
        if dup_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otra entidad con el email '{email_norm}'.",
            )
        user.email = email_norm

    if "role_slug" in fields and payload.role_slug is not None:
        role_slug = payload.role_slug.strip().lower()
        role = db.query(Role).filter(Role.slug == role_slug).first()
        if not role:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Rol '{role_slug}' no encontrado.",
            )
        user.role_id = role.id
        user.rol = role.slug

    if "nombre" in fields and payload.nombre is not None:
        nombre_clean = payload.nombre.strip()
        if len(nombre_clean) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El nombre debe tener al menos 2 caracteres.",
            )
        user.nombre = nombre_clean
    if "grado" in fields:
        user.grado = payload.grado.strip() if (payload.grado and payload.grado.strip()) else None
    if "edad" in fields:
        user.edad = payload.edad
    if "centro" in fields and payload.centro is not None:
        centro_clean = payload.centro.strip()
        if len(centro_clean) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El centro educativo debe tener al menos 2 caracteres.",
            )
        user.centro = centro_clean
    if "grupo" in fields:
        user.grupo = payload.grupo.strip() if (payload.grupo and payload.grupo.strip()) else None
    if "activo" in fields and payload.activo is not None:
        user.activo = payload.activo

    db.commit()
    db.refresh(user)
    return EntityResponse(entity=serialize_user(user, db))
