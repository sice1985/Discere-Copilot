import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  HardDrive,
  LogOut,
  ShieldCheck,
  KeyRound,
  SlidersHorizontal,
  UserCircle2,
} from 'lucide-react';

const ROLE_LABELS = {
  estudiante: 'Estudiante',
  docente: 'Docente',
  direccion: 'Dirección Escolar',
  inspeccion: 'Inspección Nacional',
};

function formatModelName(modelId) {
  if (!modelId) return 'Gemini 4 Hydrogen';
  if (modelId === 'gemini-4-hydrogen') return 'Gemini 4 Hydrogen';
  return modelId;
}

export default function Navbar({
  user,
  health,
  demoUsers,
  onQuickSwitchUser,
  onOpenSimulator,
  onLogout,
  onGoHome,
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const lastScrollY = useRef(0);

  const isOnline = health && health.status === 'ready';
  const isLiveAi = health?.ai_mode === 'google_genai_live';
  const storageLabel =
    health?.storage_backend === 'gcs' ? 'GCS V4 Signed (10m)' : 'Local HMAC (10m)';
  const dbLabel = health?.database_backend === 'mysql' ? 'Cloud SQL MySQL 8' : 'SQLite Local';

  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY || 0;
      if (detailsOpen || currentY < 44) {
        setHiddenOnScroll(false);
        lastScrollY.current = currentY;
        return;
      }
      const delta = currentY - lastScrollY.current;
      if (delta > 12) {
        setHiddenOnScroll(true);
        lastScrollY.current = currentY;
      } else if (delta < -10) {
        setHiddenOnScroll(false);
        lastScrollY.current = currentY;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [detailsOpen]);

  const shortName = user?.nombre ? user.nombre.split(' ').slice(0, 2).join(' ') : '';

  return (
    <header
      className={`navbar ${hiddenOnScroll && !detailsOpen ? 'navbar-hidden' : ''}`}
      role="banner"
    >
      <div className="navbar-inner">
        {/* Compact Top Row (1 single horizontal line on mobile & desktop) */}
        <div className="navbar-top-row">
          <button
            type="button"
            className="brand-group"
            onClick={onGoHome}
            aria-label="Ir al inicio de Discere Copiloto Multimodal"
          >
            <div className="brand-logo" aria-hidden="true">
              D<span className="brand-logo-dot" />
            </div>
            <div className="brand-text-wrap">
              <div className="brand-title">
                Discere
                <span className="brand-title-extra"> · Copiloto Multimodal</span>
                <span
                  className={`status-dot inline-dot ${isOnline ? '' : 'offline'}`}
                  title={isOnline ? 'Servicio en línea' : 'Conectando...'}
                  aria-hidden="true"
                />
              </div>
              <div className="brand-subtitle">
                Educación Primaria (3ro a 6to) · Google Cloud Native
              </div>
            </div>
          </button>

          {/* Desktop-only compact AI status badge */}
          <button
            type="button"
            className={`cloud-summary-btn desktop-only ${isLiveAi ? 'live' : ''}`}
            onClick={() => setDetailsOpen((prev) => !prev)}
            title="Ver estado detallado de servicios y controles"
          >
            <Cpu size={13} aria-hidden="true" />
            <span>
              {formatModelName(health?.primary_model)} ·{' '}
              {isOnline ? (isLiveAi ? 'GCP Live' : 'Modo Local') : 'Conectando...'}
            </span>
            <span className="cloud-summary-sep">·</span>
            <span>{dbLabel}</span>
          </button>

          {/* Compact Right Actions */}
          <div className="navbar-compact-actions">
            {user && (
              <button
                type="button"
                className="user-pill compact"
                onClick={() => setDetailsOpen((prev) => !prev)}
                title={`${user.role_nombre || ROLE_LABELS[user.rol] || user.rol} · ${user.centro || 'Discere'} · ${user.email}`}
              >
                {user.rol === 'inspeccion' || user.rol === 'direccion' ? (
                  <ShieldCheck size={15} aria-hidden="true" />
                ) : (
                  <UserCircle2 size={15} aria-hidden="true" />
                )}
                <span className="user-pill-code">
                  {user.codigo_acceso || user.rol}
                </span>
                <span className="user-pill-name-desktop">
                  {shortName}
                  {user.grado ? ` (${user.grado})` : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`btn btn-secondary btn-sm navbar-toggle-btn ${detailsOpen ? 'active' : ''}`}
              onClick={() => setDetailsOpen((prev) => !prev)}
              aria-expanded={detailsOpen}
              aria-label={detailsOpen ? 'Ocultar controles superiores' : 'Mostrar controles y estado'}
              title={detailsOpen ? 'Ocultar panel superior' : 'Cambiar actor, ver estado Cloud o SSO/LTI'}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span className="toggle-label-desktop">Panel</span>
              {detailsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {user && (
              <button
                type="button"
                className="btn btn-ghost btn-sm navbar-logout-btn"
                onClick={() => {
                  setDetailsOpen(false);
                  onLogout();
                }}
                aria-label="Salir y volver al portal de acceso"
                title="Salir"
              >
                <LogOut size={16} aria-hidden="true" />
                <span className="logout-label-desktop">Salir</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Details Drawer (Telemetry + Quick Actor Switcher + SSO/LTI + Permissions) */}
        {detailsOpen && (
          <div className="navbar-drawer" role="region" aria-label="Controles rápidos y telemetría">
            <div className="cloud-status-bar">
              <span
                className={`status-dot ${isOnline ? '' : 'offline'}`}
                aria-hidden="true"
              />
              <span className={`cloud-chip ${isLiveAi ? 'live' : ''}`}>
                <Cpu size={13} aria-hidden="true" />
                {formatModelName(health?.primary_model)} ·{' '}
                {isOnline ? (isLiveAi ? 'GCP Live' : 'Modo Local') : 'Conectando...'}
              </span>
              {isOnline && (
                <>
                  <span className="cloud-chip">
                    <Cloud size={13} aria-hidden="true" />
                    {storageLabel}
                  </span>
                  <span className="cloud-chip">
                    <HardDrive size={13} aria-hidden="true" />
                    {dbLabel}
                  </span>
                  <span className="cloud-chip live">
                    <Activity size={13} aria-hidden="true" />
                    OTel Activo
                  </span>
                </>
              )}
            </div>

            <div className="navbar-drawer-controls">
              {user && (
                <div className="drawer-user-summary">
                  <strong>{user.nombre}</strong> ·{' '}
                  <span>{user.role_nombre || ROLE_LABELS[user.rol] || user.rol}</span>
                  {user.grado ? ` (${user.grado})` : ''} ·{' '}
                  <span className="user-pill-perms">
                    {user.permissions?.length || 0} permisos activos
                  </span>
                </div>
              )}

              <div className="navbar-actions">
                {user && demoUsers && demoUsers.length > 0 && (
                  <>
                    <label className="sr-only" htmlFor="quick-actor-switch">
                      Cambiar actor rápidamente
                    </label>
                    <select
                      id="quick-actor-switch"
                      className="role-switcher-select"
                      value={user.id}
                      onChange={(e) => {
                        const selected = demoUsers.find((u) => String(u.id) === e.target.value);
                        if (selected) {
                          setDetailsOpen(false);
                          onQuickSwitchUser(selected);
                        }
                      }}
                      aria-label="Cambiar de perfil para evaluación"
                    >
                      {demoUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.codigo_acceso ? `[${u.codigo_acceso}] ` : ''}
                          {u.role_nombre || ROLE_LABELS[u.rol] || u.rol}: {u.nombre}
                          {u.grado ? ` (${u.grado})` : ''}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setDetailsOpen(false);
                    onOpenSimulator();
                  }}
                  title="Abrir Simulador SSO Institucional CAS 3.0 y LMS LTI 1.3"
                >
                  <KeyRound size={15} aria-hidden="true" />
                  SSO / LTI 1.3
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
