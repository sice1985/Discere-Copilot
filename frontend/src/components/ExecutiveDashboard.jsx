import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  PlusCircle,
  Power,
  Save,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, hasPermission } from '../services/api';

const PERM_LABELS = {
  'submissions:create_own': 'Enviar entregas propias (Estudiante)',
  'activities:create': 'Crear tareas manuales (Texto/Imagen)',
  'activities:generate_ai': 'Generar tareas con IA',
  'submissions:create_for_student': 'Cargar tarea realizada por alumno',
  'submissions:review_group': 'Seguimiento de grupo y corrección',
  'analytics:school_view': 'Ver indicadores y analítica',
  'analytics:export_research': 'Exportar datasets anonimizados (JSONL/CSV)',
  'entities:manage': 'Administrar entidades, códigos y roles (BD)',
};

function WpmVsMetaSvgChart({ rows = [] }) {
  if (!rows.length) return <p style={{ color: 'var(--text-muted)' }}>Sin datos por grado.</p>;
  const maxVal = Math.max(140, ...rows.map((r) => Math.max(r.wpm_promedio || 0, r.wpm_meta || 0))) + 10;
  const chartW = 540;
  const chartH = 240;
  const padL = 42;
  const padB = 38;
  const padT = 22;
  const plotH = chartH - padT - padB;
  const groupW = (chartW - padL - 20) / rows.length;

  const yPos = (val) => padT + plotH - (val / maxVal) * plotH;

  return (
    <svg
      viewBox={`0 0 ${chartW} ${chartH}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      role="img"
      aria-label="Gráfico comparativo de WPM promedio frente a meta curricular por grado de 3ro a 6to"
    >
      {/* Horizontal gridlines */}
      {[0, 40, 80, 120].map((tick) => {
        const y = yPos(tick);
        return (
          <g key={tick}>
            <line x1={padL} x2={chartW - 12} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b" fontWeight="600">
              {tick}
            </text>
          </g>
        );
      })}

      {/* Grouped bars per grade */}
      {rows.map((row, idx) => {
        const gx = padL + idx * groupW + groupW * 0.16;
        const barW = Math.min(34, groupW * 0.28);
        const wpm = row.wpm_promedio || 0;
        const meta = row.wpm_meta || 0;
        const hWpm = (wpm / maxVal) * plotH;
        const hMeta = (meta / maxVal) * plotH;
        const onTrack = wpm >= meta * 0.92;

        return (
          <g key={row.grado}>
            {/* Actual WPM */}
            <rect
              x={gx}
              y={yPos(wpm)}
              width={barW}
              height={Math.max(2, hWpm)}
              rx="6"
              fill={onTrack ? '#007a5e' : '#ea580c'}
            />
            <text
              x={gx + barW / 2}
              y={yPos(wpm) - 6}
              textAnchor="middle"
              fontSize="11"
              fontWeight="800"
              fill={onTrack ? '#065f46' : '#9a3412'}
            >
              {Math.round(wpm)}
            </text>

            {/* Target Meta WPM */}
            <rect
              x={gx + barW + 6}
              y={yPos(meta)}
              width={barW}
              height={Math.max(2, hMeta)}
              rx="6"
              fill="#cbd5e1"
            />
            <text
              x={gx + barW + 6 + barW / 2}
              y={yPos(meta) - 6}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#475569"
            >
              {Math.round(meta)}
            </text>

            {/* X Label */}
            <text
              x={gx + barW + 3}
              y={chartH - 14}
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#0f172a"
            >
              {row.grado}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function AlertsDonutSvg({ alertas = { Alta: 0, Media: 0, Baja: 0 } }) {
  const alta = alertas.Alta || 0;
  const media = alertas.Media || 0;
  const baja = alertas.Baja || 0;
  const total = alta + media + baja;

  const r = 64;
  const circumference = 2 * Math.PI * r;
  const segs = [
    { key: 'Alta', val: alta, color: '#dc2626' },
    { key: 'Media', val: media, color: '#f59e0b' },
    { key: 'Baja', val: baja, color: '#10b981' },
  ];

  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: '16px' }}>
      <svg
        width="170"
        height="170"
        viewBox="0 0 170 170"
        role="img"
        aria-label={`Distribución de alertas: Alta ${alta}, Media ${media}, Baja ${baja}`}
      >
        <circle cx="85" cy="85" r={r} fill="none" stroke="#e2e8f0" strokeWidth="22" />
        {total > 0 &&
          segs.map((seg) => {
            const frac = seg.val / total;
            const dash = frac * circumference;
            const dashOffset = -offset;
            offset += dash;
            return (
              <circle
                key={seg.key}
                cx="85"
                cy="85"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="22"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 85 85)"
              />
            );
          })}
        <text x="85" y="81" textAnchor="middle" fontSize="24" fontWeight="800" fill="#0f172a">
          {total}
        </text>
        <text x="85" y="99" textAnchor="middle" fontSize="11" fontWeight="700" fill="#64748b">
          Entregas
        </text>
      </svg>

      <div style={{ display: 'grid', gap: '10px', minWidth: '175px' }}>
        {segs.map((seg) => {
          const pct = total ? Math.round((seg.val / total) * 100) : 0;
          return (
            <div key={seg.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.9rem' }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '4px', background: seg.color }} />
                Alerta {seg.key}
              </span>
              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                {seg.val} ({pct}%)
              </strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ExecutiveDashboard({ user, onRefreshDirectory }) {
  const canViewAnalytics =
    hasPermission(user, 'analytics:school_view') || hasPermission(user, 'analytics:export_research');
  const canExportResearch = hasPermission(user, 'analytics:export_research');
  const canManageEntities = hasPermission(user, 'entities:manage');

  const availableTabs = useMemo(() => {
    const list = [];
    if (canViewAnalytics) {
      list.push({ id: 'analytics', label: 'Indicadores & Analítica', icon: BarChart3 });
    }
    if (canManageEntities) {
      list.push({ id: 'entities', label: 'Entidades, Códigos y Permisos (BD)', icon: Database });
    }
    return list;
  }, [canViewAnalytics, canManageEntities]);

  const [activeTab, setActiveTab] = useState(() => availableTabs[0]?.id || 'analytics');

  // Analytics state
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(canViewAnalytics);
  const [gradoFilter, setGradoFilter] = useState('');
  const [exporting, setExporting] = useState('');
  const [projectedK, setProjectedK] = useState(50);

  // Entities & RBAC state
  const [entities, setEntities] = useState([]);
  const [roles, setRoles] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [codeDrafts, setCodeDrafts] = useState({});
  const [rolePermDrafts, setRolePermDrafts] = useState({});
  const [savingEntityId, setSavingEntityId] = useState(null);
  const [savingRoleId, setSavingRoleId] = useState(null);

  // Create Entity Form state
  const [newEntNombre, setNewEntNombre] = useState('');
  const [newEntEmail, setNewEntEmail] = useState('');
  const [newEntRoleSlug, setNewEntRoleSlug] = useState('docente');
  const [newEntCodigo, setNewEntCodigo] = useState('');
  const [newEntCentro, setNewEntCentro] = useState('Escuela Nº 12 Artigas - Montevideo');
  const [newEntGrado, setNewEntGrado] = useState('');
  const [newEntGrupo, setNewEntGrupo] = useState('');
  const [newEntEdad, setNewEntEdad] = useState('');
  const [creatingEntity, setCreatingEntity] = useState(false);

  // Create Role Form state
  const [newRoleSlug, setNewRoleSlug] = useState('');
  const [newRoleNombre, setNewRoleNombre] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState([]);
  const [creatingRole, setCreatingRole] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isInspeccion = user.rol === 'inspeccion';

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  const loadExecutive = async (grado = gradoFilter) => {
    if (!canViewAnalytics) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getExecutiveAnalytics({ grado: grado || undefined });
      setData(res);
    } catch (err) {
      setError(err.message || 'No pudimos cargar el tablero ejecutivo.');
    } finally {
      setLoading(false);
    }
  };

  const loadAdminDirectory = async () => {
    if (!canManageEntities) return;
    setLoadingAdmin(true);
    setError('');
    try {
      const [entRes, rolesRes] = await Promise.all([api.getEntities(), api.getRoles()]);
      const entList = entRes.entities || [];
      const roleList = rolesRes.roles || [];
      setEntities(entList);
      setRoles(roleList);
      setAvailablePermissions(rolesRes.available_permissions || []);

      const nextCodeDrafts = {};
      for (const e of entList) {
        nextCodeDrafts[e.id] = e.codigo_acceso || '';
      }
      setCodeDrafts(nextCodeDrafts);

      const nextRoleDrafts = {};
      for (const r of roleList) {
        nextRoleDrafts[r.id] = Array.isArray(r.permissions) ? [...r.permissions] : [];
      }
      setRolePermDrafts(nextRoleDrafts);

      if (roleList.length > 0 && !roleList.some((r) => r.slug === newEntRoleSlug)) {
        setNewEntRoleSlug(roleList[0].slug);
      }
    } catch (err) {
      setError(err.message || 'No pudimos cargar el directorio de entidades y roles.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  useEffect(() => {
    if (canViewAnalytics) {
      loadExecutive('');
    }
    if (canManageEntities) {
      loadAdminDirectory();
    }
  }, [canViewAnalytics, canManageEntities]);

  const handleExport = async (format) => {
    setExporting(format);
    setError('');
    try {
      await api.exportResearchDataset(format);
    } catch (err) {
      setError(err.message || 'No pudimos descargar el archivo.');
    } finally {
      setExporting('');
    }
  };

  // --- Entity CRUD handlers ---
  const handleCreateEntity = async (e) => {
    e.preventDefault();
    if (!newEntNombre.trim() || !newEntEmail.trim() || !newEntCentro.trim()) {
      setError('Completá Nombre, Email y Centro Educativo de la entidad.');
      return;
    }
    setCreatingEntity(true);
    setError('');
    setSuccessMsg('');
    try {
      const payload = {
        codigo_acceso: newEntCodigo.trim() ? newEntCodigo.trim().toUpperCase() : null,
        nombre: newEntNombre.trim(),
        email: newEntEmail.trim(),
        role_slug: newEntRoleSlug,
        grado: newEntGrado || null,
        edad: newEntEdad !== '' ? Number(newEntEdad) : null,
        centro: newEntCentro.trim(),
        grupo: newEntGrupo.trim() || null,
        activo: true,
      };
      const res = await api.createEntity(payload);
      const created = res.entity;
      setSuccessMsg(
        `Entidad "${created?.nombre || payload.nombre}" creada en BD con código ${created?.codigo_acceso || '(autogenerado)'}.`,
      );
      setNewEntNombre('');
      setNewEntEmail('');
      setNewEntCodigo('');
      setNewEntGrado('');
      setNewEntGrupo('');
      setNewEntEdad('');
      await loadAdminDirectory();
      onRefreshDirectory?.();
    } catch (err) {
      setError(err.message || 'No se pudo dar de alta la entidad en BD.');
    } finally {
      setCreatingEntity(false);
    }
  };

  const handleUpdateEntity = async (entityId, patch, feedbackText) => {
    setSavingEntityId(entityId);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.updateEntity(entityId, patch);
      const updated = res.entity;
      if (updated) {
        setEntities((prev) => prev.map((item) => (item.id === entityId ? updated : item)));
        setCodeDrafts((prev) => ({ ...prev, [entityId]: updated.codigo_acceso || '' }));
      } else {
        await loadAdminDirectory();
      }
      setSuccessMsg(feedbackText || 'Entidad actualizada correctamente en BD.');
      onRefreshDirectory?.();
    } catch (err) {
      setError(err.message || 'No se pudo actualizar la entidad.');
    } finally {
      setSavingEntityId(null);
    }
  };

  // --- Role RBAC handlers ---
  const toggleRoleDraftPerm = (roleId, permCode) => {
    setRolePermDrafts((prev) => {
      const current = prev[roleId] || [];
      const exists = current.includes(permCode);
      const next = exists ? current.filter((p) => p !== permCode) : [...current, permCode];
      return { ...prev, [roleId]: next };
    });
  };

  const handleSaveRolePermissions = async (role) => {
    setSavingRoleId(role.id);
    setError('');
    setSuccessMsg('');
    try {
      const perms = rolePermDrafts[role.id] || [];
      await api.updateRolePermissions(role.id, perms);
      setSuccessMsg(`Permisos del rol "${role.nombre}" actualizados en vivo (${perms.length} activos).`);
      const isOwnRole = role.id === user.role_id || role.slug === user.rol;
      const stillCanManage = !isOwnRole || perms.includes('entities:manage');
      if (stillCanManage) {
        await loadAdminDirectory();
      }
      await onRefreshDirectory?.();
    } catch (err) {
      setError(err.message || 'No se pudieron guardar los permisos del rol.');
    } finally {
      setSavingRoleId(null);
    }
  };

  const toggleNewRolePerm = (permCode) => {
    setNewRolePerms((prev) =>
      prev.includes(permCode) ? prev.filter((p) => p !== permCode) : [...prev, permCode],
    );
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    const cleanSlug = newRoleSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_');
    if (cleanSlug.length < 2 || !newRoleNombre.trim()) {
      setError('Ingresá un identificador (slug) y un nombre para el nuevo rol.');
      return;
    }
    setCreatingRole(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.createRole({
        slug: cleanSlug,
        nombre: newRoleNombre.trim(),
        descripcion: newRoleDesc.trim() || `Rol personalizado ${newRoleNombre.trim()}`,
        permissions: newRolePerms,
      });
      setSuccessMsg(
        `Nuevo rol "${res.role?.nombre || newRoleNombre}" (${res.role?.slug || cleanSlug}) creado en BD con ${newRolePerms.length} permiso(s).`,
      );
      setNewRoleSlug('');
      setNewRoleNombre('');
      setNewRoleDesc('');
      setNewRolePerms([]);
      await loadAdminDirectory();
      onRefreshDirectory?.();
    } catch (err) {
      setError(err.message || 'No se pudo crear el nuevo rol.');
    } finally {
      setCreatingRole(false);
    }
  };

  const summary = data?.resumen_global || {};
  const porGrado = data?.por_grado || [];
  const desafios = data?.desafios_frecuentes || [];
  const costPer1k = summary.costo_estimado_usd_1k_entregas ?? 0.85;
  const projectedMonthlyUsd = (projectedK * costPer1k).toFixed(2);

  return (
    <div>
      {/* Header + Anonymized Export CTA */}
      <div
        style={{
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <span className={`badge ${isInspeccion ? 'badge-purple' : 'badge-blue'}`} style={{ marginBottom: '6px' }}>
            {isInspeccion
              ? 'Inspección Nacional · Gobernanza, RBAC & Investigación Científica'
              : `${user.role_nombre || 'Dirección Escolar'} · Monitoreo de Centro & Gobernanza`}
          </span>
          <h1 style={{ margin: 0, fontSize: '1.68rem', fontWeight: 800 }}>
            Tablero de Gobernanza Pedagógica y Entidades Discere
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {user.nombre} ({user.codigo_acceso || user.email}) · {user.centro || 'Discere Educación'} — Datos agregados sin PII (Ley 18.331)
          </p>
        </div>

        {activeTab === 'analytics' && canViewAnalytics && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="form-control"
              style={{ width: '155px' }}
              value={gradoFilter}
              onChange={(e) => {
                setGradoFilter(e.target.value);
                loadExecutive(e.target.value);
              }}
              aria-label="Filtrar indicadores por grado"
            >
              <option value="">Todos (3ro a 6to)</option>
              <option value="3ro">3ro Primaria</option>
              <option value="4to">4to Primaria</option>
              <option value="5to">5to Primaria</option>
              <option value="6to">6to Primaria</option>
            </select>

            {canExportResearch ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={exporting !== ''}
                  onClick={() => handleExport('jsonl')}
                >
                  {exporting === 'jsonl' ? <Loader2 size={16} className="spinner" /> : <Download size={16} />}
                  Descargar Dataset Anonimizado (JSONL - BigQuery)
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={exporting !== ''}
                  onClick={() => handleExport('csv')}
                >
                  {exporting === 'csv' ? <Loader2 size={16} className="spinner" /> : <FileSpreadsheet size={16} />}
                  Exportar Indicadores (CSV)
                </button>
              </>
            ) : (
              <span
                className="badge badge-neutral"
                title="Tu rol actual no tiene asignado el permiso analytics:export_research"
                style={{ padding: '7px 12px', fontSize: '0.8rem' }}
              >
                <Lock size={13} aria-hidden="true" />
                Exportación cruda requiere permiso <code>analytics:export_research</code>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tabs Bar */}
      {availableTabs.length > 0 && (
        <div className="tabs-bar" role="tablist">
          {availableTabs.map((tab, idx) => {
            const IconComp = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setActiveTab(tab.id);
                }}
              >
                <IconComp size={17} />
                {idx + 1}. {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="alert-banner error" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="alert-banner success" role="status">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ====================================================================
          TAB 1: INDICADORES & ANALÍTICA
          ==================================================================== */}
      {activeTab === 'analytics' && canViewAnalytics && (
        <>
          {loading ? (
            <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
              <Loader2 size={34} className="spinner" color="#007a5e" />
              <p style={{ marginTop: '12px', fontWeight: 700 }}>Calculando indicadores agregados...</p>
            </div>
          ) : (
            <>
              {/* Global KPI Strip */}
              <section className="kpi-grid" aria-label="Resumen global de métricas">
                <div className="kpi-card">
                  <span className="kpi-label">
                    Entregas Analizadas <BarChart3 size={16} color="#007a5e" />
                  </span>
                  <span className="kpi-value">{summary.total_entregas ?? 0}</span>
                  <span className="kpi-sub">Evaluaciones multimodales A + B</span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">
                    Estudiantes Activos <Users size={16} color="#1d4ed8" />
                  </span>
                  <span className="kpi-value">{summary.estudiantes_activos ?? 0}</span>
                  <span className="kpi-sub">
                    En {summary.centros_monitoreados ?? 1} centro(s) monitoreado(s)
                  </span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">
                    WPM Promedio Global <TrendingUp size={16} color="#0d9488" />
                  </span>
                  <span className="kpi-value">
                    {summary.wpm_promedio != null ? summary.wpm_promedio.toFixed(1) : '—'}
                  </span>
                  <span className="kpi-sub">Fluidez lectora (palabras/min)</span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">
                    Coherencia Promedio <Building2 size={16} color="#6d28d9" />
                  </span>
                  <span className="kpi-value">
                    {summary.coherencia_promedio != null ? `${summary.coherencia_promedio.toFixed(1)}%` : '—'}
                  </span>
                  <span className="kpi-sub">Producción escrita (3ro–6to)</span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">
                    Ortografía Promedio <ShieldCheck size={16} color="#d97706" />
                  </span>
                  <span className="kpi-value">
                    {summary.ortografia_promedio != null ? `${summary.ortografia_promedio.toFixed(1)}%` : '—'}
                  </span>
                  <span className="kpi-sub">Convenciones y puntuación</span>
                </div>
              </section>

              {/* Row 1: WPM vs Meta Curricular + Alerts Donut */}
              <div className="charts-grid-2">
                <section className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                    <div>
                      <h2 className="card-title">WPM Promedio vs Meta Curricular por Grado (3ro a 6to)</h2>
                      <p className="card-subtitle" style={{ marginBottom: 0 }}>
                        Comparación directa de fluidez lectora real frente a metas curriculares de referencia.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', fontSize: '0.78rem', fontWeight: 700 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#007a5e' }} />
                        WPM Real
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#cbd5e1' }} />
                        Meta Grado
                      </span>
                    </div>
                  </div>
                  <WpmVsMetaSvgChart rows={porGrado} />
                </section>

                <section className="card">
                  <h2 className="card-title">Distribución de Alertas Pedagógicas</h2>
                  <p className="card-subtitle">
                    Semáforo consolidado para priorización de apoyo territorial y maestros comunitarios.
                  </p>
                  <div style={{ marginTop: '18px' }}>
                    <AlertsDonutSvg alertas={summary.alertas} />
                  </div>
                </section>
              </div>

              {/* Row 2: Coherencia & Ortografía por Grado + Ranking de Desafíos */}
              <div className="charts-grid-equal">
                <section className="card">
                  <h2 className="card-title">Coherencia y Ortografía por Grado</h2>
                  <p className="card-subtitle">
                    Evolución comparada de producción escrita (escala 0 a 100) entre 3ro y 6to año.
                  </p>
                  <div style={{ display: 'grid', gap: '16px', marginTop: '14px' }}>
                    {porGrado.map((row) => (
                      <div key={row.grado}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 800, marginBottom: '6px' }}>
                          <span>
                            {row.grado} Primaria ({row.entregas} entregas)
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            Coherencia {Math.round(row.coherencia_promedio || 0)}% · Ortografía {Math.round(row.ortografia_promedio || 0)}%
                          </span>
                        </div>
                        <div style={{ display: 'grid', gap: '5px' }}>
                          <div className="metric-bar-track">
                            <div
                              className="metric-bar-fill"
                              style={{ width: `${Math.min(100, row.coherencia_promedio || 0)}%`, background: '#007a5e' }}
                            />
                          </div>
                          <div className="metric-bar-track">
                            <div
                              className="metric-bar-fill"
                              style={{ width: `${Math.min(100, row.ortografia_promedio || 0)}%`, background: '#3b82f6' }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '16px', marginTop: '14px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#007a5e' }} /> Coherencia
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#3b82f6' }} /> Ortografía
                    </span>
                  </div>
                </section>

                <section className="card">
                  <h2 className="card-title">Ranking de Desafíos Frecuentes Detectados</h2>
                  <p className="card-subtitle">
                    Patrones recurrentes en la cohorte para diseñar formación docente focalizada.
                  </p>
                  <div style={{ display: 'grid', gap: '14px', marginTop: '14px' }}>
                    {desafios.map((item, idx) => (
                      <div key={idx}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', fontWeight: 700, marginBottom: '5px' }}>
                          <span>
                            #{idx + 1} · {item.categoria}
                          </span>
                          <span style={{ color: '#c2410c', fontWeight: 800 }}>
                            {item.frecuencia_pct}%
                          </span>
                        </div>
                        <div className="metric-bar-track">
                          <div
                            className="metric-bar-fill"
                            style={{
                              width: `${Math.min(100, item.frecuencia_pct || 0)}%`,
                              background: idx === 0 ? '#dc2626' : idx === 1 ? '#ea580c' : '#f59e0b',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Row 3: FinOps & Google Cloud AI Governance Panel */}
              <section className="finops-card" aria-label="Panel FinOps de Gobernanza IA en Google Cloud">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '18px' }}>
                  <div>
                    <h2 className="card-title">
                      <Cloud size={22} color="#34d399" />
                      Panel FinOps de Gobernanza IA — Google Cloud Platform
                    </h2>
                    <p className="card-subtitle" style={{ marginBottom: 0 }}>
                      Control presupuestario en vivo sobre Gemini 4 Hydrogen, Cloud Run y exportación ELT anonimizada hacia BigQuery.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="badge badge-green">Ley 18.331 · Sin PII</span>
                    <span className="badge badge-blue">BigQuery + Cloud DLP Ready</span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', alignItems: 'center' }}>
                  <div style={{ background: 'rgba(255,255,255,0.07)', padding: '16px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)' }}>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Cpu size={14} color="#34d399" /> TOKENS CONSUMIDOS (TOTAL)
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {(summary.tokens_totales ?? 0).toLocaleString('es-UY')}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>Trazabilidad por entrega en OpenTelemetry</div>
                  </div>

                  <div style={{ background: 'rgba(255,255,255,0.07)', padding: '16px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)' }}>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Database size={14} color="#60a5fa" /> COSTO PROYECTADO / 1.000 ENTREGAS
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: '#34d399', fontVariantNumeric: 'tabular-nums' }}>
                      USD ${Number(costPer1k).toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>Gemini 4 Hydrogen + Cloud Run scale-to-zero</div>
                  </div>

                  <div style={{ background: 'rgba(255,255,255,0.07)', padding: '16px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)' }}>
                    <label htmlFor="finops-scale-slider" style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700, display: 'block' }}>
                      SIMULADOR ESCALA NACIONAL: {projectedK}.000 entregas/mes
                    </label>
                    <input
                      id="finops-scale-slider"
                      type="range"
                      min={10}
                      max={250}
                      step={10}
                      value={projectedK}
                      onChange={(e) => setProjectedK(Number(e.target.value))}
                      style={{ width: '100%', margin: '10px 0 6px', accentColor: '#34d399' }}
                    />
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fbbf24' }}>
                      ≈ USD ${projectedMonthlyUsd} / mes
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* ====================================================================
          TAB 2: ENTIDADES, CÓDIGOS Y PERMISOS (BD)
          ==================================================================== */}
      {activeTab === 'entities' && canManageEntities && (
        <div style={{ display: 'grid', gap: '24px' }}>
          {loadingAdmin && entities.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '50px' }}>
              <Loader2 size={32} className="spinner" color="#007a5e" />
              <p style={{ marginTop: '10px', fontWeight: 700 }}>Cargando entidades y matriz de roles desde BD...</p>
            </div>
          ) : (
            <>
              {/* SECCIÓN A: DIRECTORIO DE ENTIDADES EN BD */}
              <section className="card" aria-labelledby="entities-admin-heading">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                  <div>
                    <h2 id="entities-admin-heading" className="card-title">
                      <Users size={20} color="#007a5e" />
                      Sección A — Directorio de Entidades y Códigos de Acceso (BD)
                    </h2>
                    <p className="card-subtitle" style={{ marginBottom: 0 }}>
                      Creá nuevas entidades con código único, reasigná roles inline o activá/desactivá el acceso en vivo sobre la base de datos.
                    </p>
                  </div>
                  <span className="badge badge-blue">{entities.length} entidades en BD</span>
                </div>

                {/* Form: Dar de Alta Entidad */}
                <form
                  onSubmit={handleCreateEntity}
                  style={{
                    background: '#f8fafc',
                    border: '1.5px solid var(--border-color)',
                    borderRadius: '14px',
                    padding: '18px',
                    marginBottom: '20px',
                  }}
                >
                  <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <UserPlus size={18} color="#007a5e" />
                    Dar de Alta Nueva Entidad en BD
                  </h3>

                  <div className="form-grid" style={{ marginBottom: '12px' }}>
                    <div className="form-field">
                      <label htmlFor="ent-nombre">Nombre completo *</label>
                      <input
                        id="ent-nombre"
                        type="text"
                        className="form-control"
                        required
                        value={newEntNombre}
                        onChange={(e) => setNewEntNombre(e.target.value)}
                        placeholder="Ej: Mtro. Lucas Pereyra"
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-email">Email institucional *</label>
                      <input
                        id="ent-email"
                        type="email"
                        className="form-control"
                        required
                        value={newEntEmail}
                        onChange={(e) => setNewEntEmail(e.target.value)}
                        placeholder="lucas.pereyra@discere.edu.uy"
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-role">Rol en BD *</label>
                      <select
                        id="ent-role"
                        className="form-control"
                        value={newEntRoleSlug}
                        onChange={(e) => setNewEntRoleSlug(e.target.value)}
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.slug}>
                            {r.nombre} ({r.slug})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-codigo">Código de acceso (opcional)</label>
                      <input
                        id="ent-codigo"
                        type="text"
                        className="form-control"
                        style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}
                        value={newEntCodigo}
                        onChange={(e) => setNewEntCodigo(e.target.value.toUpperCase())}
                        placeholder="Ej: DOC-12-205 (vacío = auto)"
                      />
                    </div>
                  </div>

                  <div className="form-grid" style={{ marginBottom: '14px' }}>
                    <div className="form-field">
                      <label htmlFor="ent-centro">Centro Educativo *</label>
                      <input
                        id="ent-centro"
                        type="text"
                        className="form-control"
                        required
                        value={newEntCentro}
                        onChange={(e) => setNewEntCentro(e.target.value)}
                        placeholder="Escuela Nº 12 Artigas - Montevideo"
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-grado">Grado (opcional)</label>
                      <select
                        id="ent-grado"
                        className="form-control"
                        value={newEntGrado}
                        onChange={(e) => setNewEntGrado(e.target.value)}
                      >
                        <option value="">Sin grado específico</option>
                        <option value="3ro">3ro</option>
                        <option value="4to">4to</option>
                        <option value="5to">5to</option>
                        <option value="6to">6to</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-grupo">Grupo (opcional)</label>
                      <input
                        id="ent-grupo"
                        type="text"
                        className="form-control"
                        value={newEntGrupo}
                        onChange={(e) => setNewEntGrupo(e.target.value)}
                        placeholder="Ej: 5to A"
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="ent-edad">Edad (opcional)</label>
                      <input
                        id="ent-edad"
                        type="number"
                        min={5}
                        max={99}
                        className="form-control"
                        value={newEntEdad}
                        onChange={(e) => setNewEntEdad(e.target.value)}
                        placeholder="Ej: 10"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn-primary" disabled={creatingEntity}>
                      {creatingEntity ? (
                        <>
                          <Loader2 size={16} className="spinner" /> Guardando entidad...
                        </>
                      ) : (
                        <>
                          <UserPlus size={16} /> Crear Entidad en BD
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Entities Table */}
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Código de Acceso</th>
                        <th>Nombre y Email</th>
                        <th>Centro / Grado</th>
                        <th>Rol Asignado (Inline)</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entities.map((ent) => {
                        const draftCode = codeDrafts[ent.id] ?? ent.codigo_acceso ?? '';
                        const codeChanged =
                          draftCode.trim().toUpperCase() !== (ent.codigo_acceso || '').toUpperCase();
                        const isBusy = savingEntityId === ent.id;

                        return (
                          <tr key={ent.id} style={{ opacity: ent.activo ? 1 : 0.62 }}>
                            <td style={{ minWidth: '215px' }}>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <input
                                  type="text"
                                  className="form-control"
                                  style={{
                                    padding: '6px 9px',
                                    fontFamily: 'var(--font-mono)',
                                    fontWeight: 700,
                                    fontSize: '0.84rem',
                                    textTransform: 'uppercase',
                                    width: '148px',
                                  }}
                                  value={draftCode}
                                  onChange={(e) =>
                                    setCodeDrafts((prev) => ({
                                      ...prev,
                                      [ent.id]: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  aria-label={`Código de acceso de ${ent.nombre}`}
                                />
                                {codeChanged && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={isBusy || !draftCode.trim()}
                                    onClick={() =>
                                      handleUpdateEntity(
                                        ent.id,
                                        { codigo_acceso: draftCode.trim().toUpperCase() },
                                        `Código de ${ent.nombre} actualizado a ${draftCode.trim().toUpperCase()}.`,
                                      )
                                    }
                                    title="Guardar nuevo código"
                                  >
                                    <Save size={13} />
                                  </button>
                                )}
                              </div>
                            </td>

                            <td>
                              <strong>{ent.nombre}</strong>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {ent.email}
                              </div>
                            </td>

                            <td style={{ fontSize: '0.84rem' }}>
                              <div>{ent.centro || '—'}</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {ent.grado ? `${ent.grado}` : 'Sin grado'}
                                {ent.grupo ? ` · ${ent.grupo}` : ''}
                              </div>
                            </td>

                            <td style={{ minWidth: '180px' }}>
                              <select
                                className="form-control"
                                style={{ padding: '6px 9px', fontSize: '0.84rem', fontWeight: 700 }}
                                value={ent.rol}
                                disabled={isBusy}
                                onChange={(e) =>
                                  handleUpdateEntity(
                                    ent.id,
                                    { role_slug: e.target.value },
                                    `Rol de ${ent.nombre} actualizado a "${e.target.value}".`,
                                  )
                                }
                                aria-label={`Rol asignado para ${ent.nombre}`}
                              >
                                {roles.map((r) => (
                                  <option key={r.id} value={r.slug}>
                                    {r.nombre} ({r.slug})
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td>
                              {ent.activo ? (
                                <span className="badge badge-green">Activo</span>
                              ) : (
                                <span className="badge badge-red">Inactivo</span>
                              )}
                            </td>

                            <td>
                              <button
                                type="button"
                                className={`btn btn-sm ${ent.activo ? 'btn-secondary' : 'btn-primary'}`}
                                disabled={isBusy}
                                onClick={() =>
                                  handleUpdateEntity(
                                    ent.id,
                                    { activo: !ent.activo },
                                    `${ent.nombre} fue ${!ent.activo ? 'activado/a' : 'desactivado/a'} en BD.`,
                                  )
                                }
                              >
                                {isBusy ? (
                                  <Loader2 size={13} className="spinner" />
                                ) : (
                                  <Power size={13} />
                                )}
                                {ent.activo ? 'Desactivar' : 'Activar'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* SECCIÓN B: ROLES Y MATRIZ DE PERMISOS EN BD */}
              <section className="card" aria-labelledby="roles-matrix-heading">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                  <div>
                    <h2 id="roles-matrix-heading" className="card-title">
                      <KeyRound size={20} color="#6d28d9" />
                      Sección B — Roles y Matriz de Permisos en BD
                    </h2>
                    <p className="card-subtitle" style={{ marginBottom: 0 }}>
                      Activá o desactivá cualquiera de los {availablePermissions.length} permisos del sistema por rol, o creá nuevos roles personalizados (ej. <code>adscripto</code>, <code>bibliotecario</code>).
                    </p>
                  </div>
                  <span className="badge badge-purple">{roles.length} roles configurados</span>
                </div>

                {/* Role Cards Matrix */}
                <div className="role-cards-grid" style={{ marginBottom: '24px' }}>
                  {roles.map((role) => {
                    const draftPerms = rolePermDrafts[role.id] || [];
                    const origPerms = role.permissions || [];
                    const isDirty =
                      draftPerms.length !== origPerms.length ||
                      draftPerms.some((p) => !origPerms.includes(p));
                    const isSaving = savingRoleId === role.id;

                    return (
                      <article key={role.id} className="role-perm-card">
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                            <div>
                              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                                {role.nombre}
                              </h3>
                              <span className="code-pill-mono" style={{ fontSize: '0.72rem', marginTop: '4px' }}>
                                {role.slug}
                              </span>
                            </div>
                            <span className={`badge ${isDirty ? 'badge-amber' : 'badge-green'}`}>
                              {isDirty ? 'Sin guardar' : `${draftPerms.length}/${availablePermissions.length} perm.`}
                            </span>
                          </div>
                          {role.descripcion && (
                            <p style={{ margin: '6px 0 12px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                              {role.descripcion}
                            </p>
                          )}

                          <div style={{ display: 'grid', gap: '7px', marginBottom: '14px' }}>
                            {availablePermissions.map((perm) => {
                              const checked = draftPerms.includes(perm.code);
                              return (
                                <label
                                  key={perm.code}
                                  className={`perm-checkbox-row ${checked ? 'checked' : ''}`}
                                  title={perm.descripcion || perm.code}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleRoleDraftPerm(role.id, perm.code)}
                                  />
                                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                      {PERM_LABELS[perm.code] || perm.descripcion || perm.code}
                                    </span>
                                    <code style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                      {perm.code}
                                    </code>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <button
                          type="button"
                          className={`btn btn-sm ${isDirty ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ width: '100%' }}
                          disabled={isSaving}
                          onClick={() => handleSaveRolePermissions(role)}
                        >
                          {isSaving ? (
                            <>
                              <Loader2 size={14} className="spinner" /> Guardando...
                            </>
                          ) : (
                            <>
                              <Save size={14} /> Guardar permisos del rol
                            </>
                          )}
                        </button>
                      </article>
                    );
                  })}
                </div>

                {/* Form: Crear Nuevo Rol Personalizado */}
                <form
                  onSubmit={handleCreateRole}
                  style={{
                    background: '#f5f3ff',
                    border: '1.5px solid #ddd6fe',
                    borderRadius: '14px',
                    padding: '18px',
                  }}
                >
                  <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 800, color: '#4c1d95', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <PlusCircle size={18} color="#6d28d9" />
                    Crear Nuevo Rol Personalizado en BD
                  </h3>
                  <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: '#5b21b6' }}>
                    Definí un nuevo rol (por ejemplo <code>adscripto</code> o <code>bibliotecario</code>) y elegí exactamente qué módulos y permisos tendrá habilitados.
                  </p>

                  <div className="form-grid" style={{ marginBottom: '14px' }}>
                    <div className="form-field">
                      <label htmlFor="new-role-slug">Identificador (slug) *</label>
                      <input
                        id="new-role-slug"
                        type="text"
                        className="form-control"
                        required
                        value={newRoleSlug}
                        onChange={(e) =>
                          setNewRoleSlug(
                            e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
                          )
                        }
                        placeholder="Ej: adscripto, bibliotecario"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="new-role-nombre">Nombre visible *</label>
                      <input
                        id="new-role-nombre"
                        type="text"
                        className="form-control"
                        required
                        value={newRoleNombre}
                        onChange={(e) => setNewRoleNombre(e.target.value)}
                        placeholder="Ej: Adscripto Pedagógico"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="new-role-desc">Descripción</label>
                      <input
                        id="new-role-desc"
                        type="text"
                        className="form-control"
                        value={newRoleDesc}
                        onChange={(e) => setNewRoleDesc(e.target.value)}
                        placeholder="Apoyo en carga de tareas y seguimiento"
                      />
                    </div>
                  </div>

                  <div style={{ marginBottom: '14px' }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#4c1d95', marginBottom: '8px' }}>
                      Permisos iniciales del nuevo rol ({newRolePerms.length} seleccionados):
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '8px' }}>
                      {availablePermissions.map((perm) => {
                        const checked = newRolePerms.includes(perm.code);
                        return (
                          <label
                            key={perm.code}
                            className={`perm-checkbox-row ${checked ? 'checked' : ''}`}
                            style={{ background: '#ffffff' }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleNewRolePerm(perm.code)}
                            />
                            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                                {PERM_LABELS[perm.code] || perm.descripcion || perm.code}
                              </span>
                              <code style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {perm.code}
                              </code>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={creatingRole}
                      style={{ background: '#6d28d9' }}
                    >
                      {creatingRole ? (
                        <>
                          <Loader2 size={16} className="spinner" /> Creando rol...
                        </>
                      ) : (
                        <>
                          <PlusCircle size={16} /> Crear Rol Personalizado
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
