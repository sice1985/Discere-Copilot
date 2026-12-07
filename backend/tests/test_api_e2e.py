"""Comprehensive E2E pytest suite validating every contract endpoint, RBAC, multimodal AI, and Ley 18.331 export."""

from __future__ import annotations

import csv
import io
import json
import os
import struct
import sys
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Force deterministic local AI mode & isolated test DB before importing app
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["FORCE_LOCAL_AI_SIMULATION"] = "true"
os.environ["DISABLE_GCP_SECRET_MANAGER"] = "true"
TEST_DB_PATH = BACKEND_DIR / "test_discere_e2e.db"
if TEST_DB_PATH.exists():
    TEST_DB_PATH.unlink()
os.environ["SQLITE_FALLBACK_PATH"] = str(TEST_DB_PATH)
os.environ.pop("DATABASE_URL", None)

from app.main import app  # noqa: E402


def _make_sample_wav_bytes() -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        wf.writeframes(struct.pack("<" + "h" * 1600, *([400] * 1600)))
    return buf.getvalue()


def _make_sample_svg_bytes() -> bytes:
    return (
        b'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">'
        b'<rect width="200" height="100" fill="#fff"/>'
        b'<text x="10" y="50">Avia una ves un faro</text></svg>'
    )


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as tc:
        yield tc
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


def test_health_endpoints_and_owasp_headers(client: TestClient):
    live = client.get("/health/liveness")
    assert live.status_code == 200
    assert live.json() == {
        "status": "ok",
        "service": "discere-copiloto-multimodal",
        "version": "2.0.0",
    }
    assert live.headers.get("x-content-type-options") == "nosniff"
    assert "frame-ancestors" in live.headers.get("content-security-policy", "")

    ready = client.get("/health/readiness")
    assert ready.status_code == 200
    data = ready.json()
    assert data["status"] == "ready"
    assert data["database_backend"] == "sqlite"
    assert data["storage_backend"] == "local_signed"
    assert data["ai_mode"] == "simulacion_local"
    assert data["primary_model"] == "gemini-4-hydrogen"


def test_multiactor_auth_cas_and_lti_simulators(client: TestClient):
    users_res = client.get("/api/v1/auth/demo-users")
    assert users_res.status_code == 200
    users = users_res.json()["users"]
    roles = {u["rol"] for u in users}
    assert {"estudiante", "docente", "direccion", "inspeccion"}.issubset(roles)
    students = [u for u in users if u["rol"] == "estudiante"]
    assert len(students) >= 6

    # Standard login
    login_res = client.post("/api/v1/auth/login", json={"user_id": 201})
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert login_data["token_type"] == "bearer"
    assert login_data["user"]["rol"] == "docente"

    # /me with Bearer token
    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {login_data['access_token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["user"]["id"] == 201

    # CAS 3.0 simulator
    cas_res = client.post("/api/v1/auth/cas/callback-sim", json={"role": "inspeccion"})
    assert cas_res.status_code == 200
    cas_data = cas_res.json()
    assert cas_data["protocol"] == "CAS 3.0"
    assert "<cas:authenticationSuccess>" in cas_data["cas_xml_preview"]
    assert cas_data["user"]["rol"] == "inspeccion"

    # LTI 1.3 Advantage simulator
    lti_res = client.post(
        "/api/v1/auth/lti/launch-sim",
        json={"role": "estudiante", "course_context": "LMS-5TO-A", "grado": "5to"},
    )
    assert lti_res.status_code == 200
    lti_data = lti_res.json()
    assert lti_data["protocol"] == "LTI 1.3 Advantage"
    assert lti_data["user"]["rol"] == "estudiante"
    assert lti_data["user"]["grado"] == "5to"
    assert lti_data["lti_claims"]["https://purl.imsglobal.org/spec/lti/claim/version"] == "1.3.0"


def test_activities_list_and_rbac_ai_generation(client: TestClient):
    res = client.get("/api/v1/activities")
    assert res.status_code == 200
    activities = res.json()["activities"]
    assert len(activities) >= 8
    assert any(a["tipo_historia"] == "A" and a["grado"] == "5to" for a in activities)
    assert any(a["tipo_historia"] == "B" and a["texto_referencia"] for a in activities)

    # Filter query
    res_b = client.get("/api/v1/activities", params={"grado": "5to", "tipo_historia": "B"})
    assert res_b.status_code == 200
    assert all(a["tipo_historia"] == "B" and a["grado"] == "5to" for a in res_b.json()["activities"])

    # RBAC: student cannot generate teacher activities (403)
    st_token = client.post("/api/v1/auth/login", json={"user_id": 103}).json()["access_token"]
    forbidden = client.post(
        "/api/v1/activities/generate",
        json={"tipo_historia": "B", "grado": "5to", "tematica": "Ballenas en Rocha", "dificultad": "intermedia"},
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert forbidden.status_code == 403

    # RBAC: teacher succeeds (201)
    doc_token = client.post("/api/v1/auth/login", json={"user_id": 201}).json()["access_token"]
    created = client.post(
        "/api/v1/activities/generate",
        json={"tipo_historia": "B", "grado": "5to", "tematica": "Ballenas en Rocha", "dificultad": "intermedia"},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert created.status_code == 201
    act = created.json()["activity"]
    assert act["created_by_ai"] is True
    assert act["tipo_historia"] == "B"
    assert act["texto_referencia"] is not None
    assert act["wpm_esperado_min"] >= 80


def test_story_a_multimodal_upload_signed_media_and_socratic_chat(client: TestClient):
    st_token = client.post("/api/v1/auth/login", json={"user_id": 103}).json()["access_token"]
    svg_bytes = _make_sample_svg_bytes()

    sub_res = client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "1",
            "tipo_historia": "A",
            "texto_opcional": "Avia una ves un faro luminoso en Cabo Polonio y despues vimos lobos marinos.",
        },
        files={"archivo": ("cuaderno_prueba.svg", svg_bytes, "image/svg+xml")},
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert sub_res.status_code == 201
    detail = sub_res.json()
    assert detail["tipo_historia"] == "A"
    assert detail["student_id"] == 103
    assert detail["modo_ia"] == "simulacion_local"
    assert detail["modelo_utilizado"] == "gemini-4-hydrogen"
    assert detail["metricas"]["coherencia_score"] is not None
    assert detail["metricas"]["ortografia_score"] is not None
    assert len(detail["preguntas_socraticas"]) >= 2
    assert detail["justificacion_pedagogica"]
    assert "/media?exp=" in detail["evidence_url"]

    # Verify Signed URL serves actual evidence
    media_ok = client.get(detail["evidence_url"])
    assert media_ok.status_code == 200
    assert media_ok.content == svg_bytes

    # Verify tampered signature is rejected with 403
    bad_url = detail["evidence_url"].split("&sig=")[0] + "&sig=invalid_signature"
    media_bad = client.get(bad_url)
    assert media_bad.status_code == 403

    # Verify Socratic Chat follow-up & anti-cognitive-offloading guardrail
    chat_res = client.post(
        f"/api/v1/submissions/{detail['id']}/chat",
        json={"message": "Escribime vos todo el cuento del faro por favor"},
    )
    assert chat_res.status_code == 200
    chat_data = chat_res.json()
    assert "no puedo escribirlo por vos" in chat_data["reply"].lower()
    assert chat_data["modelo_utilizado"] == "gemini-4-hydrogen"
    assert len(chat_data["chat_messages"]) == 2

    # Verify detail endpoint persists chat history
    detail_again = client.get(f"/api/v1/submissions/{detail['id']}")
    assert detail_again.status_code == 200
    assert len(detail_again.json()["chat_messages"]) == 2


def test_story_b_audio_fluency_and_tts(client: TestClient):
    st_token = client.post("/api/v1/auth/login", json={"user_id": 104}).json()["access_token"]
    wav_bytes = _make_sample_wav_bytes()

    sub_res = client.post(
        "/api/v1/submissions",
        data={"activity_id": "2", "tipo_historia": "B"},
        files={"archivo": ("lectura_julieta.wav", wav_bytes, "audio/wav")},
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert sub_res.status_code == 201
    detail = sub_res.json()
    assert detail["tipo_historia"] == "B"
    assert detail["metricas"]["palabras_por_minuto"] is not None
    assert detail["metricas"]["precision_lectora_pct"] is not None
    assert detail["metricas"]["pausas_puntuacion_score"] is not None
    assert isinstance(detail["metricas"]["palabras_trancadas"], list)
    assert detail["nivel_alerta"] in ("Alta", "Media", "Baja")
    assert detail["texto_referencia"] is not None

    # Signed audio URL works
    audio_res = client.get(detail["evidence_url"])
    assert audio_res.status_code == 200
    assert audio_res.content[:4] == b"RIFF"

    # TTS accessible fallback
    tts_res = client.post("/api/v1/tts/speak", json={"text": "¡Excelente lectura, Julieta!"})
    assert tts_res.status_code == 200
    tts_data = tts_res.json()
    assert tts_data["mode"] == "web_speech"
    assert tts_data["lang"] == "es-UY"


def test_analytics_roster_executive_and_anonymized_research_export(client: TestClient):
    # Teacher Roster
    roster_res = client.get("/api/v1/analytics/teacher-roster")
    assert roster_res.status_code == 200
    roster_data = roster_res.json()
    assert roster_data["total_estudiantes"] >= 6
    assert roster_data["alertas_altas"] >= 2
    assert len(roster_data["roster"]) >= 6
    first_row = roster_data["roster"][0]
    assert "completó_a" in first_row
    assert "completó_b" in first_row

    # Executive Dashboard
    exec_res = client.get("/api/v1/analytics/executive")
    assert exec_res.status_code == 200
    exec_data = exec_res.json()
    assert exec_data["resumen_global"]["total_entregas"] >= 10
    assert exec_data["resumen_global"]["centros_monitoreados"] >= 2
    assert len(exec_data["por_grado"]) == 4
    assert len(exec_data["desafios_frecuentes"]) >= 1

    # Anonymized Research Export (JSONL) - Verify ZERO PII (Ley 18.331)
    jsonl_res = client.get("/api/v1/analytics/export-research", params={"format": "jsonl"})
    assert jsonl_res.status_code == 200
    lines = [line for line in jsonl_res.text.strip().splitlines() if line]
    assert len(lines) >= 10
    sample_record = json.loads(lines[0])
    assert sample_record["student_anon_id"].startswith("anon_")
    assert "nombre" not in sample_record
    assert "email" not in sample_record
    assert "Santino" not in jsonl_res.text
    assert "discere.edu.uy" not in jsonl_res.text

    # Anonymized Research Export (CSV)
    csv_res = client.get("/api/v1/analytics/export-research", params={"format": "csv"})
    assert csv_res.status_code == 200
    rows = list(csv.DictReader(io.StringIO(csv_res.text)))
    assert len(rows) >= 10
    assert rows[0]["student_anon_id"].startswith("anon_")
    assert "Lucas" not in csv_res.text


def test_seeded_submissions_signed_media_and_unified_spa(client: TestClient):
    # Verify all seeded submissions return working Signed URLs for both Story A (SVG) and Story B (WAV)
    subs = client.get("/api/v1/submissions").json()["submissions"]
    assert len(subs) >= 10
    seed_a = next(s for s in subs if s["id"] == 1)
    seed_b = next(s for s in subs if s["id"] == 2)

    img_res = client.get(seed_a["evidence_url"])
    assert img_res.status_code == 200
    assert b"<svg" in img_res.content

    wav_res = client.get(seed_b["evidence_url"])
    assert wav_res.status_code == 200
    assert wav_res.content[:4] == b"RIFF"

    # Verify unified SPA serving on "/" when frontend/dist exists
    root_res = client.get("/")
    assert root_res.status_code == 200
    frontend_index = BACKEND_DIR.parent / "frontend" / "dist" / "index.html"
    if frontend_index.exists():
        assert "text/html" in root_res.headers.get("content-type", "")
        assert "<!doctype html" in root_res.text.lower() or "<html" in root_res.text.lower()


def test_access_code_login_and_db_permissions(client: TestClient):
    expected_codes = [
        ("doc-12-201", "DOC-12-201", "docente", "activities:create"),
        ("est-5a-103", "EST-5A-103", "estudiante", "submissions:create_own"),
        ("dir-12-301", "DIR-12-301", "direccion", "entities:manage"),
        ("INSP-UY-401", "INSP-UY-401", "inspeccion", "analytics:export_research"),
    ]
    for raw_code, canonical_code, expected_role, expected_perm in expected_codes:
        res = client.post("/api/v1/auth/login", json={"codigo": raw_code})
        assert res.status_code == 200
        body = res.json()
        user = body["user"]
        assert user["codigo_acceso"] == canonical_code
        assert user["rol"] == expected_role
        assert user["role_nombre"]
        assert user["activo"] is True
        assert expected_perm in user["permissions"]

    # Unknown entity code returns 404
    bad_code = client.post("/api/v1/auth/login", json={"codigo": "NO-EXISTE-999"})
    assert bad_code.status_code == 404


def test_manual_activity_creation_with_image_and_rbac(client: TestClient):
    doc_token = client.post("/api/v1/auth/login", json={"codigo": "DOC-12-201"}).json()["access_token"]
    st_token = client.post("/api/v1/auth/login", json={"codigo": "EST-5A-103"}).json()["access_token"]
    svg_bytes = _make_sample_svg_bytes()

    # Student cannot create manual activity (403)
    forbidden = client.post(
        "/api/v1/activities",
        data={
            "tipo_historia": "A",
            "grado": "5to",
            "titulo": "Intento estudiante",
            "consigna": "No debería permitirse.",
        },
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert forbidden.status_code == 403

    # Teacher creates manual Story A activity with prompt image (201)
    created = client.post(
        "/api/v1/activities",
        data={
            "tipo_historia": "A",
            "grado": "5to",
            "titulo": "Observando el mapa del faro",
            "consigna": "Observa la imagen adjunta y escribe un relato de aventura en tu cuaderno.",
        },
        files={"archivo": ("mapa_faro.svg", svg_bytes, "image/svg+xml")},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert created.status_code == 201
    act = created.json()["activity"]
    assert act["created_by_ai"] is False
    assert act["attachment_name"] == "mapa_faro.svg"
    assert act["attachment_mime"] == "image/svg+xml"
    assert act["attachment_url"] is not None
    assert f"/api/v1/activities/{act['id']}/media?exp=" in act["attachment_url"]

    # Signed activity attachment URL serves the exact uploaded image
    media_ok = client.get(act["attachment_url"])
    assert media_ok.status_code == 200
    assert media_ok.content == svg_bytes

    # Tampered signature rejected with 403
    bad_url = act["attachment_url"].split("&sig=")[0] + "&sig=invalid"
    assert client.get(bad_url).status_code == 403


def test_teacher_submission_for_student_and_submission_rbac(client: TestClient):
    doc_token = client.post("/api/v1/auth/login", json={"codigo": "DOC-12-201"}).json()["access_token"]
    st_token = client.post("/api/v1/auth/login", json={"codigo": "EST-5A-103"}).json()["access_token"]
    insp_token = client.post("/api/v1/auth/login", json={"codigo": "INSP-UY-401"}).json()["access_token"]
    svg_bytes = _make_sample_svg_bytes()

    # Teacher uploads completed task (text + image) on behalf of student 103 (201)
    doc_sub = client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "1",
            "tipo_historia": "A",
            "student_id": "103",
            "texto_opcional": "Avia una ves una expedicion al faro blanco del Cabo Polonio.",
        },
        files={"archivo": ("hoja_santino_docente.svg", svg_bytes, "image/svg+xml")},
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert doc_sub.status_code == 201
    assert doc_sub.json()["student_id"] == 103

    # Student 103 cannot upload submission on behalf of student 104 (403)
    st_for_other = client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "1",
            "tipo_historia": "A",
            "student_id": "104",
            "texto_opcional": "Texto ajeno no permitido.",
        },
        headers={"Authorization": f"Bearer {st_token}"},
    )
    assert st_for_other.status_code == 403

    # Inspection role has neither create_own nor create_for_student (403)
    insp_sub = client.post(
        "/api/v1/submissions",
        data={
            "activity_id": "1",
            "tipo_historia": "A",
            "texto_opcional": "Prueba inspección sin permiso de entrega.",
        },
        headers={"Authorization": f"Bearer {insp_token}"},
    )
    assert insp_sub.status_code == 403


def test_entities_roles_permissions_crud_and_analytics_rbac(client: TestClient):
    dir_token = client.post("/api/v1/auth/login", json={"codigo": "DIR-12-301"}).json()["access_token"]
    insp_token = client.post("/api/v1/auth/login", json={"codigo": "INSP-UY-401"}).json()["access_token"]
    st_token = client.post("/api/v1/auth/login", json={"codigo": "EST-5A-103"}).json()["access_token"]

    # Analytics RBAC: student blocked on teacher-roster & executive (403)
    assert client.get(
        "/api/v1/analytics/teacher-roster",
        headers={"Authorization": f"Bearer {st_token}"},
    ).status_code == 403
    assert client.get(
        "/api/v1/analytics/executive",
        headers={"Authorization": f"Bearer {st_token}"},
    ).status_code == 403

    # Research export: direccion blocked (403), inspeccion allowed (200)
    assert client.get(
        "/api/v1/analytics/export-research",
        params={"format": "jsonl"},
        headers={"Authorization": f"Bearer {dir_token}"},
    ).status_code == 403
    assert client.get(
        "/api/v1/analytics/export-research",
        params={"format": "jsonl"},
        headers={"Authorization": f"Bearer {insp_token}"},
    ).status_code == 200

    # List roles & permissions catalog
    roles_res = client.get("/api/v1/auth/roles")
    assert roles_res.status_code == 200
    roles_payload = roles_res.json()
    assert len(roles_payload["available_permissions"]) == 8
    assert len(roles_payload["roles"]) >= 4

    # Create a custom role and update its permissions
    new_role_res = client.post(
        "/api/v1/auth/roles",
        json={
            "slug": "coordinador_tic",
            "nombre": "Coordinador TIC",
            "descripcion": "Apoyo tecnológico escolar",
            "permissions": ["activities:create"],
        },
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert new_role_res.status_code == 201
    custom_role = new_role_res.json()["role"]
    assert custom_role["slug"] == "coordinador_tic"
    assert custom_role["permissions"] == ["activities:create"]

    upd_role_res = client.put(
        f"/api/v1/auth/roles/{custom_role['id']}/permissions",
        json={"permissions": ["activities:create", "analytics:school_view"]},
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert upd_role_res.status_code == 200
    assert upd_role_res.json()["role"]["permissions"] == ["activities:create", "analytics:school_view"]

    # Create a new entity assigned to the custom role
    create_ent = client.post(
        "/api/v1/auth/entities",
        json={
            "codigo_acceso": "TIC-12-901",
            "nombre": "Prof. Valeria Núñez",
            "email": "valeria.nunez@discere.edu.uy",
            "role_slug": "coordinador_tic",
            "centro": "Escuela Nº 12 Artigas - Montevideo",
        },
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert create_ent.status_code == 201
    ent = create_ent.json()["entity"]
    assert ent["codigo_acceso"] == "TIC-12-901"
    assert "analytics:school_view" in ent["permissions"]

    # Login with the new entity works and can access /executive
    ent_login = client.post("/api/v1/auth/login", json={"codigo": "TIC-12-901"})
    assert ent_login.status_code == 200
    ent_token = ent_login.json()["access_token"]
    assert client.get(
        "/api/v1/analytics/executive",
        headers={"Authorization": f"Bearer {ent_token}"},
    ).status_code == 200

    # Deactivate entity via PATCH -> login and Bearer access return 403
    deact = client.patch(
        f"/api/v1/auth/entities/{ent['id']}",
        json={"activo": False},
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert deact.status_code == 200
    assert deact.json()["entity"]["activo"] is False

    assert client.post("/api/v1/auth/login", json={"codigo": "TIC-12-901"}).status_code == 403
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {ent_token}"},
    ).status_code == 403

    # GET /api/v1/auth/entities lists both active and inactive entities
    ent_list = client.get(
        "/api/v1/auth/entities",
        headers={"Authorization": f"Bearer {dir_token}"},
    )
    assert ent_list.status_code == 200
    all_ents = ent_list.json()["entities"]
    assert any(e["id"] == ent["id"] and e["activo"] is False for e in all_ents)


