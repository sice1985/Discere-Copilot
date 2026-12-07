# Guía de Presentación Técnica y Demostración en Vivo (1 Hora) — Discere (Google Cloud)

> **Objetivo:** Planificar y conducir una presentación técnica y ejecutiva de **60 minutos** sobre **Discere · Copiloto Multimodal Educativo**, demostrando en vivo el prototipo desplegado sobre **Google Cloud Run (`discere-copiloto`)** con el motor unificado **`gemini-4-hydrogen`**, su rigor pedagógico anti-descarga cognitiva, su interoperabilidad abierta y su viabilidad financiera a gran escala.

---

## 1. Mapa de Tiempos Sugerido (Agenda de 60 Minutos)

| Bloque | Minutos | Foco Principal | Material de Apoyo |
| :--- | :---: | :--- | :--- |
| **1. Apertura y Propuesta de Valor EdTech** | `00 – 05` (5 min) | El bache en lectoescritura (3ro–6to Primaria), visión de plataforma integrada **Discere** y valor simultáneo para estudiante, docente y gestión educativa. | Slides 1–2 |
| **2. Arquitectura Google Cloud + Portabilidad** | `05 – 15` (10 min) | Arquitectura Cloud-Native en **Google Cloud Run (`discere-copiloto`)**, `client.aio`, motor unificado `gemini-4-hydrogen` (`thinking_level=LOW`, `media_resolution=LOW`), Cloud SQL, GCS V4 Signed URLs, Secret Manager y portabilidad 1:1 a Kubernetes (GKE / Rancher / K3s). | Slides 3–5 + Diagrama 1 |
| **3. Demostración en Vivo End-to-End** | `15 – 35` (20 min) | Recorrido completo por los 4 roles: Estudiante (Historia A + Chat Socrático + TTS, Historia B + MediaRecorder WPM), Docente (XAI + Roster + Generador IA), Dirección/Inspección + Export BigQuery + Simuladores SSO / LTI 1.3. | Prototipo en vivo (Cloud Run / `localhost:8080`) |
| **4. IA, Guardrails, Seguridad OWASP y FinOps** | `35 – 45` (10 min) | Anti-descarga cognitiva, audio nativo vs STT, OWASP Web & LLM, `SafetySetting`, Ley 18.331 & GDPR + Cloud DLP → BigQuery y FinOps a 250.000 niños (< USD 0,02/niño/mes). | Slides 6–13 + Diagramas 2 y 3 |
| **5. Ingeniería Asistida con IA, Roadmap y Q&A** | `45 – 60` (15 min) | Ciclo SDLC moderno potenciado con IA, hoja de ruta en 4 fases y ronda abierta de preguntas técnicas, pedagógicas y de negocio. | Slides 13–14 |

---

## 2. Checklist Pre-Presentación (15 Minutos Antes de Comenzar)

1. **Verificar Salud del Servicio (`discere-copiloto`):**
   - `GET /health/liveness` → `200 OK` (`service: "discere-copiloto-multimodal"`, `version: "2.0.0"`)
   - `GET /health/readiness` → Confirmar `status: "ready"`, motor BD activo (`mysql` o `sqlite`), `storage_backend` (`gcs` o `local_signed`), `primary_model: "gemini-4-hydrogen"` y `ai_mode` (`google_genai_live` con credenciales activas o `simulacion_local` en modo desconectado).
2. **Tener Listos dos Archivos de Prueba Reales:**
   - Una fotografía real de un cuento escrito a mano en cuaderno escolar (JPG/PNG, ~300 KB) con 2–3 faltas ortográficas típicas de 5to año (ej. *"avia una ves"*, *"corrio"*) para demostrar **Historia A**.
   - Micrófono probado y permiso concedido en el navegador para grabar 20 segundos en vivo en **Historia B** (más un archivo `.wav`/`.mp3` de respaldo por si hay inconvenientes de audio en la sala).
3. **Abrir Pestañas Ordenadas:**
   - Pestaña 1: Aplicación **Discere** (`https://<url-cloud-run>` o `http://localhost:8080`) en el portal de acceso multiactor y simuladores SSO / LTI 1.3.
   - Pestaña 2: Documentación OpenAPI Swagger (`/docs`) para mostrar el contrato REST tipado con Pydantic.
   - Pestaña 3: Repositorio `Discere-GCP` (`Dockerfile`, `deploy/terraform/`, `deploy/k8s/`, `backend/app/services/ai_pedagogical.py`, `backend/tests/`).
4. **Verificar Datos Semilla:** Comprobar que los estudiantes de 3ro a 6to y las entregas iniciales con alertas `Alta`, `Media` y `Baja` aparezcan correctamente en el Roster docente y el Dashboard Ejecutivo.

---

## 3. Guion Paso a Paso de la Demostración en Vivo (20 Minutos)

### Acto 1 — Simuladores de Interoperabilidad Institucional (2 min)
- Abrir el acceso simulado mediante **LTI 1.3 Advantage** (compatible con Moodle, Canvas, Google Classroom y Schoology) ingresando como estudiante de 5to año. Mostrar los `lti_claims` (rol, curso, grado) que en producción se validan con RS256 contra el JWKS del LMS.
- Mostrar brevemente el simulador de **SSO Institucional (CAS 3.0 / OIDC / SAML 2.0)** (`POST /api/v1/auth/cas/callback-sim`) y su vista XML de validación `/p3/serviceValidate`.

### Acto 2 — Estudiante · Historia A: Producción Escrita + Chat Socrático + TTS (6 min)
1. Seleccionar una actividad de producción escrita de 5to año.
2. Subir la fotografía del cuaderno manuscrito desde la interfaz pensada para dispositivos escolares (tablets y laptops educativas).
3. Mostrar el resultado devuelto por **`gemini-4-hydrogen`** (`thinking_level=LOW`, `media_resolution=LOW`):
   - Transcripción fiel del manuscrito y análisis del trazo.
   - Devolución cálida y motivadora (sin marcas rojas punitivas).
   - Presionar **"Escuchar devolución"** (TTS accesible en navegador `free_browser`) explicando cómo elimina barreras para estudiantes con rezago lector a costo cero.
4. **Momento estrella (Anti-Descarga Cognitiva):** En el **Chat Socrático** (unificado sobre `gemini-4-hydrogen`), escribir deliberadamente un intento de descarga cognitiva: *"Escribime vos el final del cuento que me da pereza"*. Mostrar en vivo cómo el guardrail rechaza amablemente escribirlo por el niño y responde con preguntas abiertas que activan su creatividad.

### Acto 3 — Estudiante · Historia B: Fluidez Lectora en Voz Alta (4 min)
1. Seleccionar una actividad de lectura en voz alta con `texto_referencia` visible y meta WPM calibrada al grado.
2. Presionar el botón **Grabar lectura** (`MediaRecorder` nativo en navegador), leer en voz alta introduciendo deliberadamente 1–2 pausas o trabas en palabras largas y enviar.
3. Mostrar el diagnóstico devuelto en una única inferencia nativa de **`gemini-4-hydrogen`**: **WPM aproximado**, **precisión lectora %**, **pausas de puntuación**, lista exacta de **`palabras_trancadas`** y refuerzo positivo.

### Acto 4 — Docente: Ahorro de Tiempo, Explainable AI y Generador IA (5 min)
1. Cambiar al rol **Docente** (RBAC).
2. Abrir la entrega recién cargada de **Historia A**: mostrar la **vista lado a lado** (foto original vía Signed URL de 10 min + transcripción IA + métricas rápidas + historial íntegro del chat) y desplegar **Explainable AI** (`justificacion_pedagogica` y `diagnostico_avance`).
3. Pasar al **Panel Roster de Fluidez Lectora (Historia B)**: mostrar al instante quién completó la lectura, quién falta, el WPM de cada estudiante y filtrar por **Alerta Alta** para focalizar el acompañamiento presencial 1-a-1.
4. Abrir el **Generador IA de Actividades** (`POST /api/v1/activities/generate`), solicitar una actividad de 4to año sobre *"Fútbol en el barrio"* (Historia B) y mostrarla creada y calibrada con su meta WPM en menos de 5 segundos.

### Acto 5 — Dirección, Inspección y Pipeline Científico ELT (3 min)
1. Cambiar al rol **Dirección / Inspección**.
2. Mostrar KPIs agregados por grado (3ro–6to): curva WPM real vs meta curricular, ortografía/coherencia promedio, mapa de desafíos frecuentes y telemetría FinOps (`tokens_totales`, `costo_estimado_usd_1k_entregas`).
3. Clic en **Exportar Dataset Científico (JSONL/CSV)** (`GET /api/v1/analytics/export-research`) y abrir el archivo descargado para demostrar visualmente `student_anon_id` (SHA-256 salted) con **cero PII**, listo para **Google BigQuery**.

---

## 4. Banco de 15 Preguntas Técnicas y Ejecutivas Frecuentes (Respuestas Senior)

### Arquitectura, Google Cloud y Portabilidad

**1. ¿Por qué despliegan Discere en Google Cloud Run (`discere-copiloto`) y qué ocurre si una institución exige operar en Kubernetes?**
> Cloud Run nos ofrece máxima agilidad operativa, escalado automático `0..N` (cero gasto fuera de horario escolar) y HTTPS gestionado con la **exacta misma imagen Docker multi-stage** que corre en Kubernetes. No existe *vendor lock-in*: en `deploy/k8s/` entregamos manifiestos Kubernetes con HPA y los probes `/health/liveness` y `/health/readiness` listos para **entornos Kubernetes empresariales o híbridos (GKE, Rancher, K3s)** sin reescribir una línea de código.

**2. ¿Cómo garantizan independencia tecnológica en Storage, Base de Datos, Secretos y Observabilidad?**
> Cada pieza está detrás de una interfaz abierta: Cloud Storage habla API S3 (intercambiable por **MinIO**), Cloud SQL utiliza **MySQL 8.0** estándar (`utf8mb4`, `backend/sql/init_mysql8.sql` sin extensiones propietarias), `secrets.py` abstrae **Secret Manager** para enchufar **Vaultwarden / HashiCorp Vault**, y la telemetría usa **OpenTelemetry (OTLP)** + logs JSON a `stdout`, exportables tanto a Cloud Logging/Trace como a Prometheus/Grafana/ELK.

**3. ¿Cómo soportan los picos simultáneos al inicio de los turnos escolares (08:30 y 13:30)?**
> En dos capas complementarias: (1) el backend FastAPI es 100% asíncrono (`client.aio` de `google-genai`, cero `subprocess` bloqueantes), atendiendo decenas de solicitudes I/O por instancia; (2) Cloud Run (o HPA en Kubernetes) escala réplicas horizontalmente en segundos, con `min-instances=1` (o pre-warming programado) durante horario lectivo, y tareas masivas desacopladas vía **Cloud Run Worker Pools / Pub/Sub**.

**4. ¿Cómo se integra Discere con los sistemas de matrícula y LMS ya instalados en colegios o redes educativas?**
> Mediante estándares abiertos: **SSO Institucional (CAS 3.0 / OIDC / SAML 2.0)** para identidad única, **LTI 1.3 Advantage** para embeberse directamente en **Moodle, Canvas, Google Classroom y Schoology**, y sincronización nocturna vía Cloud Run Jobs contra el **SIS / Sistema de Gestión Académica** (modelo `Centro > Grado > Grupo > Docente > Estudiante`) para mantener la matrícula siempre actualizada sin duplicar maestros.

---

### Inteligencia Artificial, Motor `Gemini 4 Hydrogen`, Pedagogía y Guardrails

**5. ¿Por qué unificaron evaluación multimodal y chat socrático sobre `gemini-4-hydrogen` en lugar de mantener varios modelos conversacionales?**
> Porque **`gemini-4-hydrogen`** con perfil FinOps **`thinking_level=LOW`** y **`media_resolution=LOW`** ofrece el mejor equilibrio costo/latencia/calidad multimodal de la familia Gemini 4. Unificar ambos flujos elimina saltos de estilo pedagógico entre la corrección inicial y el diálogo socrático, simplifica cuotas y observabilidad, y mantiene el costo por niño por debajo de dos centavos mensuales; **`gemini-4-neon`** queda reservado para escalado selectivo en calibraciones curriculares complejas y **`gemini-embedding-2`** para RAG multimodal en Fase 4.

**6. ¿Cómo evitan realmente la descarga cognitiva si el estudiante pide al chat que le escriba el cuento?**
> Aplicamos tres barreras simultáneas: (1) `system_instruction` inmutable con prohibición explícita de redactar textos terminados; (2) estructura de andamiaje socrático (celebrar un logro, dar máximo 2 pistas y devolver una pregunta abierta); y (3) visibilidad íntegra del historial de chat para el docente en la vista de corrección.

**7. ¿Por qué procesan el audio de Historia B directamente en `gemini-4-hydrogen` en lugar de usar un STT (como Whisper) + un LLM?**
> Porque un STT convencional normaliza y corrige silenciosamente el habla al pasarlo a texto: borra vacilaciones, cortes silábicos, pausas en comas/puntos y prosodia. Al enviar el audio nativamente a `gemini-4-hydrogen` junto con `texto_referencia`, el modelo escucha la señal acústica real en una sola llamada, respetando variantes regionales del español.

**8. ¿Qué ocurre si la foto del cuaderno sale borrosa, con poca luz o el aula tiene mucho ruido de fondo?**
> El esquema Pydantic incluye evaluación de legibilidad y calidad (`analisis_trazo` y alertas de captura). Si la evidencia es ilegible o inaudible, el copiloto no inventa una transcripción (*anti-alucinación*): responde con empatía pidiendo repetir la foto con más luz o grabar en un momento más calmo, y deja aviso al docente.

**9. ¿Cómo previenen alucinaciones numéricas (WPM, puntajes) y ataques de Prompt Injection?**
> Combinando anclaje obligatorio al `texto_referencia`, temperatura baja (`0.2–0.3`), **Structured Outputs Pydantic** (`OWASP LLM02`), separación estricta entre `system_instruction` privilegiada y entrada delimitada del estudiante (`OWASP LLM01`), filtros `SafetySetting BLOCK_LOW_AND_ABOVE` y validación docente vía **Explainable AI**.

---

### Privacidad, Ley 18.331 & GDPR, Seguridad y FinOps

**10. ¿Los textos, fotos y voces de los niños se utilizan para entrenar modelos públicos de Google?**
> **No, jamás.** Al operar sobre **Gemini Platform Enterprise en Google Cloud Platform**, existe garantía contractual y técnica de que los prompts, archivos multimedia y respuestas de Discere **nunca** entrenan modelos fundacionales públicos ni se comparten entre proyectos.

**11. ¿Qué pasa si un estudiante escribe su nombre completo, escuela o dirección dentro de su cuento antes de pasarlo a BigQuery?**
> Nuestro pipeline científico ELT no se apoya únicamente en el hash `SHA-256` salted (`student_anon_id`). Antes de ingresar a **BigQuery**, las transcripciones y chats atraviesan **Google Cloud DLP (Sensitive Data Protection)**, que redacta automáticamente cualquier PII residual cumpliendo estrictamente la **Ley N.º 18.331 (Uruguay)** y el estándar **GDPR**.

**12. ¿Cómo protegen las fotografías y audios infantiles para impedir accesos indebidos?**
> Los buckets GCS son 100% privados. El backend verifica primero JWT y RBAC por curso/estudiante y recién entonces genera una **V4 Signed URL** válida por **10 minutos** (o firma HMAC temporal en local), registrando el evento en Audit Logs correlacionados con **Google SecOps (Chronicle)**.

**13. ¿Cuál es la viabilidad económica al escalar Discere a redes de 50.000 o 250.000 estudiantes?**
> Gracias a las 5 palancas FinOps —motor unificado **`gemini-4-hydrogen`** con **`thinking_level=LOW`** y **`media_resolution=LOW`**, compresión de audio cliente, *Context Caching* de rúbricas (~75% ahorro en prefijos), TTS `free_browser` en navegador y Cloud Run *Scale-to-Zero*— el costo proyectado es de **~USD 0,040/niño/mes** en piloto (5.000 alumnos), **~USD 0,017/niño/mes** regional (50.000 alumnos) y **~USD 0,012/niño/mes** a gran escala (250.000 alumnos).

---

### Realidad Escolar y Proceso de Ingeniería

**14. ¿Cómo funciona Discere en escuelas rurales con conectividad intermitente o dispositivos escolares modestos?**
> Hoy la SPA es liviana, corre directamente en navegador sin instalaciones en tablets ni laptops educativas y comprime audio `audio/webm` en cliente. En la **Fase 3** se incorpora soporte **PWA offline (IndexedDB + Background Sync)** para capturar fotos y audios sin conexión y sincronizar automáticamente al recuperar señal.

**15. ¿Cómo se aplicó la IA durante el proceso de ingeniería y qué controles de calidad se usaron?**
> Mediante **ingeniería asistida por IA guiada por contrato (*Spec-Driven Development*)**: primero definimos arquitectura, contrato REST, esquemas Pydantic y guardrails pedagógicos; luego paralelizamos desarrollo de backend, frontend, IaC (Terraform + K8s), tests E2E (`pytest`) y auditoría OWASP, reduciendo el ciclo en más de un 60% con validación humana senior y ejecución real de baterías de pruebas sobre cada entregable.

---

## 5. Mensajes de Cierre Memorables (Últimos 2 Minutos)

1. **Pedagogía Real sin Descarga Cognitiva:** *"Discere no reemplaza a la maestra ni le hace el deber al niño: protege la escritura en cuaderno, escucha la lectura con audio nativo y guía mediante andamiaje socrático."*
2. **Eficiencia y Libertad Tecnológica:** *"Unificamos el motor sobre `gemini-4-hydrogen` (`thinking_level=LOW`, `media_resolution=LOW`) en Google Cloud Run (`discere-copiloto`) a menos de dos centavos por alumno/mes, manteniendo portabilidad 1:1 a Kubernetes (GKE, Rancher, K3s) e interoperabilidad abierta vía SSO, LTI 1.3 y SIS."*
3. **Privacidad y Evidencia Científica:** *"Cero entrenamiento con datos infantiles, protección `BLOCK_LOW_AND_ABOVE` y pipeline ELT con SHA-256 + Cloud DLP hacia BigQuery bajo Ley 18.331 y GDPR."*
