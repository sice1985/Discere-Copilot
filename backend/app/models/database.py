"""SQLAlchemy 2.0 engine and session management (Cloud SQL MySQL 8.0 + SQLite fallback)."""

from __future__ import annotations

from typing import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all ORM entities."""


def _build_engine():
    settings = get_settings()
    url = settings.effective_database_url
    connect_args = {}
    engine_kwargs = {"pool_pre_ping": True}

    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    else:
        engine_kwargs.update(
            {
                "pool_size": 10,
                "max_overflow": 20,
                "pool_recycle": 1800,
            }
        )

    return create_engine(url, connect_args=connect_args, **engine_kwargs)


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_incremental_columns() -> None:
    """Apply non-destructive idempotent ALTER TABLE migrations for SQLite and MySQL 8."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    alter_statements: list[str] = []
    index_statements: list[str] = []

    if "users" in tables:
        user_cols = {col["name"] for col in inspector.get_columns("users")}
        user_indexes = {idx.get("name") for idx in inspector.get_indexes("users")}
        if "codigo_acceso" not in user_cols:
            alter_statements.append("ALTER TABLE users ADD COLUMN codigo_acceso VARCHAR(64) NULL")
            if "ix_users_codigo_acceso" not in user_indexes:
                index_statements.append(
                    "CREATE UNIQUE INDEX ix_users_codigo_acceso ON users (codigo_acceso)"
                )
        if "role_id" not in user_cols:
            alter_statements.append("ALTER TABLE users ADD COLUMN role_id INTEGER NULL")
            if "ix_users_role_id" not in user_indexes:
                index_statements.append("CREATE INDEX ix_users_role_id ON users (role_id)")
        if "activo" not in user_cols:
            alter_statements.append("ALTER TABLE users ADD COLUMN activo BOOLEAN NOT NULL DEFAULT 1")

    if "activities" in tables:
        act_cols = {col["name"] for col in inspector.get_columns("activities")}
        act_indexes = {idx.get("name") for idx in inspector.get_indexes("activities")}
        if "attachment_name" not in act_cols:
            alter_statements.append("ALTER TABLE activities ADD COLUMN attachment_name VARCHAR(255) NULL")
        if "attachment_mime" not in act_cols:
            alter_statements.append("ALTER TABLE activities ADD COLUMN attachment_mime VARCHAR(120) NULL")
        if "attachment_storage_key" not in act_cols:
            alter_statements.append(
                "ALTER TABLE activities ADD COLUMN attachment_storage_key VARCHAR(512) NULL"
            )
        if "created_by_user_id" not in act_cols:
            alter_statements.append("ALTER TABLE activities ADD COLUMN created_by_user_id INTEGER NULL")
            if "ix_activities_created_by_user_id" not in act_indexes:
                index_statements.append(
                    "CREATE INDEX ix_activities_created_by_user_id ON activities (created_by_user_id)"
                )

    if alter_statements or index_statements:
        with engine.begin() as conn:
            for stmt in alter_statements:
                conn.execute(text(stmt))
            for stmt in index_statements:
                conn.execute(text(stmt))


def init_db() -> None:
    """Create tables if they do not yet exist and apply non-destructive column migrations."""
    from app.models import entities  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_incremental_columns()
