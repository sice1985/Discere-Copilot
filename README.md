# Discere · Copiloto Multimodal Educativo — Plataforma Educativa Cloud-Native (Google Cloud)

Solución integral **Cloud-Native sobre Google Cloud Platform (GCP)** para el acompañamiento personalizado de estudiantes de **3ro a 6to de Educación Primaria (8–12 años)**, diseñada con foco pedagógico anti-descarga cognitiva, interoperabilidad con ecosistemas educativos (**CAS 3.0**, **LTI 1.3 Advantage para LMS Institucional (Moodle, Canvas, Classroom, Schoology)**, **SIS / Sistema de Gestión Académica**) y portabilidad híbrida hacia clústeres **Kubernetes / Rancher**.

---

## 1. Historias de Usuario Implementadas (Discere)

| Historia | Foco Pedagógico | Flujo Estudiante (8–12 años) | Valor Docente y Multiactor |
| :--- | :--- | :--- | :--- |
| **Historia A** | **Producción Escrita + Chat Socrático** | Sube foto de su cuaderno manuscrito (o video/borrador) -> recibe transcripción, refuerzo positivo, preguntas abiertas **sin reescribir el cuento** y **chat socrático interactivo** con voz accesible (`es-UY`). | Vista lado a lado (evidencia original firmada vs. transcripción), métricas (`coherencia`, `ortografía`, `vocabulario`, `trazo`), historial completo de chat y sección *Explainable AI* (`justificacion_pedagogica`). |
| **Historia B** | **Fluidez Lectora en Voz Alta** | Visualiza el texto asignado por su docente y **graba su voz en vivo** (`MediaRecorder`) o sube audio/video -> recibe refuerzo cálido, consejos de pausas y palabras para practicar. | Roster de grupo con completitud (quién entregó y quién falta), **WPM aproximado**, precisión lectora, `palabras_trancadas` y semáforo de alertas (`Alta`, `Media`, `Baja`) para apoyo presencial. |

---

## 2. Arquitectura Cloud-Native en Google Cloud (2026)

- **Cómputo Serverless:** **Google Cloud Run v2** (`Dockerfile` multi-stage Node 22 + Python 3.12 no-root `appuser`, autoescalado `0..N`, probes `/health/liveness` y `/health/readiness`) + manifiestos portables en [`deploy/k8s/deployment-ha.yaml`](deploy/k8s/deployment-ha.yaml) para **GKE / Rancher**.
- **IA Generativa Multimodal (`google-genai` Unified SDK):**
  - **Primario Multimodal:** `gemini-4-hydrogen` (`client.aio.models.generate_content`, *Structured Outputs* JSON Pydantic, `temperature=0.25`, `SafetySetting` `BLOCK_LOW_AND_ABOVE` en las 4 categorías).
  - **Chat Socrático y Fallback:** `gemini-3.5-flash-lite` con reintento exponencial.
  - **Accesibilidad por Voz (TTS):** `gemini-3.8-flash-lite-tts` + fallback Web Speech API (`es-UY`).
  - **Modo Resiliente de Demo:** Cambia automáticamente entre `google_genai_live` (cuando detecta ADC / `GOOGLE_API_KEY`) y `simulacion_local` determinística para pruebas offline sin fricción.
- **Base de Datos Relacional & RBAC Dinámico:** **Cloud SQL for MySQL 8.0 Enterprise** (`utf8mb4_unicode_ci`, IAM Auth, PITR backups, DDL en [`backend/sql/init_mysql8.sql`](backend/sql/init_mysql8.sql)) + fallback y auto-migración idempotente en SQLite local (`discere_local.db`). Modela entidades con **`codigo_acceso` único**, tablas relacionales `roles`, `permissions` y `role_permissions` (8 permisos granulares editables en vivo), tareas a realizar con **texto y/o imagen firmada** y carga docente de tareas realizadas por alumno.

### Códigos de Acceso Semilla (Portal de Ingreso en BD)

| Código | Entidad | Rol | Capacidades Habilitadas en BD |
| :--- | :--- | :--- | :--- |
| `DOC-12-201` | Mtra. Mariana Gómez | `docente` | Carga manual de tarea a realizar (texto/imagen), generador IA, carga de tarea realizada por alumno, roster y corrección XAI |
| `EST-5A-103` | Santino Machado (5to) | `estudiante` | Visualización de consignas con imagen adjunta, entrega multimodal (foto/texto/audio en vivo o grabador nativo móvil) y chat socrático |
| `DIR-12-301` | Dir. Roberto Álvarez | `direccion` | Tablero ejecutivo del centro + Gestión Docente/Tareas + ABM de Entidades, Códigos y Matriz de Permisos por Rol |
| `INSP-UY-401` | Insp. Graciela Techera | `inspeccion` | Gobernanza nacional, FinOps, exportación anonimizada (JSONL/CSV sin PII) y ABM de Entidades/Roles/Permisos |
- **Almacenamiento Privado de Evidencias:** **Google Cloud Storage** privado con **V4 Signed URLs** (TTL 10 min) + modo local firmado con **HMAC-SHA256** temporal (`/api/v1/submissions/{id}/media?exp=...&sig=...`).
- **Seguridad, Privacidad (Ley 18.331) y Observabilidad:**
  - **Google Secret Manager** vía IAM Service Account (cero credenciales hardcodeadas).
  - **Google Cloud Armor (WAF OWASP + Rate Limiting)** en [`deploy/terraform/main.tf`](deploy/terraform/main.tf).
  - **Cabeceras OWASP** (`X-Content-Type-Options`, `Content-Security-Policy` frame-ancestors para LTI 1.3 de LMS Institucional, RBAC JWT multiactor).
  - **OpenTelemetry + JSON Structured Logging** compatible con **Cloud Logging** y **Cloud Trace**.
  - **Exportación Científica Anonimizada (`SHA-256` salted, cero PII):** `GET /api/v1/analytics/export-research?format=jsonl|csv` lista para ingesta ELT en **Google BigQuery**.

---

## 3. Ejecución Local Rápida y Verificación

### A) Backend FastAPI + Tests End-to-End (`pytest`)
```bash
# 1. Crear entorno virtual e instalar dependencias
python -m venv backend/.venv
backend/.venv/Scripts/activate   # En Linux/macOS: source backend/.venv/bin/activate
pip install -r backend/requirements.txt

# 2. Ejecutar suite completa E2E
pytest -v backend/tests

# 3. Iniciar servidor API (puerto 8080, carga SQLite + datos semilla automáticamente)
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8080 --reload
```

### B) Frontend React + Vite (Desarrollo)
```bash
cd frontend
npm install
npm run dev
```

### C) Contenedor Unificado con MySQL 8.0 (Docker Compose)
```bash
cp .env.example .env
docker compose up --build
# Abrir http://localhost:8080 y http://localhost:8080/docs
```

### D) Infraestructura como Código (Terraform GCP) y CI/CD
```bash
cd deploy/terraform
terraform init
terraform plan -var="project_id=TU_PROYECTO_GCP"
```
Pipeline CI/CD declarativo en [`cloudbuild.yaml`](cloudbuild.yaml): `pytest` -> build multi-stage -> Artifact Registry -> deploy zero-downtime en Cloud Run.

---

## 4. Gobernanza de Código (Estándares Discere)
- **Git-flow:** ramas `develop` -> `testing` -> `preprod` -> `master` con versionado semántico **SemVer** (`2.0.0`).
- **Principios:** separación estricta por capas (`api/`, `services/`, `models/`, `schemas/`, `core/`), configuración 12-Factor, pruebas automatizadas previas al empaquetado.
