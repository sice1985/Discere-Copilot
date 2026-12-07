"""Storage adapter supporting Google Cloud Storage V4 Signed URLs and local HMAC Signed URLs."""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
import time
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Optional, Tuple

from app.core.config import get_settings

logger = logging.getLogger("discere.storage")

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: str) -> str:
    """Strip directory segments and unsafe characters from uploaded filenames."""
    base = Path(filename or "evidencia.bin").name
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return cleaned[:120] or "evidencia.bin"


class StorageService:
    """Unified S3/GCS private object storage with short-lived Signed URLs (10 min)."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.local_root = Path(self.settings.local_storage_dir).resolve()
        self.local_root.mkdir(parents=True, exist_ok=True)
        self._gcs_client = None

    @property
    def backend_mode(self) -> str:
        return self.settings.storage_backend

    def _get_gcs_bucket(self):
        if not self.settings.gcs_bucket_name:
            return None
        try:
            from google.cloud import storage  # type: ignore

            if self._gcs_client is None:
                self._gcs_client = storage.Client(project=self.settings.google_cloud_project)
            return self._gcs_client.bucket(self.settings.gcs_bucket_name)
        except Exception as exc:  # pragma: no cover - requires live GCP credentials
            logger.warning("Falling back to local_signed storage (GCS unavailable): %s", exc)
            return None

    def save_bytes(
        self,
        data: bytes,
        original_filename: str,
        mime_type: str,
        student_id: int,
        tipo_historia: str,
    ) -> Tuple[str, str]:
        """Persist evidence privately in GCS or local storage. Returns (storage_key, safe_name)."""
        safe_name = sanitize_filename(original_filename)
        unique_id = uuid.uuid4().hex[:12]
        storage_key = f"submissions/historia_{tipo_historia.lower()}/student_{student_id}/{unique_id}_{safe_name}"

        bucket = self._get_gcs_bucket()
        if bucket is not None:  # pragma: no cover - live GCP path
            blob = bucket.blob(storage_key)
            blob.upload_from_string(data, content_type=mime_type)
            return f"gs://{self.settings.gcs_bucket_name}/{storage_key}", safe_name

        local_path = self.resolve_local_path(storage_key)
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(data)
        return storage_key, safe_name

    def save_activity_bytes(
        self,
        data: bytes,
        original_filename: str,
        mime_type: str,
        grado: str,
        tipo_historia: str,
    ) -> Tuple[str, str]:
        """Persist activity prompt image privately in GCS or local storage. Returns (storage_key, safe_name)."""
        safe_name = sanitize_filename(original_filename)
        safe_grado = sanitize_filename(grado).lower()
        unique_id = uuid.uuid4().hex[:12]
        storage_key = f"activities/historia_{tipo_historia.lower()}/grado_{safe_grado}/{unique_id}_{safe_name}"

        bucket = self._get_gcs_bucket()
        if bucket is not None:  # pragma: no cover - live GCP path
            blob = bucket.blob(storage_key)
            blob.upload_from_string(data, content_type=mime_type)
            return f"gs://{self.settings.gcs_bucket_name}/{storage_key}", safe_name

        local_path = self.resolve_local_path(storage_key)
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(data)
        return storage_key, safe_name

    def resolve_local_path(self, storage_key: str) -> Path:
        """Resolve a local storage key strictly inside local_root (prevents path traversal)."""
        candidate = (self.local_root / storage_key).resolve()
        try:
            candidate.relative_to(self.local_root)
        except ValueError as exc:
            raise ValueError("Invalid storage key outside storage root.") from exc
        return candidate

    def _compute_local_hmac(self, submission_id: int, storage_key: str, exp: int) -> str:
        msg = f"{submission_id}:{storage_key}:{exp}".encode("utf-8")
        key = self.settings.resolved_media_hmac_secret.encode("utf-8")
        return hmac.new(key, msg, hashlib.sha256).hexdigest()

    def _compute_activity_hmac(self, activity_id: int, storage_key: str, exp: int) -> str:
        msg = f"activity:{activity_id}:{storage_key}:{exp}".encode("utf-8")
        key = self.settings.resolved_media_hmac_secret.encode("utf-8")
        return hmac.new(key, msg, hashlib.sha256).hexdigest()

    def generate_signed_url(self, submission_id: int, storage_key: str) -> str:
        """Generate a 10-minute GCS V4 Signed URL or local HMAC-signed media URL."""
        ttl_minutes = self.settings.signed_url_ttl_minutes

        if storage_key.startswith("gs://"):  # pragma: no cover - live GCP path
            bucket = self._get_gcs_bucket()
            if bucket is not None:
                blob_name = storage_key.split("/", 3)[-1]
                blob = bucket.blob(blob_name)
                try:
                    return blob.generate_signed_url(
                        version="v4",
                        expiration=timedelta(minutes=ttl_minutes),
                        method="GET",
                    )
                except Exception as exc:
                    logger.warning("Failed to sign GCS URL, using API proxy URL: %s", exc)

        exp = int(time.time()) + ttl_minutes * 60
        sig = self._compute_local_hmac(submission_id=submission_id, storage_key=storage_key, exp=exp)
        return f"/api/v1/submissions/{submission_id}/media?exp={exp}&sig={sig}"

    def generate_activity_signed_url(self, activity_id: int, storage_key: str) -> str:
        """Generate a 10-minute GCS V4 Signed URL or local HMAC-signed activity attachment URL."""
        ttl_minutes = self.settings.signed_url_ttl_minutes

        if storage_key.startswith("gs://"):  # pragma: no cover - live GCP path
            bucket = self._get_gcs_bucket()
            if bucket is not None:
                blob_name = storage_key.split("/", 3)[-1]
                blob = bucket.blob(blob_name)
                try:
                    return blob.generate_signed_url(
                        version="v4",
                        expiration=timedelta(minutes=ttl_minutes),
                        method="GET",
                    )
                except Exception as exc:
                    logger.warning("Failed to sign GCS activity URL, using API proxy URL: %s", exc)

        exp = int(time.time()) + ttl_minutes * 60
        sig = self._compute_activity_hmac(activity_id=activity_id, storage_key=storage_key, exp=exp)
        return f"/api/v1/activities/{activity_id}/media?exp={exp}&sig={sig}"

    def verify_local_signature(self, submission_id: int, storage_key: str, exp: int, sig: str) -> bool:
        """Verify HMAC signature and expiration timestamp for local_signed media downloads."""
        if exp < int(time.time()):
            return False
        expected = self._compute_local_hmac(submission_id=submission_id, storage_key=storage_key, exp=exp)
        return hmac.compare_digest(expected, sig)

    def verify_activity_signature(self, activity_id: int, storage_key: str, exp: int, sig: str) -> bool:
        """Verify HMAC signature and expiration timestamp for local_signed activity media downloads."""
        if exp < int(time.time()):
            return False
        expected = self._compute_activity_hmac(activity_id=activity_id, storage_key=storage_key, exp=exp)
        return hmac.compare_digest(expected, sig)

    def read_local_bytes(self, storage_key: str) -> Optional[bytes]:
        """Read bytes for a locally stored artifact."""
        if storage_key.startswith("gs://"):
            return None
        path = self.resolve_local_path(storage_key)
        if not path.exists() or not path.is_file():
            return None
        return path.read_bytes()


storage_service = StorageService()
