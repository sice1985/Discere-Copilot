import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  Database,
  GraduationCap,
  KeyRound,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';

const ROLE_STYLES = {
  estudiante: {
    badgeClass: 'badge-amber',
    iconBg: '#fff1e6',
    iconColor: '#ea580c',
    btnClass: 'btn-warm',
    Icon: BookOpen,
    label: 'Estudiante',
  },
  docente: {
    badgeClass: 'badge-green',
    iconBg: '#e6f5f0',
    iconColor: '#007a5e',
    btnClass: 'btn-primary',
    Icon: GraduationCap,
    label: 'Docente',
  },
  direccion: {
    badgeClass: 'badge-blue',
    iconBg: '#eff6ff',
    iconColor: '#1d4ed8',
    btnClass: 'btn-accent',
    Icon: Building2,
    label: 'Dirección Escolar',
  },
  inspeccion: {
    badgeClass: 'badge-purple',
    iconBg: '#f3e8ff',
    iconColor: '#6d28d9',
    btnClass: 'btn-secondary',
    Icon: BarChart3,
    label: 'Inspección Nacional',
  },
};

function getRoleMeta(user) {
  return (
    ROLE_STYLES[user?.rol] || {
      badgeClass: 'badge-neutral',
      iconBg: '#f1f5f9',
      iconColor: '#334155',
      btnClass: 'btn-primary',
      Icon: UserCheck,
      label: user?.role_nombre || user?.rol || 'Rol Personalizado',
    }
  );
}

export default function AccessPortal({
  demoUsers,
  loadingUsers,
  onLoginByCode,
  onLoginUser,
  onOpenSimulator,
  error,
}) {
  const [codigoInput, setCodigoInput] = useState('');
  const [submittingCode, setSubmittingCode] = useState(false);
  const [loggingInId, setLoggingInId] = useState(null);
  const [directoryOpen, setDirectoryOpen] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [loadedCodeHint, setLoadedCodeHint] = useState('');

  const codeInputRef = useRef(null);

  const uniqueRoles = useMemo(() => {
    const map = new Map();
    for (const u of demoUsers) {
      if (!map.has(u.rol)) {
        map.set(u.rol, u.role_nombre || getRoleMeta(u).label);
      }
    }
    return Array.from(map.entries());
  }, [demoUsers]);

  const filteredUsers = useMemo(() => {
    if (roleFilter === 'all') return demoUsers;
    return demoUsers.filter((u) => u.rol === roleFilter);
  }, [demoUsers, roleFilter]);

  const handleCodeSubmit = async (e) => {
    e.preventDefault();
    const clean = codigoInput.trim().toUpperCase();
    if (!clean) return;
    setSubmittingCode(true);
    try {
      await onLoginByCode(clean);
    } finally {
      setSubmittingCode(false);
    }
  };

  const handleLoadCodeIntoInput = (code) => {
    if (!code) return;
    const upper = code.toUpperCase();
    setCodigoInput(upper);
    setLoadedCodeHint(upper);
    codeInputRef.current?.focus();
    codeInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const triggerQuickLogin = async (userObj) => {
    if (!userObj) return;
    setLoggingInId(userObj.id);
    try {
      await onLoginUser(userObj);
    } finally {
      setLoggingInId(null);
    }
  };

  return (
    <div>
      {/* Hero Banner */}
      <section className="portal-hero" aria-labelledby="portal-hero-heading">
        <div>
          <span className="portal-hero-tag">
            <Sparkles size={14} aria-hidden="true" />
            Prototipo Cloud-Native · Discere + Google Cloud (Gemini 4)
          </span>
          <h1 id="portal-hero-heading">
            Discere · Plataforma de Acompañamiento Pedagógico Multimodal
          </h1>
          <p>
            Copiloto multimodal de producción escrita y fluidez lectora para estudiantes de 3ro a 6to de Primaria,
            corrección asistida con Explainable AI para docentes, y gobernanza analítica
            anonimizada (Ley 18.331) para Dirección e Inspección.
          </p>
        </div>

        <div className="portal-sim-box">
          <h3>
            <KeyRound size={18} aria-hidden="true" />
            Simulador Ecosistema Educativo CAS 3.0 / OIDC &amp; LTI 1.3
          </h3>
          <p>
            Prueba el flujo federado real de <strong>SSO Institucional CAS 3.0</strong> y lanzamiento{' '}
            <strong>LMS Institucional (Moodle / Canvas / Classroom / Schoology vía LTI 1.3)</strong>{' '}
            inspeccionando el ticket XML y los claims JWT en vivo.
          </p>
          <button
            type="button"
            className="btn btn-warm"
            style={{ width: '100%' }}
            onClick={onOpenSimulator}
          >
            <KeyRound size={16} aria-hidden="true" />
            Abrir Simulador SSO / OIDC &amp; LTI 1.3
          </button>
        </div>
      </section>

      {error && (
        <div className="alert-banner error" role="alert">
          {error}
        </div>
      )}

      {/* PROTAGONISTA PRINCIPAL: Ingreso por Código de Entidad (Base de Datos) */}
      <section
        className="card code-login-card"
        aria-labelledby="code-login-heading"
        style={{ marginBottom: '24px' }}
      >
        <div className="code-login-header">
          <div className="code-login-icon" aria-hidden="true">
            <LockKeyhole size={28} />
          </div>
          <div>
            <span className="badge badge-green" style={{ marginBottom: '6px' }}>
              <Database size={13} aria-hidden="true" />
              Control de Acceso Basado en Roles (RBAC en Base de Datos)
            </span>
            <h2 id="code-login-heading" style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>
              Ingreso por Código de Entidad (Base de Datos)
            </h2>
            <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: '0.94rem', maxWidth: '780px' }}>
              Cada entidad registrada en la base de datos posee un <strong>código de acceso único</strong>{' '}
              vinculado a un <strong>Rol</strong> que determina dinámicamente sus permisos y módulos
              habilitados sobre la aplicación (Estudiante, Docente, Dirección, Inspección o roles personalizados).
            </p>
          </div>
        </div>

        <form onSubmit={handleCodeSubmit} className="code-input-row">
          <div style={{ flex: '1 1 320px' }}>
            <label htmlFor="entity-access-code" className="sr-only">
              Código de acceso de la entidad
            </label>
            <input
              ref={codeInputRef}
              id="entity-access-code"
              type="text"
              className="form-control code-input-lg"
              value={codigoInput}
              onChange={(e) => {
                setCodigoInput(e.target.value.toUpperCase());
                if (loadedCodeHint) setLoadedCodeHint('');
              }}
              placeholder="Ej: DOC-12-201, EST-5A-103, DIR-12-301, INSP-UY-401"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="code-login-help"
            />
            <div id="code-login-help" style={{ marginTop: '6px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {loadedCodeHint ? (
                <span style={{ color: 'var(--discere-green-dark)', fontWeight: 700 }}>
                  ✓ Código <strong>{loadedCodeHint}</strong> cargado en el campo. Presioná “Ingresar a la Plataforma”.
                </span>
              ) : (
                'Ingresá tu código institucional sin importar mayúsculas/minúsculas o seleccionalo del directorio inferior.'
              )}
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={submittingCode || !codigoInput.trim()}
            style={{ minWidth: '245px', alignSelf: 'flex-start' }}
          >
            {submittingCode ? (
              <>
                <Loader2 size={18} className="spinner" />
                Validando código...
              </>
            ) : (
              <>
                <ArrowRight size={19} />
                Ingresar a la Plataforma
              </>
            )}
          </button>
        </form>
      </section>

      {/* BLOQUE DESPLEGABLE: Directorio Local de Entidades Semilla en BD */}
      <section className="card" style={{ marginBottom: '24px' }} aria-labelledby="seed-directory-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h2 id="seed-directory-heading" style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
              Directorio Local de Entidades Semilla en BD (Pruebas Rápidas)
            </h2>
            <p style={{ margin: '3px 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Consultá los códigos activos en la base de datos y los permisos otorgados por su rol.
              Podés <strong>cargar el código</strong> en el formulario o <strong>entrar en 1 clic</strong>.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {loadingUsers && (
              <span className="badge badge-blue">
                <Loader2 size={14} className="spinner" /> Consultando BD...
              </span>
            )}
            <span className="badge badge-neutral">{demoUsers.length} entidades activas</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDirectoryOpen((prev) => !prev)}
              aria-expanded={directoryOpen}
            >
              {directoryOpen ? (
                <>
                  <ChevronUp size={15} /> Ocultar directorio
                </>
              ) : (
                <>
                  <ChevronDown size={15} /> Ver directorio ({demoUsers.length})
                </>
              )}
            </button>
          </div>
        </div>

        {directoryOpen && (
          <div style={{ marginTop: '18px' }}>
            {/* Role Filter Chips */}
            {uniqueRoles.length > 1 && (
              <div
                style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}
                role="group"
                aria-label="Filtrar entidades por rol"
              >
                <button
                  type="button"
                  className={`student-chip ${roleFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setRoleFilter('all')}
                >
                  Todos ({demoUsers.length})
                </button>
                {uniqueRoles.map(([slug, label]) => (
                  <button
                    key={slug}
                    type="button"
                    className={`student-chip ${roleFilter === slug ? 'active' : ''}`}
                    onClick={() => setRoleFilter(slug)}
                  >
                    {label} ({demoUsers.filter((u) => u.rol === slug).length})
                  </button>
                ))}
              </div>
            )}

            {filteredUsers.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                {loadingUsers
                  ? 'Cargando entidades registradas en la base de datos...'
                  : 'No hay entidades registradas para este filtro.'}
              </div>
            ) : (
              <div className="entity-dir-grid">
                {filteredUsers.map((entity) => {
                  const meta = getRoleMeta(entity);
                  const IconComp = meta.Icon;
                  const perms = Array.isArray(entity.permissions) ? entity.permissions : [];
                  return (
                    <article key={entity.id} className="entity-dir-card">
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            marginBottom: '10px',
                          }}
                        >
                          <span className="code-pill-mono">
                            {entity.codigo_acceso || `ID-${entity.id}`}
                          </span>
                          <span className={`badge ${meta.badgeClass}`}>
                            <IconComp size={13} aria-hidden="true" />
                            {entity.role_nombre || meta.label}
                          </span>
                        </div>

                        <h3 style={{ margin: '0 0 4px', fontSize: '1.02rem', fontWeight: 800 }}>
                          {entity.nombre}
                        </h3>
                        <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          {entity.centro || 'Discere Educación'}
                          {entity.grado ? ` · ${entity.grado}` : ''}
                          {entity.grupo ? ` (${entity.grupo})` : ''}
                        </p>

                        <div style={{ marginBottom: '12px' }}>
                          <div
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              color: 'var(--text-secondary)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.03em',
                              marginBottom: '5px',
                            }}
                          >
                            Permisos activos ({perms.length}):
                          </div>
                          {perms.length > 0 ? (
                            <div className="perm-chips-wrap">
                              {perms.map((p) => (
                                <span key={p} className="perm-chip">
                                  {p}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              Sin permisos asignados
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ flex: '1 1 115px' }}
                          onClick={() => handleLoadCodeIntoInput(entity.codigo_acceso)}
                          disabled={!entity.codigo_acceso}
                        >
                          <CopyCheck size={14} />
                          Cargar código
                        </button>
                        <button
                          type="button"
                          className={`btn ${meta.btnClass} btn-sm`}
                          style={{
                            flex: '1 1 125px',
                            ...(entity.rol === 'inspeccion'
                              ? { borderColor: '#6d28d9', color: '#5b21b6' }
                              : {}),
                          }}
                          disabled={loggingInId !== null || submittingCode}
                          onClick={() => triggerQuickLogin(entity)}
                        >
                          {loggingInId === entity.id ? (
                            <Loader2 size={14} className="spinner" />
                          ) : (
                            <ArrowRight size={14} />
                          )}
                          Entrar en 1 clic
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Highlights Footer */}
      <section className="card" aria-label="Pilares técnicos y pedagógicos">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <ShieldCheck size={20} color="#007a5e" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ fontSize: '0.9rem' }}>Privacidad Ley 18.331</strong>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Evidencias servidas con URLs firmadas temporales (10 min) y exportaciones SHA-256 sin PII.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <Sparkles size={20} color="#ea580c" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ fontSize: '0.9rem' }}>Anti-Descarga Cognitiva</strong>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                El copiloto nunca reescribe la tarea del niño; guía con pistas y diálogo socrático.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <BookOpen size={20} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ fontSize: '0.9rem' }}>Accesibilidad WCAG AA + TTS</strong>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Lectura en voz alta rioplatense y grabador web nativo pensado para niños de 8 a 12 años.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
