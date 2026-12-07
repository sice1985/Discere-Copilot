# Arquitectura Técnica Cloud-Native en Google Cloud Platform — Discere · Copiloto Multimodal Educativo

> **Versión:** `2.1.0` (Edición Google Cloud Native · `gemini-4-hydrogen` FinOps · Portable K8s)  
> **Audiencia:** Equipos de Arquitectura Cloud, Seguridad, MLOps y Direcciones Académicas / EdTech  
> **Alcance:** Discere — Asistente Multimodal Educativo de Lectoescritura (3ro a 6to de Primaria, 8–12 años)

---

## 1. Visión Arquitectónica y Principios de Diseño

**Discere** (*Copiloto Multimodal Educativo*) implementa una arquitectura **Cloud-Native Serverless sobre Google Cloud Platform (GCP)** desplegada en **Google Cloud Run (`discere-copiloto`)**, diseñada bajo cinco principios no negociables:

1. **Pedagogía sin Descarga Cognitiva (*Anti-Cognitive Offloading*):** Los `system_instruction` y flujos conversacionales aplican andamiaje socrático (*scaffolding*) y prohíben explícitamente redactar o completar tareas por el estudiante.
2. **Dos Flujos Pedagógicos Multimodales Nucleares:**
   - **Historia A — Producción Escrita + Chat Socrático Posterior:** Ingesta de fotos de manuscritos en cuaderno escolar (o video/texto), OCR y evaluación contextualizada a edad y grado, diálogo continuo con memoria del borrador sobre **`gemini-4-hydrogen`** y panel docente lado a lado con *Explainable AI*.
   - **Historia B — Fluidez Lectora en Voz Alta:** Grabación nativa en navegador (`MediaRecorder`, sin apps externas en tablets o laptops educativas) o subida de audio/video comparada directamente contra `texto_referencia` (sin STT intermedio), devolviendo WPM, precisión lectora, pausas de puntuación, `palabras_trancadas` y alertas semaforizadas en el roster docente.
3. **Asincronismo Real y Motor Unificado `Gemini 4 Hydrogen`:** Backend FastAPI 100% asíncrono (`async/await`) con el cliente `client.aio` del SDK unificado `google-genai>=2.33.0,<3` (cero `subprocess` bloqueantes), operando evaluación multimodal y chat socrático sobre **`gemini-4-hydrogen`** con perfil FinOps **`thinking_level=LOW`** y **`media_resolution=LOW`**.
4. **Interoperabilidad Abierta y Portabilidad Total (Sin *Vendor Lock-In*):** Integración estándar con **SSO Institucional (CAS 3.0 / OIDC / SAML 2.0)**, **LMS Institucionales (Moodle, Canvas, Google Classroom, Schoology)** vía **LTI 1.3 Advantage** y **SIS / Sistemas de Gestión Académica y Matriculación**. El mismo `Dockerfile` multi-stage raíz, storage compatible S3, MySQL 8.0 estándar, proveedor de secretos abstraído y trazas OpenTelemetry permiten desplegar indistintamente en **Google Cloud Run** o en **entornos Kubernetes empresariales / híbridos (GKE, Rancher, K3s)**.
5. **Privacidad por Diseño (Ley N.º 18.331 Uruguay & GDPR) y Zero Trust:** Cero credenciales en código, V4 Signed URLs de 10 minutos, protección perimetral Cloud Armor, `SafetySetting BLOCK_LOW_AND_ABOVE` para menores y pipeline ELT con hash `SHA-256` salted + Google Cloud DLP hacia BigQuery.

---

## 2. Diagrama de Arquitectura Cloud-Native (Google Cloud Platform)

```mermaid
flowchart LR
    subgraph Ecosistema["Ecosistema Educativo Discere y Actores"]
        EST["Estudiante (8-12 años)\nHist. A (Foto/Chat) · Hist. B (Audio)"]
        DOC["Docente de Aula\nCorrección XAI · Roster WPM · Gen IA"]
        DIR["Dirección / Inspección\nDashboards Macro · ELT"]
        SSO["LMS (LTI 1.3) · SSO (CAS/OIDC/SAML) · SIS"]
    end

    subgraph Edge["Perímetro Zero Trust"]
        WAF["Google Cloud Armor\n(WAF OWASP + DDoS)"]
        LB["Cloud Load Balancing\n(HTTPS TLS 1.3)"]
    end

    subgraph GCP["Google Cloud Platform — Discere (Serverless & Portable K8s)"]
        subgraph Run["Google Cloud Run: discere-copiloto (0..N réplicas · $PORT)"]
            SPA["SPA React + Vite + Tailwind"]
            API["FastAPI Async (Uvicorn)\nRBAC · SSO/LTI · OTel · Probes"]
        end

        SM["Google Secret Manager\n+ Workload Identity IAM"]

        subgraph AI["Gemini Platform (google-genai client.aio)"]
            G1["gemini-4-hydrogen\n(Motor Principal y Conversacional\nthinking=LOW · media_res=LOW)"]
            G2["gemini-4-neon\n(Escalado Rúbricas Complejas)"]
            G3["gemini-embedding-2\n(RAG Curricular) + TTS Híbrido"]
        end

        GCS["Google Cloud Storage\n(S3-Compat · V4 Signed URLs 10m)"]
        SQL["Cloud SQL for MySQL 8.0\n(discere_copiloto · HA · PITR)"]
    end

    subgraph ObsELT["Observabilidad, SecOps y Ciencia de Datos"]
        OTEL["Cloud Logging + Cloud Trace\n+ Google SecOps (Chronicle)"]
        DLP["Cloud Run Job ELT\nSHA-256 Salted + Cloud DLP"]
        BQ["Google BigQuery\n(Data Warehouse sin PII)"]
    end

    EST --> SSO
    DOC --> SSO
    DIR --> SSO
    SSO --> WAF --> LB --> SPA
    LB --> API
    API <--> SM
    API <--> G1
    API <--> G2
    API <--> G3
    API <--> GCS
    API <--> SQL
    API -.-> OTEL
    SQL --> DLP --> BQ
```

---

## 3. Componentes de Infraestructura en Google Cloud

### 3.1 Cómputo Serverless: Google Cloud Run (`discere-copiloto`)
- **Empaquetado:** `Dockerfile` multi-stage en la raíz del repositorio (`Node` construye `frontend/dist`; etapa final `python:3.12-slim` no-root ejecuta FastAPI sirviendo API REST + SPA compilada).
- **Contrato de ejecución:** Escucha obligatoriamente en `0.0.0.0` sobre `$PORT` (default `8080`).
- **Auto-escalado escolar:** `min-instances=1` en horario lectivo (cero *cold starts*) y `min-instances=0` fuera de horario (ahorro estimado ~65% en noches, fines de semana y recesos escolares).
- **Probes de Alta Disponibilidad:**
  - `GET /health/liveness` → `{"status": "ok", "service": "discere-copiloto-multimodal", "version": "2.0.0"}`
  - `GET /health/readiness` → `{"status": "ready", "database_backend": "mysql"|"sqlite", "storage_backend": "gcs"|"local_signed", "ai_mode": "google_genai_live"|"simulacion_local", "primary_model": "gemini-4-hydrogen"}`
- **Infraestructura como Código:** Provisionada vía Terraform (`deploy/terraform/` usando `google_cloud_run_v2_service`, `google_sql_database_instance`, GCS, Secret Manager e IAM) y `cloudbuild.yaml` hacia **Artifact Registry**.

### 3.2 Base de Datos: Cloud SQL for MySQL 8.0 Enterprise
- **Motor:** `MYSQL_8_0`, edición `ENTERPRISE`, base de datos `discere_copiloto`, charset `utf8mb4_unicode_ci`, respaldos diarios automatizados y *Point-in-Time Recovery (PITR)*.
- **Conectividad segura:** Cloud SQL Auth Proxy / VPC privada con `cloudsql_iam_authentication = "on"` y rol `roles/cloudsql.instanceUser`.
- **Portabilidad y Demo Instantánea:** ORM **SQLAlchemy 2.0** más DDL/DML puro en `backend/sql/init_mysql8.sql` (100% estándar MySQL 8.0 sin tipos propietarios). Cuando `DATABASE_URL` no está definida localmente, inicializa automáticamente `sqlite:///./discere_local.db` con auto-seed completo de estudiantes (3ro–6to), docente, dirección, inspección, actividades y entregas pre-evaluadas.

### 3.3 Evidencia Multimodal: Google Cloud Storage (GCS)
- Buckets estrictamente privados con cifrado en reposo **AES-256 / Cloud KMS (CMEK)** y políticas de ciclo de vida (*lifecycle*).
- Exposición exclusiva mediante **V4 Signed URLs** con expiración de **10 minutos** generadas únicamente tras validar RBAC en la API.
- **Modo local offline:** Cuando `GCS_BUCKET_NAME` no está configurado, el servicio aplica firma HMAC temporal (`/api/v1/submissions/{id}/media?exp=...&sig=...`) reproduciendo idéntica semántica de mínimo privilegio.
- **Portabilidad S3:** 100% intercambiable con **MinIO** on-prem mediante la interfaz desacoplada `storage_service.py` y la interoperabilidad S3 de GCS.

### 3.4 Secretos e Identidad: Google Secret Manager + Workload Identity IAM
- Cero credenciales, tokens ni contraseñas hardcodeadas en el repositorio.
- Secretos gestionados: `discere-jwt-signing-key`, `discere-media-hmac-key`, `discere-research-anon-salt` y `discere-gemini-api-key`.
- Service Account dedicada con principio de mínimo privilegio:
  - `roles/aiplatform.user` (invocación Gemini Platform vía ADC)
  - `roles/secretmanager.secretAccessor` (resolución en runtime)
  - `roles/cloudsql.client` y `roles/cloudsql.instanceUser`
  - `roles/storage.objectUser` + `roles/iam.serviceAccountTokenCreator` (firma V4 Signed URLs)
- Adaptador `app/core/secrets.py` preparado para operar con **Vaultwarden / HashiCorp Vault** en despliegues híbridos u on-premise.

---

## 4. Estrategia de IA Multimodal Unificada (`Gemini 4 Hydrogen`)

Toda invocación se realiza mediante el **SDK unificado oficial `google-genai>=2.33.0,<3`** (`from google import genai; from google.genai import types`), con soporte nativo para Google Cloud Platform (`GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION="global"`, `GOOGLE_GENAI_USE_ENTERPRISE="true"`) o clave API gestionada por Secret Manager, más modo de respaldo determinístico (`simulacion_local`) para demos desconectadas.

| Modelo / Componente | Rol en Discere | Configuración y Justificación Técnica |
| :--- | :--- | :--- |
| **`gemini-4-hydrogen`** *(Primario Multimodal)* | Evaluación multimodal primaria (Historias A y B) | Ventana 1M tokens. Perfil FinOps **`thinking_level=LOW`** y **`media_resolution=LOW`**. OCR de manuscritos escolares + análisis nativo de audio (prosodia, pausas, vacilaciones, WPM) en una única inferencia sin pipelines STT/OCR encadenados. |
| **`gemini-4-hydrogen`** *(Conversacional & Gen)* | Chat socrático multi-turno y Generador IA de actividades | Motor conversacional unificado con **`thinking_level=LOW`**, memoria del borrador, consistencia de tono pedagógico y resiliencia mediante *exponential backoff* ante `429`/`503` + fallback `simulacion_local`. |
| **`gemini-4-neon`** *(Escalado)* | Calibración curricular compleja (batch / selectivo) | Razonamiento profundo reservado para alineación de rúbricas curriculares oficiales y auditoría pedagógica fuera de la ruta crítica de costo y latencia diaria. |
| **`gemini-embedding-2`** *(RAG — Fase 4)* | Embeddings multimodales curriculares | Espacio vectorial unificado (texto, imagen, PDF, audio) para indexar programas de Educación Primaria y bibliotecas digitales institucionales. |
| **TTS Accesible Híbrido** | Accesibilidad por voz (rezago lector / dislexia) | Modo FinOps `TTS_COST_MODE=free_browser` (Web Speech API costo cero en navegador) con escalamiento opcional a síntesis neuronal cloud (`gemini-3.8-flash-lite-tts`). |

### Guardrails, Structured Outputs y Protección Infantil
- **Salidas Estructuradas:** `response_mime_type="application/json"` + `response_schema=<PydanticModel>` en cada evaluación diagnóstica, eliminando fallos de parseo e inyección XSS (*OWASP LLM02*).
- **Temperatura Calibrada:** `0.2–0.3` en evaluaciones diagnósticas (consistencia y baja alucinación); `0.5` en chat socrático (calidez y variedad de preguntas detonadoras).
- **Filtros de Seguridad Infantil:** `SafetySetting` fijado en `BLOCK_LOW_AND_ABOVE` en las 4 categorías (`HARM_CATEGORY_DANGEROUS_CONTENT`, `HARM_CATEGORY_HARASSMENT`, `HARM_CATEGORY_HATE_SPEECH`, `HARM_CATEGORY_SEXUALLY_EXPLICIT`).
- **Anti-Descarga Cognitiva:** `system_instruction` inmutable que prohíbe redactar o reescribir cuentos completos; exige refuerzo positivo específico, máximo 2–3 pistas graduadas y preguntas abiertas.

---

## 5. Contrato de API REST e Interoperabilidad Educativa

### 5.1 Endpoints Principales
- **Salud:** `GET /health/liveness`, `GET /health/readiness`
- **Identidad y Simuladores SSO / LTI:** `GET /api/v1/auth/demo-users`, `POST /api/v1/auth/login`, `POST /api/v1/auth/cas/callback-sim`, `POST /api/v1/auth/lti/launch-sim`, `GET /api/v1/auth/me`
- **Actividades:** `GET /api/v1/activities`, `POST /api/v1/activities/generate` (rol `docente`)
- **Entregas, Chat y Voz:** `POST /api/v1/submissions`, `GET /api/v1/submissions`, `GET /api/v1/submissions/{id}`, `GET /api/v1/submissions/{id}/media`, `POST /api/v1/submissions/{id}/chat`, `POST /api/v1/tts/speak`
- **Analítica y ELT:** `GET /api/v1/analytics/teacher-roster`, `GET /api/v1/analytics/executive`, `GET /api/v1/analytics/export-research?format=jsonl|csv`

### 5.2 Flujo de Integración con SSO Institucional, LMS (LTI 1.3) y SIS

```mermaid
sequenceDiagram
    participant U as Estudiante / Docente
    participant LMS as LMS (LTI 1.3) / SSO Institucional
    participant API as Cloud Run (discere-copiloto)
    participant SIS as SIS Sync (Cloud Run Job)
    participant DB as Cloud SQL MySQL 8.0

    Note over SIS,DB: Sincronización nocturna: Centro > Grado > Grupo > Docente > Estudiante
    SIS->>DB: Upsert jerarquía académica (sin duplicar maestros)

    U->>LMS: Abre actividad en LMS (Moodle/Canvas/Classroom/Schoology) o SSO
    LMS->>API: Launch JWT (RS256) o Ticket/Token SSO (CAS 3.0 / OIDC / SAML 2.0)
    API->>LMS: Valida firma contra JWKS (LTI 1.3) o endpoint IdP (/p3/serviceValidate)
    LMS-->>API: Identidad verificada + claims (rol, curso, grado)
    API->>DB: Resuelve contexto RBAC (grupo/centro)
    API-->>U: Emite JWT de sesión corta y carga vista autorizada
```

---

## 6. Matriz de Estándares de Ingeniería y Portabilidad Kubernetes (GKE / Rancher / K3s)

| Estándar de Ingeniería | En Google Cloud Platform (Discere) | Portabilidad Directa a Kubernetes Híbrido (GKE / Rancher / K3s) |
| :--- | :--- | :--- |
| **Contenerización** | `Dockerfile` multi-stage raíz → Artifact Registry → Cloud Run (`discere-copiloto`) | Misma imagen Docker desplegada vía `deploy/k8s/` + Helm Charts |
| **Microservicios y HA** | Réplicas stateless `0..N`, `/health/liveness` y `/health/readiness` | `HorizontalPodAutoscaler` (HPA) + `livenessProbe` / `readinessProbe` |
| **Storage y Datos** | Google Cloud Storage (API S3) + Cloud SQL MySQL 8.0 (`discere_copiloto`) | MinIO S3 + MySQL 8.0+ on-prem (+ `pgvector`/Milvus en Fase 4) |
| **Observabilidad** | Logs JSON `stdout` + OpenTelemetry (`discere.*`) → Cloud Logging & Trace | Colector OTLP → Prometheus / Grafana / ELK / Jaeger sin cambios de código |
| **Seguridad y Secretos** | Secret Manager IAM + Cloud Armor WAF + OWASP Web/LLM | Vaultwarden / HashiCorp Vault + Ingress WAF + mismos middlewares OWASP |
| **Calidad de Código** | Git-flow (`develop`, `testing`, `preprod`, `master`), SemVer, DRY | Idéntico flujo CI/CD en GitLab CI / GitHub Actions + suite `pytest` |

---

## 7. Gobernanza de Datos (Ley 18.331 & GDPR), Seguridad OWASP y FinOps

### 7.1 Pipeline Científico ELT (Cero PII)
1. **Cloud SQL MySQL 8.0:** Aísla PII operativa (tablas maestras SIS) de las métricas JSON pedagógicas.
2. **Seudonimización Criptográfica:** `student_anon_id = SHA-256(student_id + salt)` con `salt` rotativa custodiada en Secret Manager (`discere-research-anon-salt`), verificable en vivo en `GET /api/v1/analytics/export-research`.
3. **Google Cloud DLP (Sensitive Data Protection):** Inspecciona y redacta automáticamente nombres propios, domicilios o datos personales presentes en transcripciones o diálogos.
4. **Google BigQuery:** Almacena datasets longitudinales particionados para investigación educativa Discere y tableros Looker Studio, con garantía contractual de **cero entrenamiento de modelos públicos** con datos de menores.

### 7.2 Modelo FinOps a Gran Escala (Hasta 250.000+ Estudiantes)
- **Palancas:**
  1. Motor unificado **`gemini-4-hydrogen`** con **`thinking_level=LOW`** (máxima eficiencia económica tanto en evaluación multimodal como en chat socrático; escalado **`gemini-4-neon`** reservado a procesos batch).
  2. **`media_resolution=LOW`** en imágenes/video escolares + compresión de audio cliente (`16–24 kbps` mono).
  3. ***Context Caching*** de rúbricas curriculares (~75% descuento en tokens de prefijo repetidos).
  4. **TTS en modo `free_browser`** por defecto (costo cero en navegador) + límites de turnos y telemetría en vivo (`costo_estimado_usd_1k_entregas`).
  5. ***Scale-to-Zero*** en Google Cloud Run (`discere-copiloto`, ~65% ahorro fuera del horario escolar).
- **Proyección estimada:** ~**USD 0,040/niño/mes** en piloto institucional (5.000 alumnos), ~**USD 0,017/niño/mes** regional (50.000 alumnos) y ~**USD 0,012/niño/mes** a gran escala (250.000 alumnos, USD 2.400–3.700/mes totales).
