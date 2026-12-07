"""Application settings loaded from environment variables and Google Secret Manager."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.secrets import resolve_secret


BASE_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = BASE_DIR.parent


class Settings(BaseSettings):
    """Centralized Cloud-Native configuration (12-Factor App + GCP)."""

    model_config = SettingsConfigDict(
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "discere-copiloto-multimodal"
    app_version: str = "2.0.0"
    environment: str = Field(default="development", alias="ENVIRONMENT")
    port: int = Field(default=8080, alias="PORT")
    host: str = Field(default="0.0.0.0", alias="HOST")

    # CORS & Frame / LTI headers
    cors_origins: str = Field(
        default="http://localhost:5173,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:8080",
        alias="CORS_ORIGINS",
    )
    lti_allowed_frame_ancestors: str = Field(
        default="'self' https://lms.discere.edu.uy https://*.schoology.com",
        alias="LTI_ALLOWED_FRAME_ANCESTORS",
    )
    x_frame_options: str = Field(default="SAMEORIGIN", alias="X_FRAME_OPTIONS")

    # Database: Cloud SQL MySQL 8.0 or local SQLite fallback
    database_url: Optional[str] = Field(default=None, alias="DATABASE_URL")
    sqlite_fallback_path: str = Field(
        default=str(BASE_DIR / "discere_local.db"),
        alias="SQLITE_FALLBACK_PATH",
    )

    # Google Cloud & Gemini Platform (Unified google-genai SDK)
    google_cloud_project: Optional[str] = Field(default=None, alias="GOOGLE_CLOUD_PROJECT")
    google_cloud_location: str = Field(default="global", alias="GOOGLE_CLOUD_LOCATION")
    google_genai_use_enterprise: bool = Field(default=False, alias="GOOGLE_GENAI_USE_ENTERPRISE")
    google_api_key: Optional[str] = Field(default=None, alias="GOOGLE_API_KEY")

    # Current 2026 Gemini 4 Hydrogen model IDs + Low-Cost Test Mode controls
    gemini_primary_model: str = Field(default="gemini-4-hydrogen", alias="GEMINI_PRIMARY_MODEL")
    gemini_fallback_model: str = Field(default="gemini-4-hydrogen", alias="GEMINI_FALLBACK_MODEL")
    gemini_complex_model: str = Field(default="gemini-4-hydrogen", alias="GEMINI_COMPLEX_MODEL")
    gemini_thinking_level: str = Field(default="LOW", alias="GEMINI_THINKING_LEVEL")
    gemini_media_resolution: str = Field(default="LOW", alias="GEMINI_MEDIA_RESOLUTION")
    gemini_tts_model: str = Field(default="gemini-3.8-flash-lite-tts", alias="GEMINI_TTS_MODEL")
    tts_cost_mode: str = Field(default="free_browser", alias="TTS_COST_MODE")
    gemini_embedding_model: str = Field(default="gemini-embedding-2", alias="GEMINI_EMBEDDING_MODEL")

    # Storage: GCS private bucket or local_signed HMAC fallback
    gcs_bucket_name: Optional[str] = Field(default=None, alias="GCS_BUCKET_NAME")
    signed_url_ttl_minutes: int = Field(default=10, alias="SIGNED_URL_TTL_MINUTES")
    local_storage_dir: str = Field(
        default=str(BASE_DIR / ".local_storage"),
        alias="LOCAL_STORAGE_DIR",
    )
    max_upload_bytes: int = Field(default=25 * 1024 * 1024, alias="MAX_UPLOAD_BYTES")

    # Secret Manager / Cryptographic keys (resolved dynamically, zero hardcoded prod secrets)
    secret_name_jwt: str = Field(default="discere-jwt-signing-key", alias="SECRET_NAME_JWT")
    secret_name_hmac: str = Field(default="discere-media-hmac-key", alias="SECRET_NAME_HMAC")
    secret_name_anon_salt: str = Field(default="discere-research-anon-salt", alias="SECRET_NAME_ANON_SALT")
    secret_name_gemini_key: str = Field(default="discere-gemini-api-key", alias="SECRET_NAME_GEMINI_KEY")

    jwt_secret_key: Optional[str] = Field(default=None, alias="JWT_SECRET_KEY")
    media_hmac_secret: Optional[str] = Field(default=None, alias="MEDIA_HMAC_SECRET")
    research_anon_salt: Optional[str] = Field(default=None, alias="RESEARCH_ANON_SALT")
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_expire_minutes: int = Field(default=480, alias="JWT_EXPIRE_MINUTES")

    # Telemetry
    otel_service_name: str = Field(default="discere-copiloto-multimodal", alias="OTEL_SERVICE_NAME")
    enable_otel_console_exporter: bool = Field(default=False, alias="ENABLE_OTEL_CONSOLE_EXPORTER")

    @property
    def effective_database_url(self) -> str:
        if self.database_url and self.database_url.strip():
            return self.database_url.strip()
        sqlite_path = Path(self.sqlite_fallback_path).resolve()
        return f"sqlite:///{sqlite_path.as_posix()}"

    @property
    def database_backend(self) -> str:
        url = self.effective_database_url.lower()
        if "mysql" in url:
            return "mysql"
        return "sqlite"

    @property
    def storage_backend(self) -> str:
        if self.gcs_bucket_name and self.gcs_bucket_name.strip():
            return "gcs"
        return "local_signed"

    @property
    def resolved_gemini_api_key(self) -> Optional[str]:
        return resolve_secret(
            env_value=self.google_api_key or os.getenv("GEMINI_API_KEY"),
            secret_name=self.secret_name_gemini_key,
            project_id=self.google_cloud_project,
            fallback_ephemeral=False,
        )

    @property
    def resolved_jwt_secret(self) -> str:
        secret = resolve_secret(
            env_value=self.jwt_secret_key,
            secret_name=self.secret_name_jwt,
            project_id=self.google_cloud_project,
            fallback_ephemeral=True,
            ephemeral_namespace="jwt",
        )
        assert secret is not None
        return secret

    @property
    def resolved_media_hmac_secret(self) -> str:
        secret = resolve_secret(
            env_value=self.media_hmac_secret,
            secret_name=self.secret_name_hmac,
            project_id=self.google_cloud_project,
            fallback_ephemeral=True,
            ephemeral_namespace="hmac",
        )
        assert secret is not None
        return secret

    @property
    def resolved_anon_salt(self) -> str:
        secret = resolve_secret(
            env_value=self.research_anon_salt,
            secret_name=self.secret_name_anon_salt,
            project_id=self.google_cloud_project,
            fallback_ephemeral=True,
            ephemeral_namespace="anon_salt",
        )
        assert secret is not None
        return secret

    @property
    def cors_origin_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if raw == "*":
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
