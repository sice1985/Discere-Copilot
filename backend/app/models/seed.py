"""Rich initial seed data and synthetic local media assets for instant demo readiness."""

from __future__ import annotations

import json
import math
import struct
import wave
from datetime import datetime, timedelta, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import Activity, ChatMessage, Permission, Role, Submission, User

SEED_PERMISSIONS: list[tuple[str, str]] = [
    ("submissions:create_own", "Subir su propia tarea realizada y usar chat socrático"),
    ("activities:create", "Cargar manualmente tarea a realizar con texto y/o imagen"),
    ("activities:generate_ai", "Generar tarea a realizar asistida con IA"),
    ("submissions:create_for_student", "Cargar texto o imagen de tarea realizada en nombre de un alumno"),
    ("submissions:review_group", "Ver seguimiento del grupo y corregir tareas realizadas"),
    ("analytics:school_view", "Ver métricas ejecutivas del centro educativo"),
    ("analytics:export_research", "Exportar dataset científico anonimizado (JSONL/CSV)"),
    ("entities:manage", "Administrar entidades, códigos de acceso y roles/permisos"),
]

SEED_ROLES: list[tuple[str, str, str, list[str]]] = [
    (
        "estudiante",
        "Estudiante",
        "Alumno de educación primaria con acceso a entrega propia y chat socrático.",
        ["submissions:create_own"],
    ),
    (
        "docente",
        "Docente",
        "Maestro de aula con creación de actividades, carga en nombre de alumnos y seguimiento.",
        [
            "activities:create",
            "activities:generate_ai",
            "submissions:create_for_student",
            "submissions:review_group",
        ],
    ),
    (
        "direccion",
        "Dirección Escolar",
        "Equipo directivo con vista de centro, gestión pedagógica y administración de entidades.",
        [
            "activities:create",
            "activities:generate_ai",
            "submissions:create_for_student",
            "submissions:review_group",
            "analytics:school_view",
            "entities:manage",
        ],
    ),
    (
        "inspeccion",
        "Inspección Nacional",
        "Inspección educativa con analítica macro, exportación científica anonimizada y gestión de entidades.",
        [
            "activities:generate_ai",
            "submissions:review_group",
            "analytics:school_view",
            "analytics:export_research",
            "entities:manage",
        ],
    ),
]

SEED_USER_CODES: dict[int, str] = {
    101: "EST-3A-101",
    102: "EST-4B-102",
    103: "EST-5A-103",
    104: "EST-5A-104",
    105: "EST-6A-105",
    106: "EST-3B-106",
    201: "DOC-12-201",
    301: "DIR-12-301",
    401: "INSP-UY-401",
}


def _ensure_rbac_seed(db: Session) -> dict[str, Role]:
    """Idempotently seed permissions and base roles in the database."""
    perms_by_code: dict[str, Permission] = {
        p.code: p for p in db.query(Permission).all()
    }
    for code, descripcion in SEED_PERMISSIONS:
        if code not in perms_by_code:
            perm = Permission(code=code, descripcion=descripcion)
            db.add(perm)
            perms_by_code[code] = perm
    db.flush()

    roles_by_slug: dict[str, Role] = {
        r.slug: r for r in db.query(Role).all()
    }
    for slug, nombre, descripcion, perm_codes in SEED_ROLES:
        if slug not in roles_by_slug:
            role = Role(
                slug=slug,
                nombre=nombre,
                descripcion=descripcion,
                permissions=[perms_by_code[c] for c in perm_codes if c in perms_by_code],
            )
            db.add(role)
            roles_by_slug[slug] = role
    db.flush()
    return roles_by_slug


def _build_notebook_svg(title: str, student_name: str, grado: str, lines: list[str]) -> bytes:
    """Generate a clean notebook-page SVG simulating a child's handwritten draft."""
    line_elements = []
    y_start = 138
    step = 42
    for idx in range(10):
        y = y_start + idx * step
        line_elements.append(
            f'<line x1="76" y1="{y}" x2="754" y2="{y}" stroke="#c9daf8" stroke-width="1.5" />'
        )
    text_elements = []
    for idx, line in enumerate(lines[:9]):
        y = y_start - 9 + idx * step
        text_elements.append(
            f'<text x="92" y="{y}" font-family="Comic Sans MS, Segoe Print, cursive" '
            f'font-size="21" fill="#1e3a5f">{escape(line)}</text>'
        )

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="820" height="580" viewBox="0 0 820 580">
  <rect width="820" height="580" rx="18" fill="#fffdf6" stroke="#d9d2c5" stroke-width="3"/>
  <rect x="0" y="0" width="66" height="580" rx="14" fill="#f7f2e7"/>
  <line x1="68" y1="0" x2="68" y2="580" stroke="#e57373" stroke-width="2.5"/>
  <circle cx="34" cy="110" r="10" fill="#ffffff" stroke="#c8bfb0" stroke-width="2"/>
  <circle cx="34" cy="290" r="10" fill="#ffffff" stroke="#c8bfb0" stroke-width="2"/>
  <circle cx="34" cy="470" r="10" fill="#ffffff" stroke="#c8bfb0" stroke-width="2"/>
  <text x="92" y="54" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="bold" fill="#2b579a">
    Cuaderno de Lengua - {escape(student_name)} ({escape(grado)})
  </text>
  <text x="92" y="88" font-family="Comic Sans MS, Segoe Print, cursive" font-size="25" font-weight="bold" fill="#0f2942">
    {escape(title)}
  </text>
  {''.join(line_elements)}
  {''.join(text_elements)}
</svg>"""
    return svg.encode("utf-8")


def _write_synthetic_wav(target: Path, duration_sec: float = 2.6, base_freq: float = 290.0) -> None:
    """Create a short, valid, pleasant PCM WAV audio file representing a reading clip."""
    sample_rate = 16000
    n_samples = int(sample_rate * duration_sec)
    target.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(target), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_samples):
            t = i / sample_rate
            # Gentle syllable-like amplitude modulation
            syllable_env = 0.5 + 0.5 * math.sin(2 * math.pi * 3.2 * t)
            fade = min(1.0, t / 0.15, (duration_sec - t) / 0.15)
            freq = base_freq + 35.0 * math.sin(2 * math.pi * 0.9 * t)
            val = 0.25 * fade * syllable_env * math.sin(2 * math.pi * freq * t)
            frames.extend(struct.pack("<h", int(max(-1.0, min(1.0, val)) * 32767)))
        wf.writeframes(bytes(frames))


def ensure_seed_media(storage_root: Path) -> None:
    """Ensure local seed evidence artifacts exist on disk so Signed URLs serve real files."""
    storage_root.mkdir(parents=True, exist_ok=True)

    notebooks = {
        "seed/historia_a_lucas_3ro.svg": (
            "El zorro del arroyo",
            "Lucas Pérez",
            "3ro",
            [
                "Avia una ves un sorro chiquito en el monte.",
                "El sorro encontro una mochila asul serquita del agua",
                "y despues abrio el sierre con la pata.",
                "Adentro avia una linterna y un cuaderno con dibujos.",
                "El sorro se puso contento y fue a buscar al dueno.",
            ],
        ),
        "seed/historia_a_valentina_4to.svg": (
            "El tren del tiempo",
            "Valentina Silva",
            "4to",
            [
                "Si pudiera viajar en el tren del tiempo iria al ano 1830.",
                "Caminaria por la plaza de Montevideo y saludaria a los",
                "ninos de esa epoca. Les contaria que ahora usamos tablets",
                "escolares para estudiar y que tenemos libros digitales.",
                "Al volver guardaria una carta antigua en mi bolsillo.",
            ],
        ),
        "seed/historia_a_santino_5to.svg": (
            "Un misterio en el Cabo Polonio",
            "Santino Machado",
            "5to",
            [
                "Avia una ves una tarde de viento fuerte en el Cabo Polonio.",
                "Mientras caminabamos cerca de los lobos marinos encontre",
                "una botella verde enterrada en la arena humeda.",
                "Adentro tenia un mapa viejo del faro y una nota que decia:",
                "busca la luz cuando baje la marea. Corri a contarle a mi amiga.",
            ],
        ),
        "seed/historia_a_julieta_5to.svg": (
            "La huella junto al faro",
            "Julieta Rodríguez",
            "5to",
            [
                "Al amanecer, la niebla cubria las dunas del Cabo Polonio.",
                "De pronto descubrimos una brujula de bronce brillando entre",
                "las caracolas. Aunque la aguja giraba sin detenerse, senalaba",
                "hacia una pequena cueva detras del faro blanco.",
                "Decidimos anotar cada pista en nuestra libreta de exploradores.",
            ],
        ),
        "seed/historia_a_mateo_6to.svg": (
            "Cronica desde la Base Artigas",
            "Mateo Fernández",
            "6to",
            [
                "Isla Rey Jorge, 14 de julio. El termometro marca ocho grados",
                "bajo cero mientras el equipo cientifico uruguayo revisa los",
                "sensores de hielo marino. Hoy observamos pinguinos cerca de la",
                "bahia y registramos datos climaticos fundamentales para cuidar",
                "nuestro oceano. La cooperacion internacional se vive cada dia.",
            ],
        ),
    }

    for rel_key, (title, student_name, grado, lines) in notebooks.items():
        path = storage_root / rel_key
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(_build_notebook_svg(title, student_name, grado, lines))

    audios = {
        "seed/historia_b_lucas_3ro.wav": (2.8, 280.0),
        "seed/historia_b_valentina_4to.wav": (2.5, 310.0),
        "seed/historia_b_santino_5to.wav": (2.4, 260.0),
        "seed/historia_b_mateo_6to.wav": (2.3, 240.0),
        "seed/historia_b_sofia_3ro.wav": (2.7, 330.0),
    }
    for rel_key, (dur, freq) in audios.items():
        path = storage_root / rel_key
        if not path.exists():
            _write_synthetic_wav(path, duration_sec=dur, base_freq=freq)


def seed_initial_data(db: Session) -> None:
    """Populate rich initial multi-actor data and RBAC catalog idempotently."""
    settings = get_settings()
    ensure_seed_media(Path(settings.local_storage_dir))

    roles_by_slug = _ensure_rbac_seed(db)

    if db.query(User).count() > 0:
        existing_users = db.query(User).all()
        used_codes = {u.codigo_acceso.upper() for u in existing_users if u.codigo_acceso}
        changed = False
        for u in existing_users:
            if not u.codigo_acceso:
                candidate = SEED_USER_CODES.get(u.id) or f"{(u.rol or 'USR')[:3].upper()}-{u.id}"
                while candidate.upper() in used_codes:
                    candidate = f"{candidate}-X"
                u.codigo_acceso = candidate
                used_codes.add(candidate.upper())
                changed = True
            if u.role_id is None and u.rol in roles_by_slug:
                u.role_id = roles_by_slug[u.rol].id
                changed = True
            if u.activo is None:
                u.activo = True
                changed = True
        if changed:
            db.flush()
        db.commit()
        return

    now = datetime.now(timezone.utc)

    users = [
        User(
            id=101,
            codigo_acceso=SEED_USER_CODES[101],
            nombre="Lucas Pérez",
            email="lucas.perez@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="3ro",
            edad=8,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo="3ro A",
            activo=True,
        ),
        User(
            id=102,
            codigo_acceso=SEED_USER_CODES[102],
            nombre="Valentina Silva",
            email="valentina.silva@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="4to",
            edad=9,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo="4to B",
            activo=True,
        ),
        User(
            id=103,
            codigo_acceso=SEED_USER_CODES[103],
            nombre="Santino Machado",
            email="santino.machado@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="5to",
            edad=11,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo="5to A",
            activo=True,
        ),
        User(
            id=104,
            codigo_acceso=SEED_USER_CODES[104],
            nombre="Julieta Rodríguez",
            email="julieta.rodriguez@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="5to",
            edad=10,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo="5to A",
            activo=True,
        ),
        User(
            id=105,
            codigo_acceso=SEED_USER_CODES[105],
            nombre="Mateo Fernández",
            email="mateo.fernandez@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="6to",
            edad=12,
            centro="Escuela Nº 45 José Pedro Varela - Canelones",
            grupo="6to A",
            activo=True,
        ),
        User(
            id=106,
            codigo_acceso=SEED_USER_CODES[106],
            nombre="Sofía Cabrera",
            email="sofia.cabrera@estudiante.discere.edu.uy",
            rol="estudiante",
            role_id=roles_by_slug["estudiante"].id,
            grado="3ro",
            edad=8,
            centro="Escuela Nº 45 José Pedro Varela - Canelones",
            grupo="3ro B",
            activo=True,
        ),
        User(
            id=201,
            codigo_acceso=SEED_USER_CODES[201],
            nombre="Mtra. Mariana Gómez",
            email="mariana.gomez@discere.edu.uy",
            rol="docente",
            role_id=roles_by_slug["docente"].id,
            grado="5to",
            edad=None,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo="5to A",
            activo=True,
        ),
        User(
            id=301,
            codigo_acceso=SEED_USER_CODES[301],
            nombre="Dir. Roberto Álvarez",
            email="roberto.alvarez@direccion.discere.edu.uy",
            rol="direccion",
            role_id=roles_by_slug["direccion"].id,
            grado=None,
            edad=None,
            centro="Escuela Nº 12 Artigas - Montevideo",
            grupo=None,
            activo=True,
        ),
        User(
            id=401,
            codigo_acceso=SEED_USER_CODES[401],
            nombre="Insp. Graciela Techera",
            email="graciela.techera@inspeccion.discere.edu.uy",
            rol="inspeccion",
            role_id=roles_by_slug["inspeccion"].id,
            grado=None,
            edad=None,
            centro="Inspección Nacional — Red Discere",
            grupo=None,
            activo=True,
        ),
    ]
    db.add_all(users)
    db.flush()

    activities = [
        Activity(
            id=1,
            tipo_historia="A",
            grado="5to",
            titulo="Un misterio en el Cabo Polonio",
            consigna=(
                "Escribe en tu cuaderno un cuento corto sobre un descubrimiento inesperado "
                "en la playa del Cabo Polonio. Cuenta qué encontró el protagonista, qué sintió "
                "y qué decidió hacer. Luego saca una foto clara de tu hoja para conversar con tu copiloto."
            ),
            texto_referencia=None,
            wpm_esperado_min=None,
            created_by_ai=False,
        ),
        Activity(
            id=2,
            tipo_historia="B",
            grado="5to",
            titulo="Tarde de cine con amigos",
            consigna="Lee en voz alta el siguiente párrafo respetando las comas y los puntos, sin apurarte.",
            texto_referencia=(
                "Ayer fuimos al cine con varios amigos. Fue difícil ponernos de acuerdo al elegir "
                "la película, pero al final votamos por una aventura en el espacio. Compramos pop "
                "y nos sentamos en la fila del medio. Al salir, caminamos por la rambla comentando "
                "nuestras escenas favoritas y riéndonos sin parar."
            ),
            wpm_esperado_min=100,
            created_by_ai=False,
        ),
        Activity(
            id=3,
            tipo_historia="A",
            grado="3ro",
            titulo="El zorro del monte nativo",
            consigna=(
                "Escribe en tu cuaderno una historia corta sobre un zorro curioso que encuentra "
                "una mochila olvidada cerca del arroyo. ¿Qué habrá adentro?"
            ),
            texto_referencia=None,
            wpm_esperado_min=None,
            created_by_ai=False,
        ),
        Activity(
            id=4,
            tipo_historia="B",
            grado="3ro",
            titulo="La huerta de la escuela",
            consigna="Lee con voz clara este texto sobre la huerta escolar, haciendo una pequeña pausa en cada punto.",
            texto_referencia=(
                "En la huerta de nuestra escuela plantamos lechuga, tomates y zanahorias. Todos los "
                "martes regamos las plantas con mucho cuidado y observamos cómo crecen las hojas verdes. "
                "Cuando llegue la primavera, prepararemos una gran ensalada para compartir con las familias."
            ),
            wpm_esperado_min=75,
            created_by_ai=False,
        ),
        Activity(
            id=5,
            tipo_historia="A",
            grado="4to",
            titulo="Viaje en el tren del tiempo",
            consigna=(
                "Imagina que subes a un tren que viaja al pasado del Uruguay. Escribe en tu cuaderno "
                "qué lugar visitarías y qué les contarías a los niños de esa época."
            ),
            texto_referencia=None,
            wpm_esperado_min=None,
            created_by_ai=False,
        ),
        Activity(
            id=6,
            tipo_historia="B",
            grado="4to",
            titulo="El tamboril de la esquina",
            consigna="Lee el párrafo en voz alta cuidando la entonación y los signos de puntuación.",
            texto_referencia=(
                "Cada domingo por la tarde, el sonido del candombe recorre las calles del barrio. "
                "Las lonjas se templan al calor del fuego mientras los vecinos salen a la vereda con "
                "el mate. Los niños practican el ritmo con entusiasmo y aprenden que la música une a "
                "toda la comunidad."
            ),
            wpm_esperado_min=90,
            created_by_ai=False,
        ),
        Activity(
            id=7,
            tipo_historia="A",
            grado="6to",
            titulo="Crónica desde la Antártida Uruguaya",
            consigna=(
                "Escribe en tu cuaderno una breve crónica periodística imaginando que acompañas a un "
                "equipo científico en la Base Artigas. Incluye fecha, lugar y un hallazgo relevante."
            ),
            texto_referencia=None,
            wpm_esperado_min=None,
            created_by_ai=False,
        ),
        Activity(
            id=8,
            tipo_historia="B",
            grado="6to",
            titulo="Innovación en el río Uruguay",
            consigna="Lee en voz alta el artículo escolar manteniendo fluidez, precisión y pausas expresivas.",
            texto_referencia=(
                "Un equipo de estudiantes diseñó un pequeño robot acuático capaz de medir la temperatura "
                "y la claridad del agua del río. Antes de probarlo, ajustaron los sensores solares y "
                "registraron cada hipótesis en su bitácora. Su proyecto demostró que la ciencia escolar "
                "puede cuidar los ecosistemas locales."
            ),
            wpm_esperado_min=115,
            created_by_ai=False,
        ),
    ]
    db.add_all(activities)
    db.flush()

    submissions = [
        # 1: Santino (5to, Historia A - Baja)
        Submission(
            id=1,
            tipo_historia="A",
            student_id=103,
            activity_id=1,
            file_name="cuaderno_santino_cabo_polonio.svg",
            mime_type="image/svg+xml",
            storage_key="seed/historia_a_santino_5to.svg",
            transcripcion=(
                "Avia una ves una tarde de viento fuerte en el Cabo Polonio. Mientras caminabamos "
                "cerca de los lobos marinos encontre una botella verde enterrada en la arena humeda. "
                "Adentro tenia un mapa viejo del faro y una nota que decia: busca la luz cuando baje "
                "la marea. Corri a contarle a mi amiga."
            ),
            mensaje_estudiante=(
                "¡Qué comienzo tan atrapante, Santino! Lograste crear mucho suspenso con la botella "
                "verde y el mensaje misterioso del faro. Te propongo revisar algunas palabritas con "
                "tilde y la forma de escribir 'había una vez' para que tu cuento brille todavía más."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Qué sintió tu amiga cuando le mostraste el mapa del faro?",
                    "¿Qué pista escondida podrían encontrar al bajar la marea?",
                    "Si relees la primera oración, ¿cómo se escribe 'había una vez' con 'h' y 'z'?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Santino produce una narrativa coherente con inicio y conflicto bien planteados para 5to grado. "
                "Presenta errores ortográficos puntuales en fórmulas de inicio ('avia una ves') y omisión de tildes "
                "en pretéritos (caminábamos, encontré, tenía, corrió)."
            ),
            justificacion_pedagogica=(
                "Se aplicó andamiaje socrático sin reescribir el borrador del niño para preservar la autoría "
                "y activar la metacognición ortográfica sobre pretéritos y uso de h/b/z."
            ),
            diagnostico_avance=(
                "Nivel esperado para 5to grado en coherencia narrativa; oportunidad de consolidación en acentuación "
                "de verbos en pasado."
            ),
            analisis_trazo="Letra cursiva-imprenta legible, renglón estable y separación adecuada entre palabras.",
            coherencia_score=86,
            ortografia_score=76,
            vocabulario_score=83,
            nivel_alerta="Baja",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=480,
            tokens_salida=320,
            latencia_ms=1120,
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "Avia una ves", "sugerencia": "Había una vez", "tipo": "ortografía"},
                    {"fragmento": "caminabamos", "sugerencia": "caminábamos", "tipo": "acentuación"},
                    {"fragmento": "encontre", "sugerencia": "encontré", "tipo": "acentuación"},
                ],
                ensure_ascii=False,
            ),
            created_at=now - timedelta(hours=18),
        ),
        # 2: Santino (5to, Historia B - Baja)
        Submission(
            id=2,
            tipo_historia="B",
            student_id=103,
            activity_id=2,
            file_name="lectura_santino_cine.wav",
            mime_type="audio/wav",
            storage_key="seed/historia_b_santino_5to.wav",
            transcripcion=(
                "Ayer fuimos al cine con varios amigos. Fue difícil ponernos de acuerdo al elegir "
                "la película, pero al final votamos por una aventura en el espacio. Compramos pop "
                "y nos sentamos en la fila del medio. Al salir, caminamos por la rambla comentando "
                "nuestras escenas favoritas y riéndonos sin parar."
            ),
            mensaje_estudiante=(
                "¡Excelente lectura, Santino! Se nota que disfrutaste el texto y mantuviste un ritmo "
                "muy claro. Solo practicá despacito la palabra 'riéndonos' para pronunciarla con total seguridad."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Notaste cómo el punto antes de 'Al salir' ayuda a tomar aire para la última oración?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Fluidez lectora acorde al estándar de 5to grado (108 WPM, precisión 96%). "
                "Respeta pausas mayores y presenta una leve vacilación aislada en palabra esdrújula."
            ),
            justificacion_pedagogica=(
                "Refuerzo positivo sobre ritmo sostenido con foco focalizado en decodificación de "
                "palabras esdrújulas con diptongo."
            ),
            diagnostico_avance="Fluidez consolidada para 5to grado; listo para textos con diálogos expresivos.",
            palabras_por_minuto=108.0,
            precision_lectora_pct=96.0,
            pausas_puntuacion_score=88,
            palabras_trancadas_json=json.dumps(["riéndonos"], ensure_ascii=False),
            errores_detectados_json=json.dumps(
                [{"fragmento": "riéndonos", "sugerencia": "Separar en sílabas: rién-do-nos", "tipo": "fluidez"}],
                ensure_ascii=False,
            ),
            nivel_alerta="Baja",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=510,
            tokens_salida=290,
            latencia_ms=1050,
            created_at=now - timedelta(hours=16),
        ),
        # 3: Lucas (3ro, Historia A - Media)
        Submission(
            id=3,
            tipo_historia="A",
            student_id=101,
            activity_id=3,
            file_name="cuaderno_lucas_zorro.svg",
            mime_type="image/svg+xml",
            storage_key="seed/historia_a_lucas_3ro.svg",
            transcripcion=(
                "Avia una ves un sorro chiquito en el monte. El sorro encontro una mochila asul "
                "serquita del agua y despues abrio el sierre con la pata. Adentro avia una linterna "
                "y un cuaderno con dibujos. El sorro se puso contento y fue a buscar al dueno."
            ),
            mensaje_estudiante=(
                "¡Me encantó tu zorro curioso, Lucas! Qué buena idea que quiera devolver la mochila "
                "a su dueño. Te invito a mirar con lupa las palabras con 'z' y 'c' como 'zorro' y 'azul'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿De quién imaginás que era el cuaderno con dibujos?",
                    "En vez de repetir 'y después', ¿qué otra palabra podría unir lo que pasó?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Lucas logra sostener una secuencia narrativa completa (inicio-hallazgo-cierre) en 3ro. "
                "Requiere apoyo en confusión s/z/c ('sorro', 'asul', 'serquita', 'sierre') y omisión de 'ñ' ('dueno')."
            ),
            justificacion_pedagogica=(
                "En 3ro de primaria se prioriza sostener la motivación escritora y trabajar una familia "
                "ortográfica a la vez (s/z/c) sin penalizar el entusiasmo creativo."
            ),
            diagnostico_avance="En proceso esperado en coherencia; requiere refuerzo focalizado en ortografía fonográfica.",
            analisis_trazo="Trazo en imprenta mayúscula/minúscula mixta con presión irregular; legible con buen espaciado.",
            coherencia_score=76,
            ortografia_score=64,
            vocabulario_score=74,
            nivel_alerta="Media",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=440,
            tokens_salida=310,
            latencia_ms=980,
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "sorro", "sugerencia": "zorro", "tipo": "ortografía"},
                    {"fragmento": "asul", "sugerencia": "azul", "tipo": "ortografía"},
                    {"fragmento": "dueno", "sugerencia": "dueño", "tipo": "ortografía"},
                ],
                ensure_ascii=False,
            ),
            created_at=now - timedelta(hours=15),
        ),
        # 4: Lucas (3ro, Historia B - ALTA)
        Submission(
            id=4,
            tipo_historia="B",
            student_id=101,
            activity_id=4,
            file_name="lectura_lucas_huerta.wav",
            mime_type="audio/wav",
            storage_key="seed/historia_b_lucas_3ro.wav",
            transcripcion=(
                "En la huerta de nuestra escuela plan... plantamos lechuga tomates y zana... zanahorias. "
                "Todos los martes regamos las plantas con mucho cuidado y ob... observamos como crecen "
                "las hojas verdes. Cuando llegue la pri... primavera prepararemos una gran ensalada."
            ),
            mensaje_estudiante=(
                "¡Muy buen esfuerzo leyendo toda la historia de la huerta, Lucas! Te animaste con palabras "
                "largas y eso vale un montón. Practiquemos juntos en sílabas 'zanahorias', 'observamos' y 'primavera'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Probamos leer 'pri-ma-ve-ra' marcando el ritmo con las palmas?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Alerta prioritaria de fluidez lectora (58 WPM vs meta 75 WPM en 3ro; precisión 81%). "
                "Se observan cortes silábicos recurrentes en sílabas trabadas ('plantamos', 'primavera', "
                "'prepararemos') y omisión de pausas en comas y puntos."
            ),
            justificacion_pedagogica=(
                "Se recomienda intervención presencial breve (10 min) con lectura modelada en eco sobre "
                "grupos consonánticos pl/pr y segmentación visual de signos de puntuación."
            ),
            diagnostico_avance="Rezago moderado en decodificación de sílabas trabadas; requiere apoyo docente focalizado.",
            palabras_por_minuto=58.0,
            precision_lectora_pct=81.0,
            pausas_puntuacion_score=58,
            palabras_trancadas_json=json.dumps(["plantamos", "zanahorias", "observamos", "primavera"], ensure_ascii=False),
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "primavera", "sugerencia": "Practicar sílaba trabada 'pri'", "tipo": "fluidez"},
                    {"fragmento": "observamos", "sugerencia": "Dividir: ob-ser-va-mos", "tipo": "fluidez"},
                ],
                ensure_ascii=False,
            ),
            nivel_alerta="Alta",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=530,
            tokens_salida=340,
            latencia_ms=1190,
            created_at=now - timedelta(hours=14),
        ),
        # 5: Valentina (4to, Historia A - Media)
        Submission(
            id=5,
            tipo_historia="A",
            student_id=102,
            activity_id=5,
            file_name="cuaderno_valentina_tren.svg",
            mime_type="image/svg+xml",
            storage_key="seed/historia_a_valentina_4to.svg",
            transcripcion=(
                "Si pudiera viajar en el tren del tiempo iria al ano 1830. Caminaria por la plaza de "
                "Montevideo y saludaria a los ninos de esa epoca. Les contaria que ahora usamos "
                "tablets escolares para estudiar y que tambien tenemos libros digitales. Al volver guardaria "
                "una carta antigua en mi bolsillo."
            ),
            mensaje_estudiante=(
                "¡Qué hermoso viaje imaginaste, Valentina! Contarles sobre las tablets escolares y los libros "
                "digitales es una idea súper original. Revisá las palabras que llevan 'ñ' y tilde en los "
                "verbos condicionales como 'iría' y 'caminaría'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Qué te responderían los niños de 1830 al ver una tablet o laptop escolar?",
                    "¿Qué mensaje escribirías en esa carta antigua que guardaste en tu bolsillo?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Excelente uso del condicional simple y adecuación histórica para 4to grado. "
                "Se sugiere reforzar la tildación sistemática de hiatos en terminación '-ía' y la letra 'ñ'."
            ),
            justificacion_pedagogica=(
                "El patrón de error es sistemático (hiato -ía sin tilde), lo cual permite una intervención "
                "pedagógica de alto impacto con una única regla clara."
            ),
            diagnostico_avance="Buen desarrollo de coherencia y vocabulario; consolidar regla ortográfica de hiatos.",
            analisis_trazo="Escritura ordenada y muy clara; márgenes respetados y tamaño uniforme.",
            coherencia_score=84,
            ortografia_score=72,
            vocabulario_score=82,
            nivel_alerta="Media",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=460,
            tokens_salida=305,
            latencia_ms=1020,
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "iria", "sugerencia": "iría", "tipo": "acentuación"},
                    {"fragmento": "ano / ninos", "sugerencia": "año / niños", "tipo": "ortografía"},
                    {"fragmento": "epoca / tambien", "sugerencia": "época / también", "tipo": "acentuación"},
                ],
                ensure_ascii=False,
            ),
            created_at=now - timedelta(hours=12),
        ),
        # 6: Valentina (4to, Historia B - ALTA)
        Submission(
            id=6,
            tipo_historia="B",
            student_id=102,
            activity_id=6,
            file_name="lectura_valentina_tamboril.wav",
            mime_type="audio/wav",
            storage_key="seed/historia_b_valentina_4to.wav",
            transcripcion=(
                "Cada domingo por la tarde el sonido del candombe recorre las calles del barrio las lonjas "
                "se templan al calor del fuego mientras los vecinos salen a la vereda con el mate los niños "
                "prac... practican el ritmo con entu... entusiasmo y aprenden que la música une a toda la comunidad."
            ),
            mensaje_estudiante=(
                "¡Qué lindo ritmo le pusiste al candombe, Valentina! Leíste todo el texto con mucha "
                "seguridad. Probá hacer una pausa breve en cada punto para respirar y practicar la palabra 'entusiasmo'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "Si hacés una pausa cortita después de 'barrio' y de 'mate', ¿cómo cambia la música de tu lectura?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Lectura corrida sin pausas en punto y seguido (puntuación 54/100, 74 WPM vs meta 90 WPM en 4to). "
                "Vacilaciones en 'practican' y 'entusiasmo'. Se activa alerta prioritaria para trabajar prosodia."
            ),
            justificacion_pedagogica=(
                "Aunque decodifica la mayoría del léxico, la omisión de pausas sintácticas compromete la "
                "comprensión lectora; se recomienda marcar visualmente los puntos antes de releer."
            ),
            diagnostico_avance="Requiere fortalecimiento de pausas prosódicas y automatización de palabras polisilábicas.",
            palabras_por_minuto=74.0,
            precision_lectora_pct=86.0,
            pausas_puntuacion_score=54,
            palabras_trancadas_json=json.dumps(["practican", "entusiasmo"], ensure_ascii=False),
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "barrio las lonjas", "sugerencia": "Respetar pausa de punto y seguido", "tipo": "puntuación"},
                    {"fragmento": "entusiasmo", "sugerencia": "Practicar en-tu-sias-mo", "tipo": "fluidez"},
                ],
                ensure_ascii=False,
            ),
            nivel_alerta="Alta",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=495,
            tokens_salida=315,
            latencia_ms=1150,
            created_at=now - timedelta(hours=10),
        ),
        # 7: Julieta (5to, Historia A - Baja) — Note: Julieta intentionally has no Story B yet so roster shows pending!
        Submission(
            id=7,
            tipo_historia="A",
            student_id=104,
            activity_id=1,
            file_name="cuaderno_julieta_faro.svg",
            mime_type="image/svg+xml",
            storage_key="seed/historia_a_julieta_5to.svg",
            transcripcion=(
                "Al amanecer, la niebla cubria las dunas del Cabo Polonio. De pronto descubrimos una "
                "brujula de bronce brillando entre las caracolas. Aunque la aguja giraba sin detenerse, "
                "senalaba hacia una pequena cueva detras del faro blanco. Decidimos anotar cada pista "
                "en nuestra libreta de exploradores."
            ),
            mensaje_estudiante=(
                "¡Qué descripciones tan ricas, Julieta! Usaste conectores geniales como 'De pronto' y "
                "'Aunque' que hacen muy entretenido el relato. Solo recordá revisar algunas tildes y la 'ñ' en 'pequeña'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Por qué creés que la aguja de la brújula giraba sin detenerse?",
                    "¿Qué anotación secreta pondrías en la libreta de exploradores al entrar a la cueva?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Producción sobresaliente para 5to grado: variedad léxica ('caracolas', 'bronce', 'niebla') "
                "y uso efectivo de conectores concesivos. Pequeñas omisiones de tilde/ñ."
            ),
            justificacion_pedagogica=(
                "Se potencia el desarrollo creativo proponiendo profundizar el núcleo narrativo sin "
                "sobrecargar con correcciones menores."
            ),
            diagnostico_avance="Desempeño avanzado en producción escrita; apta para desafíos de diálogo y suspenso.",
            analisis_trazo="Caligrafía muy prolija y pareja, excelente presentación en hoja rayada.",
            coherencia_score=93,
            ortografia_score=84,
            vocabulario_score=92,
            nivel_alerta="Baja",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=470,
            tokens_salida=295,
            latencia_ms=990,
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "brujula", "sugerencia": "brújula", "tipo": "acentuación"},
                    {"fragmento": "pequena", "sugerencia": "pequeña", "tipo": "ortografía"},
                ],
                ensure_ascii=False,
            ),
            created_at=now - timedelta(hours=8),
        ),
        # 8: Mateo (6to, Historia A - Baja)
        Submission(
            id=8,
            tipo_historia="A",
            student_id=105,
            activity_id=7,
            file_name="cuaderno_mateo_antartida.svg",
            mime_type="image/svg+xml",
            storage_key="seed/historia_a_mateo_6to.svg",
            transcripcion=(
                "Isla Rey Jorge, 14 de julio. El termometro marca ocho grados bajo cero mientras el "
                "equipo cientifico uruguayo revisa los sensores de hielo marino. Hoy observamos "
                "pinguinos cerca de la bahia y registramos datos climaticos fundamentales para cuidar "
                "nuestro oceano. La cooperacion internacional se vive cada dia."
            ),
            mensaje_estudiante=(
                "¡Parece una crónica de diario real, Mateo! Ubicaste muy bien el lugar, la fecha y "
                "usaste vocabulario científico preciso. Revisá las palabras esdrújulas como 'termómetro' "
                "y la diéresis en 'pingüinos'."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Qué titular llamativo le pondrías a esta crónica en la portada del diario escolar?",
                    "¿Qué pregunta le harías a uno de los científicos de la Base Artigas?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Excelente adecuación al género periodístico en 6to grado, con vocabulario técnico pertinente. "
                "Oportunidad puntual: reforzar acentuación de esdrújulas y uso de diéresis."
            ),
            justificacion_pedagogica=(
                "Se estimula la revisión metacognitiva del formato crónica invitando a crear titular y "
                "entrevista breve sin sustituir la redacción del estudiante."
            ),
            diagnostico_avance="Nivel destacado en 6to grado en estructura textual y registro informativo.",
            analisis_trazo="Trazo firme, tamaño compacto y excelente legibilidad.",
            coherencia_score=91,
            ortografia_score=82,
            vocabulario_score=90,
            nivel_alerta="Baja",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=490,
            tokens_salida=310,
            latencia_ms=1010,
            errores_detectados_json=json.dumps(
                [
                    {"fragmento": "termometro / cientifico", "sugerencia": "termómetro / científico", "tipo": "acentuación"},
                    {"fragmento": "pinguinos", "sugerencia": "pingüinos", "tipo": "ortografía"},
                ],
                ensure_ascii=False,
            ),
            created_at=now - timedelta(hours=6),
        ),
        # 9: Mateo (6to, Historia B - Baja)
        Submission(
            id=9,
            tipo_historia="B",
            student_id=105,
            activity_id=8,
            file_name="lectura_mateo_robot.wav",
            mime_type="audio/wav",
            storage_key="seed/historia_b_mateo_6to.wav",
            transcripcion=(
                "Un equipo de estudiantes diseñó un pequeño robot acuático capaz de medir la temperatura "
                "y la claridad del agua del río. Antes de probarlo, ajustaron los sensores solares y "
                "registraron cada hipótesis en su bitácora. Su proyecto demostró que la ciencia escolar "
                "puede cuidar los ecosistemas locales."
            ),
            mensaje_estudiante=(
                "¡Impecable lectura, Mateo! Tu entonación y precisión en palabras científicas como "
                "'hipótesis' y 'ecosistemas' fueron geniales. ¡Seguí así!"
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Qué frase del texto te parece más importante destacar si se lo leyeras a toda la escuela?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Fluidez lectora sobresaliente para 6to grado (124 WPM, precisión 98%, pausas 94/100). "
                "Sin alertas pedagógicas."
            ),
            justificacion_pedagogica="Lectura automatizada y expresiva; se invita a profundizar comprensión crítica.",
            diagnostico_avance="Fluidez consolidada por encima de la meta de 6to grado.",
            palabras_por_minuto=124.0,
            precision_lectora_pct=98.0,
            pausas_puntuacion_score=94,
            palabras_trancadas_json=json.dumps([], ensure_ascii=False),
            errores_detectados_json=json.dumps([], ensure_ascii=False),
            nivel_alerta="Baja",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=475,
            tokens_salida=260,
            latencia_ms=940,
            created_at=now - timedelta(hours=5),
        ),
        # 10: Sofía (3ro, Historia B - Media) — Intentionally no Story A yet so roster shows pending!
        Submission(
            id=10,
            tipo_historia="B",
            student_id=106,
            activity_id=4,
            file_name="lectura_sofia_huerta.wav",
            mime_type="audio/wav",
            storage_key="seed/historia_b_sofia_3ro.wav",
            transcripcion=(
                "En la huerta de nuestra escuela plantamos lechuga, tomates y zanahorias. Todos los "
                "martes regamos las plantas con mucho cuidado y observamos cómo crecen las hojas verdes. "
                "Cuando llegue la primavera, prepa... prepararemos una gran ensalada para compartir con las familias."
            ),
            mensaje_estudiante=(
                "¡Qué bonita lectura, Sofía! Respetaste muy bien las comas y los puntos. Solo practicá "
                "despacito la palabra larga 'prepararemos' para decirla de corrido la próxima vez."
            ),
            preguntas_socraticas_json=json.dumps(
                [
                    "¿Cuál de las verduras de la huerta te gustaría dibujar al lado del texto?",
                ],
                ensure_ascii=False,
            ),
            mensaje_docente=(
                "Fluidez lectora cercana a la meta de 3ro (72 WPM vs meta 75 WPM, precisión 91%). "
                "Buen manejo de pausas; leve titubeo en palabra polisilábica 'prepararemos'."
            ),
            justificacion_pedagogica="Progreso sostenido; practicar segmentación silábica lúdica en verbos futuros largos.",
            diagnostico_avance="En consolidación esperada para 3ro grado.",
            palabras_por_minuto=72.0,
            precision_lectora_pct=91.0,
            pausas_puntuacion_score=80,
            palabras_trancadas_json=json.dumps(["prepararemos"], ensure_ascii=False),
            errores_detectados_json=json.dumps(
                [{"fragmento": "prepararemos", "sugerencia": "Dividir: pre-pa-ra-re-mos", "tipo": "fluidez"}],
                ensure_ascii=False,
            ),
            nivel_alerta="Media",
            modo_ia="simulacion_local",
            modelo_utilizado="gemini-4-hydrogen",
            tokens_entrada=460,
            tokens_salida=280,
            latencia_ms=970,
            created_at=now - timedelta(hours=3),
        ),
    ]
    db.add_all(submissions)
    db.flush()

    seed_chats = [
        ChatMessage(
            submission_id=1,
            role="user",
            content="¿Me das una pista para el final de mi cuento en el Cabo Polonio?",
            modelo_utilizado=None,
            tokens_usados=0,
            created_at=now - timedelta(hours=17, minutes=50),
        ),
        ChatMessage(
            submission_id=1,
            role="assistant",
            content=(
                "¡Qué gran pregunta, Santino! Pensá en la nota del mapa: decía 'busca la luz cuando baje la marea'. "
                "¿Qué podría brillar entre las rocas del Cabo Polonio justo cuando cae el sol? "
                "¡Escribí vos esa idea con tus propias palabras!"
            ),
            modelo_utilizado="gemini-3.5-flash-lite",
            tokens_usados=165,
            created_at=now - timedelta(hours=17, minutes=49),
        ),
        ChatMessage(
            submission_id=3,
            role="user",
            content="¿Qué otra palabra puedo usar en vez de 'y después'?",
            modelo_utilizado=None,
            tokens_usados=0,
            created_at=now - timedelta(hours=14, minutes=40),
        ),
        ChatMessage(
            submission_id=3,
            role="assistant",
            content=(
                "¡Excelente idea variar los conectores, Lucas! Podés probar con 'luego', 'entonces' o "
                "'en seguida'. ¿Cuál de esas tres suena mejor cuando el zorro abre el cierre de la mochila?"
            ),
            modelo_utilizado="gemini-3.5-flash-lite",
            tokens_usados=142,
            created_at=now - timedelta(hours=14, minutes=39),
        ),
    ]
    db.add_all(seed_chats)
    db.commit()
