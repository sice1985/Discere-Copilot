"""Structured JSON logging for Google Cloud Logging & OpenTelemetry tracing."""

from __future__ import annotations

import json
import logging
import sys
from datetime import datetime, timezone
from typing import Any, Dict

from opentelemetry import trace
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, ConsoleSpanExporter

from app.core.config import get_settings


class CloudLoggingJsonFormatter(logging.Formatter):
    """Formats logs as single-line JSON compatible with Google Cloud Logging."""

    def __init__(self, project_id: str | None = None) -> None:
        super().__init__()
        self.project_id = project_id

    def format(self, record: logging.LogRecord) -> str:
        severity = record.levelname
        if severity == "WARN":
            severity = "WARNING"

        payload: Dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "severity": severity,
            "logger": record.name,
            "message": record.getMessage(),
        }

        span = trace.get_current_span()
        span_ctx = span.get_span_context() if span else None
        if span_ctx and span_ctx.is_valid:
            trace_hex = format(span_ctx.trace_id, "032x")
            span_hex = format(span_ctx.span_id, "016x")
            if self.project_id:
                payload["logging.googleapis.com/trace"] = f"projects/{self.project_id}/traces/{trace_hex}"
            else:
                payload["logging.googleapis.com/trace"] = trace_hex
            payload["logging.googleapis.com/spanId"] = span_hex

        extra_fields = getattr(record, "structured", None)
        if isinstance(extra_fields, dict):
            payload.update(extra_fields)

        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)

        return json.dumps(payload, ensure_ascii=False)


_TELEMETRY_INITIALIZED = False


def configure_telemetry(app: Any = None) -> None:
    """Configure structured JSON logging on stdout and OpenTelemetry tracer provider."""
    global _TELEMETRY_INITIALIZED
    settings = get_settings()

    if not _TELEMETRY_INITIALIZED:
        root_logger = logging.getLogger()
        root_logger.setLevel(logging.INFO)
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(CloudLoggingJsonFormatter(project_id=settings.google_cloud_project))
        root_logger.handlers = [handler]

        resource = Resource.create(
            {
                "service.name": settings.otel_service_name,
                "service.version": settings.app_version,
                "deployment.environment": settings.environment,
            }
        )
        provider = TracerProvider(resource=resource)
        if settings.enable_otel_console_exporter:
            provider.add_span_processor(BatchSpanProcessor(ConsoleSpanExporter()))
        trace.set_tracer_provider(provider)
        _TELEMETRY_INITIALIZED = True

    if app is not None:
        try:
            FastAPIInstrumentor.instrument_app(app)
        except Exception:  # pragma: no cover - safe idempotent instrumentation
            pass


def get_tracer(name: str = "discere.backend"):
    return trace.get_tracer(name)
