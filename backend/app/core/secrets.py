"""Google Secret Manager provider via IAM ADC with clean env/ephemeral fallback.

Zero credentials are ever hardcoded in source code. In production on Cloud Run / GKE,
the attached Service Account reads secrets directly from Google Secret Manager.
In local development or CI without GCP ADC, environment variables or process-scoped
cryptographically random ephemeral keys are used cleanly.
"""

from __future__ import annotations

import logging
import os
import secrets as py_secrets
from typing import Dict, Optional

logger = logging.getLogger("discere.secrets")

_SECRET_CACHE: Dict[str, str] = {}
_EPHEMERAL_KEYS: Dict[str, str] = {}


def _fetch_from_gcp_secret_manager(project_id: str, secret_name: str, version: str = "latest") -> Optional[str]:
    """Attempt to read a secret from Google Secret Manager using Workload Identity / ADC."""
    try:
        from google.cloud import secretmanager  # type: ignore
    except ImportError:
        return None

    resource_name = f"projects/{project_id}/secrets/{secret_name}/versions/{version}"
    try:
        client = secretmanager.SecretManagerServiceClient()
        response = client.access_secret_version(request={"name": resource_name})
        return response.payload.data.decode("utf-8").strip()
    except Exception as exc:  # pragma: no cover - requires live GCP IAM
        logger.debug("Secret Manager unavailable for %s: %s", secret_name, type(exc).__name__)
        return None


def resolve_secret(
    env_value: Optional[str],
    secret_name: str,
    project_id: Optional[str] = None,
    fallback_ephemeral: bool = False,
    ephemeral_namespace: str = "default",
) -> Optional[str]:
    """Resolve a secret in priority order: explicit env var -> GCP Secret Manager -> ephemeral dev key."""
    if env_value and env_value.strip():
        return env_value.strip()

    cache_key = f"{project_id or 'local'}:{secret_name}"
    if cache_key in _SECRET_CACHE:
        return _SECRET_CACHE[cache_key]

    if project_id and os.getenv("DISABLE_GCP_SECRET_MANAGER", "").lower() != "true":
        gcp_val = _fetch_from_gcp_secret_manager(project_id=project_id, secret_name=secret_name)
        if gcp_val:
            _SECRET_CACHE[cache_key] = gcp_val
            return gcp_val

    if fallback_ephemeral:
        if ephemeral_namespace not in _EPHEMERAL_KEYS:
            _EPHEMERAL_KEYS[ephemeral_namespace] = py_secrets.token_urlsafe(32)
        return _EPHEMERAL_KEYS[ephemeral_namespace]

    return None
