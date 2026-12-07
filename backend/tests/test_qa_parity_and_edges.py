"""Independent QA parity & edge-case tests verifying every frontend-consumed endpoint and guardrail."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("FORCE_LOCAL_AI_SIMULATION", "true")
os.environ.setdefault("DISABLE_GCP_SECRET_MANAGER", "true")
TEST_DB_PATH = Path(os.environ.setdefault("SQLITE_FALLBACK_PATH", str(BACKEND_DIR / "test_discere_e2e.db")))
os.environ.pop("DATABASE_URL", None)

from app.main import app  # noqa: E402
from app.models.database import engine  # noqa: E402


@pytest.fixture(scope="module")
def qa_client():
    with TestClient(app) as tc:
        yield tc
    engine.dispose()
    if TEST_DB_PATH.name == "test_discere_e2e.db" and TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


def test_auth_login_email_cas_all_roles_and_lti_docente(qa_client: TestClient):
    # Login by email (used or supported alongside user_id)
    res_email = qa_client.post(
        "/api/v1/auth/login",
        json={"email": "santino.machado@estudiante.discere.edu.uy"},
    )
    assert res_email.status_code == 200
    assert res_email.json()["user"]["id"] == 103

    # Unknown user returns 404
    res_404 = qa_client.post("/api/v1/auth/login", json={"user_id": 999999})
    assert res_404.status_code == 404

    # CAS 3.0 callback simulator works for every actor role in AccessPortal/Modal
    for role in ("estudiante", "docente", "direccion", "inspeccion"):
        cas = qa_client.post(
            "/api/v1/auth/cas/callback-sim",
            json={"role": role, "ticket": f"ST-QA-{role.upper()}"},
        )
        assert cas.status_code == 200
        payload = cas.json()
        assert payload["protocol"] == "CAS 3.0"
        assert payload["user"]["rol"] == role
        assert f"ST-QA-{role.upper()}" in payload["cas_xml_preview"]

    # LTI 1.3 simulator for docente role
    lti_doc = qa_client.post(
        "/api/v1/auth/lti/launch-sim",
        json={"role": "docente", "course_context": "LMS-2026-LENGUA-5A", "grado": "5to"},
    )
    assert lti_doc.status_code == 200
    lti_data = lti_doc.json()
    assert lti_data["protocol"] == "LTI 1.3 Advantage"
    assert lti_data["user"]["rol"] == "docente"
    assert "Instructor" in lti_data["lti_claims"]["https://purl.imsglobal.org/spec/lti/claim/roles"][0]


def test_activities_generate_story_a_and_validation_edges(qa_client: TestClient):
    # Unauthenticated generate must fail with 401
    unauth = qa_client.post(
        "/api/v1/activities/generate",
        json={"tipo_historia": "A", "grado": "4to", "tematica": "Gauchos", "dificultad": "inicial"},
    )
    assert unauth.status_code == 401

    doc_token = qa_client.post("/api/v1/auth/login", json={"user_id": 201}).json()["access_token"]

    # Validation error (tematica too short -> 422 with array detail)
    too_short = qa_client.post(
        "/api/v1/activities/generate",
        json={"tipo_historia": "A", "grado": "4to", "tematica": "X", "dificultad": "inicial"},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert too_short.status_code == 422
    assert isinstance(too_short.json()["detail"], list)

    # Story A generation succeeds and leaves texto_referencia/wpm_esperado_min as null
    created_a = qa_client.post(
        "/api/v1/activities/generate",
        json={
            "tipo_historia": "A",
            "grado": "4to",
            "tematica": "Dinosaurios en Tacuarembó",
            "dificultad": "inicial",
        },
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert created_a.status_code == 201
    act = created_a.json()["activity"]
    assert act["tipo_historia"] == "A"
    assert act["texto_referencia"] is None
    assert act["wpm_esperado_min"] is None
    assert act["created_by_ai"] is True


def test_submissions_text_only_error_edges_filters_and_media_token_alias(qa_client: TestClient):
    # Text-only Story A submission (no archivo, matches StudentWorkspace optional draft mode)
    text_sub = qa_client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "1",
            "tipo_historia": "A",
            "student_id": "103",
            "texto_opcional": "Avia una ves un faro antiguo en Cabo Polonio y despues escuchamos las olas.",
        },
    )
    assert text_sub.status_code == 201
    detail = text_sub.json()
    assert detail["mime_type"] == "text/plain"
    assert detail["metricas"]["coherencia_score"] is not None
    assert len(detail["metricas"]["errores_detectados"]) >= 1

    # Verify /media supports both ?sig= and ?token= query params (SPEC_CONTRACT parity)
    signed_url = detail["evidence_url"]
    assert "&sig=" in signed_url
    token_alias_url = signed_url.replace("&sig=", "&token=")
    assert qa_client.get(token_alias_url).status_code == 200

    # Expired timestamp rejected with 403
    expired_url = f"/api/v1/submissions/{detail['id']}/media?exp={int(time.time()) - 60}&sig=abc"
    assert qa_client.get(expired_url).status_code == 403

    # Missing signature rejected with 403
    no_sig_url = f"/api/v1/submissions/{detail['id']}/media?exp={int(time.time()) + 60}"
    assert qa_client.get(no_sig_url).status_code == 403

    # Error edge cases on POST /api/v1/submissions
    no_input = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "student_id": "103"},
    )
    assert no_input.status_code == 400

    empty_file = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "student_id": "103"},
        files={"archivo": ("empty.png", b"", "image/png")},
    )
    assert empty_file.status_code == 400

    unsupported = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "student_id": "103"},
        files={"archivo": ("malware.exe", b"MZ\x90\x00", "application/x-msdownload")},
    )
    assert unsupported.status_code == 415

    bad_historia = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "Z", "texto_opcional": "hola"},
    )
    assert bad_historia.status_code == 400

    # Filters parity on GET /api/v1/submissions (including lowercase nivel_alerta)
    filtered = qa_client.get(
        "/api/v1/submissions",
        params={"tipo_historia": "b", "nivel_alerta": "alta", "grado": "3ro"},
    )
    assert filtered.status_code == 200
    subs = filtered.json()["submissions"]
    assert len(subs) >= 1
    assert all(s["tipo_historia"] == "B" and s["nivel_alerta"] == "Alta" and s["grado"] == "3ro" for s in subs)

    # Socratic chat regular follow-up + 404 check
    chat_ok = qa_client.post(
        f"/api/v1/submissions/{detail['id']}/chat",
        json={"message": "¿Me das una pista para el final?"},
    )
    assert chat_ok.status_code == 200
    assert chat_ok.json()["reply"]
    assert qa_client.post("/api/v1/submissions/999999/chat", json={"message": "hola"}).status_code == 404


def test_analytics_filters_and_genai_sdk_safety_types(qa_client: TestClient):
    # Case-insensitive tipo_historia & grado filter on teacher-roster
    roster = qa_client.get(
        "/api/v1/analytics/teacher-roster",
        params={"grado": "5to", "tipo_historia": "b"},
    )
    assert roster.status_code == 200
    r_data = roster.json()
    assert r_data["total_estudiantes"] >= 2
    assert all(row["grado"] == "5to" for row in r_data["roster"])
    assert all(row["completó_a"] is False for row in r_data["roster"])

    # Executive analytics filtered by grado & centro
    exec_filtered = qa_client.get(
        "/api/v1/analytics/executive",
        params={"grado": "5to", "centro": "Artigas"},
    )
    assert exec_filtered.status_code == 200
    e_data = exec_filtered.json()
    assert len(e_data["por_grado"]) == 1
    assert e_data["por_grado"][0]["grado"] == "5to"

    # Verify google-genai SDK types & BLOCK_LOW_AND_ABOVE safety config instantiate cleanly
    from app.services.ai_pedagogical import GENAI_SDK_AVAILABLE, _build_strict_safety_settings

    assert GENAI_SDK_AVAILABLE is True
    safety = _build_strict_safety_settings()
    assert len(safety) == 4


def test_qa_multipart_form_edges_txt_upload_and_self_permission_updates(qa_client: TestClient):
    doc_token = qa_client.post("/api/v1/auth/login", json={"codigo": "DOC-12-201"}).json()["access_token"]
    st_token = qa_client.post("/api/v1/auth/login", json={"codigo": "EST-5A-103"}).json()["access_token"]
    dir_token = qa_client.post("/api/v1/auth/login", json={"codigo": "DIR-12-301"}).json()["access_token"]

    # 1. Empty string codigo in login returns 404 (never falls back to docente demo)
    assert qa_client.post("/api/v1/auth/login", json={"codigo": "   "}).status_code == 404

    # 2. POST /api/v1/activities handles wpm_esperado_min="" cleanly in multipart FormData
    act_a_empty_wpm = qa_client.post(
        "/api/v1/activities",
        data={
            "tipo_historia": "A",
            "grado": "4to",
            "titulo": "Relato libre sin WPM",
            "consigna": "Escribí una historia breve sobre tu barrio.",
            "wpm_esperado_min": "",
        },
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert act_a_empty_wpm.status_code == 201
    assert act_a_empty_wpm.json()["activity"]["wpm_esperado_min"] is None

    act_b_empty_wpm = qa_client.post(
        "/api/v1/activities",
        data={
            "tipo_historia": "B",
            "grado": "4to",
            "titulo": "Lectura sin WPM explícito",
            "consigna": "Lee el texto con pausas claras.",
            "texto_referencia": "El río brilla bajo el sol de la mañana.",
            "wpm_esperado_min": "",
        },
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert act_b_empty_wpm.status_code == 201
    assert act_b_empty_wpm.json()["activity"]["wpm_esperado_min"] == 90

    # Unsupported file type in manual activity returns 415; invalid WPM returns 400
    bad_act_file = qa_client.post(
        "/api/v1/activities",
        data={"tipo_historia": "A", "grado": "5to", "titulo": "Inválida", "consigna": "No permitido."},
        files={"archivo": ("bad.exe", b"MZ\x90\x00", "application/x-msdownload")},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert bad_act_file.status_code == 415

    bad_wpm = qa_client.post(
        "/api/v1/activities",
        data={"tipo_historia": "B", "grado": "5to", "titulo": "WPM bajo", "consigna": "Leer.", "wpm_esperado_min": "5"},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert bad_wpm.status_code == 400

    # 3. POST /api/v1/submissions handles student_id="" and .txt upload without texto_opcional
    st_empty_id = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "student_id": "", "texto_opcional": "Mi cuento propio."},
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert st_empty_id.status_code == 201
    assert st_empty_id.json()["student_id"] == 103

    txt_only_file = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "student_id": "103"},
        files={"archivo": ("cuento_santino.txt", "Avia una ves un sorro en el cabo.".encode("utf-8"), "text/plain")},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert txt_only_file.status_code == 201
    txt_detail = txt_only_file.json()
    assert "sorro" in txt_detail["transcripcion"]
    assert any(e["fragmento"] == "sorro" for e in txt_detail["metricas"]["errores_detectados"])

    # Story B uploaded by teacher with text only and with image + text
    b_text_only = qa_client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "2",
            "tipo_historia": "B",
            "student_id": "104",
            "texto_opcional": "Ayer fuimos al cine con varios amigos y nos reímos mucho.",
        },
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert b_text_only.status_code == 201
    assert b_text_only.json()["transcripcion"] == "Ayer fuimos al cine con varios amigos y nos reímos mucho."

    svg_img = b'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40"/></svg>'
    b_img_and_text = qa_client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "2",
            "tipo_historia": "B",
            "student_id": "104",
            "texto_opcional": "Lectura registrada con ficha adjunta.",
        },
        files={"archivo": ("ficha_lectura.svg", svg_img, "image/svg+xml")},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert b_img_and_text.status_code == 201
    assert b_img_and_text.json()["mime_type"] == "image/svg+xml"
    assert b_img_and_text.json()["transcripcion"] == "Lectura registrada con ficha adjunta."

    # 4. Custom role with submissions:create_own can submit without explicit student_id, and live RBAC refresh works
    custom_role = qa_client.post(
        "/api/v1/auth/roles",
        json={
            "slug": "alumno_becado",
            "nombre": "Alumno Becado",
            "permissions": ["submissions:create_own"],
        },
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert custom_role.status_code == 201
    custom_role_id = custom_role.json()["role"]["id"]

    custom_ent = qa_client.post(
        "/api/v1/auth/entities",
        json={
            "codigo_acceso": "BEC-5A-777",
            "nombre": "Camila Sosa",
            "email": "camila.sosa@discere.edu.uy",
            "role_slug": "alumno_becado",
            "grado": "5to",
            "centro": "Escuela Nº 12 Artigas - Montevideo",
        },
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert custom_ent.status_code == 201
    bec_id = custom_ent.json()["entity"]["id"]
    bec_token = qa_client.post("/api/v1/auth/login", json={"codigo": "BEC-5A-777"}).json()["access_token"]

    bec_sub = qa_client.post(
        "/api/v1/submissions",
        data={"activity_id": "1", "tipo_historia": "A", "texto_opcional": "Cuento de Camila en el faro."},
        headers={"Authorization": f"Bearer {bec_token}"},
    )
    assert bec_sub.status_code == 201
    assert bec_sub.json()["student_id"] == bec_id

    # Update role permissions in DB and confirm /auth/me reflects change immediately
    upd_perms = qa_client.put(
        f"/api/v1/auth/roles/{custom_role_id}/permissions",
        json={"permissions": ["submissions:create_own", "activities:create"]},
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert upd_perms.status_code == 200
    me_after = qa_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bec_token}"})
    assert me_after.status_code == 200
    assert set(me_after.json()["user"]["permissions"]) == {"submissions:create_own", "activities:create"}

    # Unknown API path must return JSON 404 (not SPA HTML)
    api_404 = qa_client.get("/api/v1/ruta-inexistente")
    assert api_404.status_code == 404
    assert api_404.headers.get("content-type", "").startswith("application/json")
