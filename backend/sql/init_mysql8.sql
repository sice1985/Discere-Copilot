-- ============================================================================
-- Discere · Copiloto Multimodal Educativo - Cloud SQL for MySQL 8.0 (Enterprise)
-- Charset: utf8mb4 / Collation: utf8mb4_unicode_ci (100% MySQL 8.0 compatible)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS discere_copiloto
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE discere_copiloto;

CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(40) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  descripcion VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  descripcion VARCHAR(255) NOT NULL,
  UNIQUE KEY uq_permissions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  codigo_acceso VARCHAR(64) NULL,
  nombre VARCHAR(160) NOT NULL,
  email VARCHAR(190) NOT NULL,
  rol VARCHAR(40) NOT NULL,
  role_id INT NULL,
  grado VARCHAR(16) NULL,
  edad INT NULL,
  centro VARCHAR(190) NOT NULL,
  grupo VARCHAR(40) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_codigo_acceso (codigo_acceso),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_rol (rol),
  KEY idx_users_role_id (role_id),
  KEY idx_users_grado (grado),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo_historia VARCHAR(8) NOT NULL,
  grado VARCHAR(16) NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  consigna TEXT NOT NULL,
  texto_referencia TEXT NULL,
  wpm_esperado_min INT NULL,
  created_by_ai TINYINT(1) NOT NULL DEFAULT 0,
  attachment_name VARCHAR(255) NULL,
  attachment_mime VARCHAR(120) NULL,
  attachment_storage_key VARCHAR(512) NULL,
  created_by_user_id INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activities_historia_grado (tipo_historia, grado),
  KEY idx_activities_created_by (created_by_user_id),
  CONSTRAINT fk_activities_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo_historia VARCHAR(8) NOT NULL,
  student_id INT NOT NULL,
  activity_id INT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  storage_key VARCHAR(512) NOT NULL,
  transcripcion TEXT NOT NULL,
  mensaje_estudiante TEXT NOT NULL,
  preguntas_socraticas_json TEXT NOT NULL,
  mensaje_docente TEXT NOT NULL,
  justificacion_pedagogica TEXT NOT NULL,
  diagnostico_avance TEXT NOT NULL,
  analisis_trazo TEXT NULL,
  coherencia_score INT NULL,
  ortografia_score INT NULL,
  vocabulario_score INT NULL,
  palabras_por_minuto DOUBLE NULL,
  precision_lectora_pct DOUBLE NULL,
  pausas_puntuacion_score INT NULL,
  palabras_trancadas_json TEXT NOT NULL,
  errores_detectados_json TEXT NOT NULL,
  nivel_alerta VARCHAR(16) NOT NULL DEFAULT 'Baja',
  modo_ia VARCHAR(32) NOT NULL DEFAULT 'simulacion_local',
  modelo_utilizado VARCHAR(64) NOT NULL DEFAULT 'gemini-4-hydrogen',
  tokens_entrada INT NOT NULL DEFAULT 0,
  tokens_salida INT NOT NULL DEFAULT 0,
  latencia_ms INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_submissions_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_submissions_activity FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
  KEY idx_submissions_historia (tipo_historia),
  KEY idx_submissions_alerta (nivel_alerta),
  KEY idx_submissions_student (student_id),
  KEY idx_submissions_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  role VARCHAR(16) NOT NULL,
  content TEXT NOT NULL,
  modelo_utilizado VARCHAR(64) NULL,
  tokens_usados INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_submission FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  KEY idx_chat_submission (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Seed RBAC Permissions, Roles & Role-Permissions Matrix
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO permissions (id, code, descripcion) VALUES
  (1, 'submissions:create_own', 'Subir su propia tarea realizada y usar chat socrático'),
  (2, 'activities:create', 'Cargar manualmente tarea a realizar con texto y/o imagen'),
  (3, 'activities:generate_ai', 'Generar tarea a realizar asistida con IA'),
  (4, 'submissions:create_for_student', 'Cargar texto o imagen de tarea realizada en nombre de un alumno'),
  (5, 'submissions:review_group', 'Ver seguimiento del grupo y corregir tareas realizadas'),
  (6, 'analytics:school_view', 'Ver métricas ejecutivas del centro educativo'),
  (7, 'analytics:export_research', 'Exportar dataset científico anonimizado (JSONL/CSV)'),
  (8, 'entities:manage', 'Administrar entidades, códigos de acceso y roles/permisos');

INSERT IGNORE INTO roles (id, slug, nombre, descripcion) VALUES
  (1, 'estudiante', 'Estudiante', 'Alumno de educación primaria con acceso a entrega propia y chat socrático.'),
  (2, 'docente', 'Docente', 'Maestro de aula con creación de actividades, carga en nombre de alumnos y seguimiento.'),
  (3, 'direccion', 'Dirección Escolar', 'Equipo directivo con vista de centro, gestión pedagógica y administración de entidades.'),
  (4, 'inspeccion', 'Inspección Nacional', 'Inspección educativa con analítica macro, exportación científica anonimizada y gestión de entidades.');

INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES
  -- estudiante
  (1, 1),
  -- docente
  (2, 2), (2, 3), (2, 4), (2, 5),
  -- direccion
  (3, 2), (3, 3), (3, 4), (3, 5), (3, 6), (3, 8),
  -- inspeccion
  (4, 3), (4, 5), (4, 6), (4, 7), (4, 8);

-- ----------------------------------------------------------------------------
-- Seed Users (SIS / Sistema de Gestión Académica — Discere Multi-Actor Directory)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO users (id, codigo_acceso, nombre, email, rol, role_id, grado, edad, centro, grupo, activo) VALUES
  (101, 'EST-3A-101', 'Lucas Pérez', 'lucas.perez@estudiante.discere.edu.uy', 'estudiante', 1, '3ro', 8, 'Escuela Nº 12 Artigas - Montevideo', '3ro A', 1),
  (102, 'EST-4B-102', 'Valentina Silva', 'valentina.silva@estudiante.discere.edu.uy', 'estudiante', 1, '4to', 9, 'Escuela Nº 12 Artigas - Montevideo', '4to B', 1),
  (103, 'EST-5A-103', 'Santino Machado', 'santino.machado@estudiante.discere.edu.uy', 'estudiante', 1, '5to', 11, 'Escuela Nº 12 Artigas - Montevideo', '5to A', 1),
  (104, 'EST-5A-104', 'Julieta Rodríguez', 'julieta.rodriguez@estudiante.discere.edu.uy', 'estudiante', 1, '5to', 10, 'Escuela Nº 12 Artigas - Montevideo', '5to A', 1),
  (105, 'EST-6A-105', 'Mateo Fernández', 'mateo.fernandez@estudiante.discere.edu.uy', 'estudiante', 1, '6to', 12, 'Escuela Nº 45 José Pedro Varela - Canelones', '6to A', 1),
  (106, 'EST-3B-106', 'Sofía Cabrera', 'sofia.cabrera@estudiante.discere.edu.uy', 'estudiante', 1, '3ro', 8, 'Escuela Nº 45 José Pedro Varela - Canelones', '3ro B', 1),
  (201, 'DOC-12-201', 'Mtra. Mariana Gómez', 'mariana.gomez@discere.edu.uy', 'docente', 2, '5to', NULL, 'Escuela Nº 12 Artigas - Montevideo', '5to A', 1),
  (301, 'DIR-12-301', 'Dir. Roberto Álvarez', 'roberto.alvarez@direccion.discere.edu.uy', 'direccion', 3, NULL, NULL, 'Escuela Nº 12 Artigas - Montevideo', NULL, 1),
  (401, 'INSP-UY-401', 'Insp. Graciela Techera', 'graciela.techera@inspeccion.discere.edu.uy', 'inspeccion', 4, NULL, NULL, 'Inspección Nacional — Red Discere', NULL, 1);

-- ----------------------------------------------------------------------------
-- Seed Activities (Historia A = Producción Escrita, Historia B = Fluidez Lectora)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO activities (id, tipo_historia, grado, titulo, consigna, texto_referencia, wpm_esperado_min, created_by_ai) VALUES
  (1, 'A', '5to', 'Un misterio en el Cabo Polonio',
   'Escribe en tu cuaderno un cuento corto sobre un descubrimiento inesperado en la playa del Cabo Polonio. Luego saca una foto clara de tu hoja.',
   NULL, NULL, 0),
  (2, 'B', '5to', 'Tarde de cine con amigos',
   'Lee en voz alta el siguiente párrafo respetando las comas y los puntos, sin apurarte.',
   'Ayer fuimos al cine con varios amigos. Fue difícil ponernos de acuerdo al elegir la película, pero al final votamos por una aventura en el espacio. Compramos pop y nos sentamos en la fila del medio. Al salir, caminamos por la rambla comentando nuestras escenas favoritas y riéndonos sin parar.',
   100, 0),
  (3, 'A', '3ro', 'El zorro del monte nativo',
   'Escribe en tu cuaderno una historia corta sobre un zorro curioso que encuentra una mochila olvidada cerca del arroyo.',
   NULL, NULL, 0),
  (4, 'B', '3ro', 'La huerta de la escuela',
   'Lee con voz clara este texto sobre la huerta escolar, haciendo una pequeña pausa en cada punto.',
   'En la huerta de nuestra escuela plantamos lechuga, tomates y zanahorias. Todos los martes regamos las plantas con mucho cuidado y observamos cómo crecen las hojas verdes. Cuando llegue la primavera, prepararemos una gran ensalada para compartir con las familias.',
   75, 0),
  (5, 'A', '4to', 'Viaje en el tren del tiempo',
   'Imagina que subes a un tren que viaja al pasado del Uruguay. Escribe en tu cuaderno qué lugar visitarías y qué les contarías a los niños de esa época.',
   NULL, NULL, 0),
  (6, 'B', '4to', 'El tamboril de la esquina',
   'Lee el párrafo en voz alta cuidando la entonación y los signos de puntuación.',
   'Cada domingo por la tarde, el sonido del candombe recorre las calles del barrio. Las lonjas se templan al calor del fuego mientras los vecinos salen a la vereda con el mate. Los niños practican el ritmo con entusiasmo y aprenden que la música une a toda la comunidad.',
   90, 0),
  (7, 'A', '6to', 'Crónica desde la Antártida Uruguaya',
   'Escribe en tu cuaderno una breve crónica periodística imaginando que acompañas a un equipo científico en la Base Artigas.',
   NULL, NULL, 0),
  (8, 'B', '6to', 'Innovación en el río Uruguay',
   'Lee en voz alta el artículo escolar manteniendo fluidez, precisión y pausas expresivas.',
   'Un equipo de estudiantes diseñó un pequeño robot acuático capaz de medir la temperatura y la claridad del agua del río. Antes de probarlo, ajustaron los sensores solares y registraron cada hipótesis en su bitácora. Su proyecto demostró que la ciencia escolar puede cuidar los ecosistemas locales.',
   115, 0);
