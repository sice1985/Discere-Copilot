import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Brain,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Eye,
  FileAudio,
  FileText,
  Filter,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquare,
  PenLine,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Users,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, hasPermission } from '../services/api';

const TOPIC_PRESETS = [
  'Dinosaurios en Tacuarembó',
  'Fútbol infantil en el barrio',
  'Cuidado del mar y ballenas en Rocha',
  'Un viaje espacial desde Montevideo',
];

function AlertBadge({ level }) {
  const normalized = (level || 'Baja').toLowerCase();
  if (normalized === 'alta') {
    return <span className="badge badge-red">🔴 Alta (Prioritaria)</span>;
  }
  if (normalized === 'media') {
    return <span className="badge badge-amber">🟡 Media</span>;
  }
  return <span className="badge badge-green">🟢 Baja</span>;
}

function MetricBar({ label, value, suffix = '/100' }) {
  const num = typeof value === 'number' ? value : 0;
  const color = num >= 80 ? '#059669' : num >= 65 ? '#d97706' : '#dc2626';
  return (
    <div className="metric-bar-row">
      <div className="metric-bar-head">
        <span>{label}</span>
        <span style={{ color }}>
          {value != null ? `${Math.round(num)}${suffix}` : '—'}
        </span>
      </div>
      <div className="metric-bar-track">
        <div
          className="metric-bar-fill"
          style={{ width: `${Math.max(0, Math.min(100, num))}%`, background: color }}
        />
      </div>
    </div>
  );
}

function HighlightedReferenceText({ text, stumbles = [] }) {
  if (!text) return null;
  if (!stumbles || stumbles.length === 0) {
    return <p style={{ margin: 0, lineHeight: 1.7 }}>{text}</p>;
  }
  const cleanStumbles = stumbles
    .map((w) => w.trim())
    .filter(Boolean)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (cleanStumbles.length === 0) {
    return <p style={{ margin: 0, lineHeight: 1.7 }}>{text}</p>;
  }
  const regex = new RegExp(`(${cleanStumbles.join('|')})`, 'gi');
  const parts = text.split(regex);
  return (
    <p style={{ margin: 0, lineHeight: 1.75 }}>
      {parts.map((part, idx) => {
        const isMatch = stumbles.some((s) => s.toLowerCase() === part.toLowerCase());
        return isMatch ? (
          <mark key={idx} className="highlight-stumble">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </p>
  );
}

export default function TeacherPanel({ user, demoUsers = [] }) {
  const canReviewGroup = hasPermission(user, 'submissions:review_group');
  const canCreateActivity = hasPermission(user, 'activities:create');
  const canGenerateAi = hasPermission(user, 'activities:generate_ai');
  const canManageActivities = canCreateActivity || canGenerateAi;
  const canCreateForStudent = hasPermission(user, 'submissions:create_for_student');

  const availableTabs = useMemo(() => {
    const tabs = [];
    if (canReviewGroup) {
      tabs.push({ id: 'roster', label: 'Seguimiento del Grupo', icon: Users });
      tabs.push({ id: 'inbox', label: 'Bandeja de Correcciones (Lado a Lado)', icon: BookOpenCheck });
    }
    if (canManageActivities) {
      tabs.push({ id: 'activities', label: 'Tareas a Realizar (Manual / IA)', icon: ClipboardPlus });
    }
    if (canCreateForStudent) {
      tabs.push({ id: 'upload_done', label: 'Cargar Tarea Realizada (Por Alumno)', icon: UploadCloud });
    }
    return tabs;
  }, [canReviewGroup, canManageActivities, canCreateForStudent]);

  const [activeTab, setActiveTab] = useState(() => availableTabs[0]?.id || 'roster');
  const [rosterData, setRosterData] = useState(null);
  const [loadingRoster, setLoadingRoster] = useState(canReviewGroup);
  const [rosterGrado, setRosterGrado] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');

  // Inbox & Side-by-side correction
  const [submissions, setSubmissions] = useState([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [filterHistoria, setFilterHistoria] = useState('');
  const [filterGrado, setFilterGrado] = useState('');
  const [filterAlerta, setFilterAlerta] = useState('');
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Activities tab (Manual + AI)
  const [activityMode, setActivityMode] = useState(() => (canCreateActivity ? 'manual' : 'ai'));
  const [existingActivities, setExistingActivities] = useState([]);

  // Manual Activity form
  const [manGrado, setManGrado] = useState('5to');
  const [manHistoria, setManHistoria] = useState('A');
  const [manTitulo, setManTitulo] = useState('');
  const [manConsigna, setManConsigna] = useState('');
  const [manTextoRef, setManTextoRef] = useState('');
  const [manWpm, setManWpm] = useState('95');
  const [manFile, setManFile] = useState(null);
  const [manFilePreview, setManFilePreview] = useState('');
  const [creatingManual, setCreatingManual] = useState(false);
  const [createdManualActivity, setCreatedManualActivity] = useState(null);
  const manFileInputRef = useRef(null);

  // AI Generator form
  const [genGrado, setGenGrado] = useState('5to');
  const [genHistoria, setGenHistoria] = useState('A');
  const [genDificultad, setGenDificultad] = useState('intermedia');
  const [genTematica, setGenTematica] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generatedActivity, setGeneratedActivity] = useState(null);

  // Tab 4: Upload Completed Task (Por Alumno)
  const [subStudentId, setSubStudentId] = useState('');
  const [subFilterByGrade, setSubFilterByGrade] = useState(false);
  const [subActivityId, setSubActivityId] = useState('');
  const [subText, setSubText] = useState('');
  const [subFile, setSubFile] = useState(null);
  const [subFilePreview, setSubFilePreview] = useState('');
  const [submittingDone, setSubmittingDone] = useState(false);
  const [doneResult, setDoneResult] = useState(null);
  const doneFileInputRef = useRef(null);

  const [error, setError] = useState('');

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  useEffect(() => {
    if (activityMode === 'manual' && !canCreateActivity && canGenerateAi) {
      setActivityMode('ai');
    } else if (activityMode === 'ai' && !canGenerateAi && canCreateActivity) {
      setActivityMode('manual');
    }
  }, [activityMode, canCreateActivity, canGenerateAi]);

  useEffect(() => {
    return () => {
      if (manFilePreview) URL.revokeObjectURL(manFilePreview);
    };
  }, [manFilePreview]);

  useEffect(() => {
    return () => {
      if (subFilePreview) URL.revokeObjectURL(subFilePreview);
    };
  }, [subFilePreview]);

  const loadRoster = async (grado = rosterGrado) => {
    if (!canReviewGroup) return;
    setLoadingRoster(true);
    setError('');
    try {
      const data = await api.getTeacherRoster({ grado: grado || undefined });
      setRosterData(data);
    } catch (err) {
      setError(err.message || 'No pudimos cargar el seguimiento del grupo.');
    } finally {
      setLoadingRoster(false);
    }
  };

  const openSubmissionDetail = async (submissionId) => {
    if (!submissionId || !canReviewGroup) return;
    setLoadingDetail(true);
    setZoom(1);
    setError('');
    try {
      const detail = await api.getSubmissionDetail(submissionId);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err.message || 'No pudimos cargar el detalle de la entrega.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const loadSubmissions = async (overrides = {}) => {
    if (!canReviewGroup) return;
    setLoadingInbox(true);
    setError('');
    const tipo_historia = overrides.tipo_historia ?? filterHistoria;
    const grado = overrides.grado ?? filterGrado;
    const nivel_alerta = overrides.nivel_alerta ?? filterAlerta;
    try {
      const res = await api.getSubmissions({
        tipo_historia: tipo_historia || undefined,
        grado: grado || undefined,
        nivel_alerta: nivel_alerta || undefined,
      });
      const list = res.submissions || [];
      setSubmissions(list);
      if (list.length > 0 && !selectedDetail) {
        openSubmissionDetail(list[0].id);
      }
    } catch (err) {
      setError(err.message || 'No pudimos cargar la bandeja de correcciones.');
    } finally {
      setLoadingInbox(false);
    }
  };

  const loadActivitiesList = async () => {
    try {
      const res = await api.getActivities({});
      setExistingActivities(res.activities || []);
    } catch {
      // ignore non-critical
    }
  };

  useEffect(() => {
    if (canReviewGroup) {
      loadRoster('');
      loadSubmissions({});
    }
    loadActivitiesList();
  }, [canReviewGroup]);

  // Student options for Tab 4 (from demoUsers or rosterData)
  const studentOptions = useMemo(() => {
    const byId = new Map();
    for (const u of demoUsers || []) {
      if (u.rol === 'estudiante' && u.activo !== false) {
        byId.set(u.id, {
          id: u.id,
          nombre: u.nombre,
          grado: u.grado || '',
          grupo: u.grupo || '',
          codigo_acceso: u.codigo_acceso || '',
        });
      }
    }
    for (const r of rosterData?.roster || []) {
      if (!byId.has(r.student_id)) {
        byId.set(r.student_id, {
          id: r.student_id,
          nombre: r.nombre,
          grado: r.grado || '',
          grupo: r.grupo || '',
          codigo_acceso: r.codigo_acceso || '',
        });
      }
    }
    return Array.from(byId.values());
  }, [demoUsers, rosterData]);

  useEffect(() => {
    if (studentOptions.length > 0 && !subStudentId) {
      setSubStudentId(String(studentOptions[0].id));
    }
  }, [studentOptions, subStudentId]);

  const selectedStudentObj = useMemo(
    () => studentOptions.find((s) => String(s.id) === String(subStudentId)) || null,
    [studentOptions, subStudentId],
  );

  const availableActivitiesForDone = useMemo(() => {
    if (subFilterByGrade && selectedStudentObj?.grado) {
      return existingActivities.filter((a) => a.grado === selectedStudentObj.grado);
    }
    return existingActivities;
  }, [existingActivities, subFilterByGrade, selectedStudentObj]);

  useEffect(() => {
    if (availableActivitiesForDone.length > 0) {
      const stillExists = availableActivitiesForDone.some((a) => String(a.id) === String(subActivityId));
      if (!stillExists) {
        setSubActivityId(String(availableActivitiesForDone[0].id));
      }
    } else {
      setSubActivityId('');
    }
  }, [availableActivitiesForDone, subActivityId]);

  const selectedActivityForDone = useMemo(
    () => availableActivitiesForDone.find((a) => String(a.id) === String(subActivityId)) || null,
    [availableActivitiesForDone, subActivityId],
  );

  const filteredRoster = useMemo(() => {
    const rows = rosterData?.roster || [];
    if (!rosterSearch.trim()) return rows;
    const q = rosterSearch.toLowerCase();
    return rows.filter(
      (r) =>
        r.nombre?.toLowerCase().includes(q) ||
        r.grado?.toLowerCase().includes(q) ||
        r.motivo_alerta?.toLowerCase().includes(q),
    );
  }, [rosterData, rosterSearch]);

  const handleInspectFromRoster = (submissionId) => {
    if (!submissionId || !canReviewGroup) return;
    setActiveTab('inbox');
    openSubmissionDetail(submissionId);
  };

  // Manual Activity File Handlers
  const handleManualFileChange = (file) => {
    if (!file) return;
    setManFile(file);
    const nextUrl = URL.createObjectURL(file);
    setManFilePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  const clearManualFile = () => {
    setManFile(null);
    if (manFilePreview) URL.revokeObjectURL(manFilePreview);
    setManFilePreview('');
    if (manFileInputRef.current) manFileInputRef.current.value = '';
  };

  const handleCreateManualActivity = async (e) => {
    e.preventDefault();
    if (manTitulo.trim().length < 3) {
      setError('Ingresá un título de al menos 3 caracteres para la tarea.');
      return;
    }
    if (manConsigna.trim().length < 5) {
      setError('Ingresá la consigna o instrucciones de la tarea (al menos 5 caracteres).');
      return;
    }
    setCreatingManual(true);
    setError('');
    try {
      const res = await api.createActivity({
        tipo_historia: manHistoria,
        grado: manGrado,
        titulo: manTitulo,
        consigna: manConsigna,
        texto_referencia: manTextoRef,
        wpm_esperado_min: manHistoria === 'B' && manWpm !== '' ? Number(manWpm) : null,
        archivo: manFile,
      });
      setCreatedManualActivity(res.activity);
      setManTitulo('');
      setManConsigna('');
      setManTextoRef('');
      clearManualFile();
      await loadActivitiesList();
    } catch (err) {
      setError(err.message || 'No pudimos guardar la tarea manual.');
    } finally {
      setCreatingManual(false);
    }
  };

  const handleGenerateActivity = async (e) => {
    e.preventDefault();
    if (genTematica.trim().length < 2) {
      setError('Ingresá una temática de al menos 2 caracteres para tu grupo.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const res = await api.generateActivity({
        tipo_historia: genHistoria,
        grado: genGrado,
        tematica: genTematica.trim(),
        dificultad: genDificultad,
      });
      setGeneratedActivity(res.activity);
      await loadActivitiesList();
    } catch (err) {
      setError(err.message || 'No pudimos generar la actividad.');
    } finally {
      setGenerating(false);
    }
  };

  // Tab 4: Done Task File Handlers
  const handleDoneFileChange = (file) => {
    if (!file) return;
    setSubFile(file);
    const nextUrl = URL.createObjectURL(file);
    setSubFilePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setError('');
  };

  const clearDoneFile = () => {
    setSubFile(null);
    if (subFilePreview) URL.revokeObjectURL(subFilePreview);
    setSubFilePreview('');
    if (doneFileInputRef.current) doneFileInputRef.current.value = '';
  };

  const handleSubmitDoneForStudent = async (e) => {
    e.preventDefault();
    if (!selectedStudentObj) {
      setError('Seleccioná un estudiante para registrar la tarea realizada.');
      return;
    }
    if (!selectedActivityForDone) {
      setError('Seleccioná la tarea a realizar correspondiente.');
      return;
    }
    if (!subText.trim() && !subFile) {
      setError('Ingresá el texto de la tarea realizada o subí un archivo (imagen, audio, video o .txt).');
      return;
    }
    setSubmittingDone(true);
    setError('');
    try {
      const detail = await api.createSubmission({
        activity_id: selectedActivityForDone.id,
        tipo_historia: selectedActivityForDone.tipo_historia,
        student_id: selectedStudentObj.id,
        texto_opcional: subText,
        archivo: subFile,
      });
      setDoneResult(detail);
      setSubText('');
      clearDoneFile();
      if (canReviewGroup) {
        loadRoster();
        loadSubmissions({});
      }
    } catch (err) {
      setError(err.message || 'No pudimos guardar y evaluar la tarea realizada.');
    } finally {
      setSubmittingDone(false);
    }
  };

  const totalEst = rosterData?.total_estudiantes ?? 0;
  const pctA = totalEst ? Math.round(((rosterData?.completados_historia_a ?? 0) / totalEst) * 100) : 0;
  const pctB = totalEst ? Math.round(((rosterData?.completados_historia_b ?? 0) / totalEst) * 100) : 0;

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="badge badge-green" style={{ marginBottom: '6px' }}>
            Panel Docente · Optimización del Tiempo Áulico
          </span>
          <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800 }}>
            Gestión Pedagógica del Grupo y Tareas
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {user.nombre} ({user.codigo_acceso || user.email}) · {user.centro || 'Escuela Primaria Discere'}
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner error" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Top KPI Cards (when user has group review permission) */}
      {canReviewGroup && (
        <section className="kpi-grid" aria-label="Indicadores clave del grupo">
          <div className="kpi-card">
            <span className="kpi-label">
              Total Alumnos del Grupo <Users size={16} color="#007a5e" />
            </span>
            <span className="kpi-value">{totalEst}</span>
            <span className="kpi-sub">3ro a 6to Primaria activos</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">
              Producción Escrita (Hist. A) <FileText size={16} color="#ea580c" />
            </span>
            <span className="kpi-value">
              {rosterData?.completados_historia_a ?? 0}/{totalEst}
            </span>
            <span className="kpi-sub">{pctA}% completitud del grupo</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">
              Fluidez Lectora (Hist. B) <FileAudio size={16} color="#0284c7" />
            </span>
            <span className="kpi-value">
              {rosterData?.completados_historia_b ?? 0}/{totalEst}
            </span>
            <span className="kpi-sub">{pctB}% completitud del grupo</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">
              WPM Promedio Grupo <Clock size={16} color="#1d4ed8" />
            </span>
            <span className="kpi-value">
              {rosterData?.wpm_promedio_grupo != null
                ? Math.round(rosterData.wpm_promedio_grupo)
                : '—'}
            </span>
            <span className="kpi-sub">Palabras por minuto estimadas</span>
          </div>

          <div className={`kpi-card ${(rosterData?.alertas_altas ?? 0) > 0 ? 'alert-high' : ''}`}>
            <span className="kpi-label">
              Alertas Prioritarias (Alta) <ShieldAlert size={16} color="#dc2626" />
            </span>
            <span className="kpi-value" style={{ color: (rosterData?.alertas_altas ?? 0) > 0 ? '#dc2626' : '#059669' }}>
              {rosterData?.alertas_altas ?? 0}
            </span>
            <span className="kpi-sub">Focalizar apoyo presencial en aula</span>
          </div>
        </section>
      )}

      {/* Main Teacher Tabs (Filtered by Granular Permissions) */}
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
                setActiveTab(tab.id);
              }}
            >
              <IconComp size={17} />
              {idx + 1}. {tab.label}
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          TAB 1: TEACHER ROSTER
          ==================================================================== */}
      {activeTab === 'roster' && canReviewGroup && (
        <section className="card" aria-label="Tabla de seguimiento del grupo">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div>
              <h2 className="card-title">Estado de Completitud y Semáforo de Alertas</h2>
              <p className="card-subtitle" style={{ marginBottom: 0 }}>
                Identificá en segundos quién completó escritura/lectura, su WPM aproximado y qué estudiantes requieren apoyo prioritario.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="form-control"
                  style={{ paddingLeft: '32px', width: '210px' }}
                  placeholder="Buscar alumno..."
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  aria-label="Buscar estudiante en la lista"
                />
              </div>
              <select
                className="form-control"
                style={{ width: '140px' }}
                value={rosterGrado}
                onChange={(e) => {
                  setRosterGrado(e.target.value);
                  loadRoster(e.target.value);
                }}
                aria-label="Filtrar seguimiento por grado"
              >
                <option value="">Todos los grados</option>
                <option value="3ro">3ro</option>
                <option value="4to">4to</option>
                <option value="5to">5to</option>
                <option value="6to">6to</option>
              </select>
            </div>
          </div>

          {loadingRoster ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>
              <Loader2 size={28} className="spinner" color="#007a5e" />
            </div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Grado</th>
                    <th>Hist. A (Escritura)</th>
                    <th>Hist. B (Lectura)</th>
                    <th>WPM Aprox.</th>
                    <th>Coher. / Ortog.</th>
                    <th>Semáforo Alerta</th>
                    <th>Motivo / Foco Áulico</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoster.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No se encontraron estudiantes para el filtro seleccionado.
                      </td>
                    </tr>
                  ) : (
                    filteredRoster.map((row) => {
                      const doneA = row['completó_a'] ?? row.completo_a;
                      const doneB = row['completó_b'] ?? row.completo_b;
                      return (
                        <tr key={row.student_id}>
                          <td>
                            <strong>{row.nombre}</strong>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {row.grupo || row.grado}
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-neutral">{row.grado}</span>
                          </td>
                          <td>
                            {doneA ? (
                              <span className="badge badge-green">✓ Entregó</span>
                            ) : (
                              <span className="badge badge-neutral">Pendiente</span>
                            )}
                          </td>
                          <td>
                            {doneB ? (
                              <span className="badge badge-green">✓ Entregó</span>
                            ) : (
                              <span className="badge badge-neutral">Pendiente</span>
                            )}
                          </td>
                          <td style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                            {row.ultimo_wpm != null ? `${Math.round(row.ultimo_wpm)} WPM` : '—'}
                          </td>
                          <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                            {row.coherencia_score != null ? `${Math.round(row.coherencia_score)}%` : '—'} /{' '}
                            {row.ortografia_score != null ? `${Math.round(row.ortografia_score)}%` : '—'}
                          </td>
                          <td>
                            <AlertBadge level={row.nivel_alerta_max} />
                          </td>
                          <td style={{ maxWidth: '260px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                            {row.motivo_alerta || 'Avance acorde al grado esperado.'}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={!row.ultima_entrega_id}
                              onClick={() => handleInspectFromRoster(row.ultima_entrega_id)}
                            >
                              <Eye size={14} />
                              Corregir
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
          TAB 2: INBOX & SIDE-BY-SIDE CORRECTION VIEW + EXPLAINABLE AI
          ==================================================================== */}
      {activeTab === 'inbox' && canReviewGroup && (
        <div>
          {/* Filters Bar */}
          <div className="card" style={{ marginBottom: '20px', padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800, fontSize: '0.9rem' }}>
                <Filter size={16} color="#007a5e" /> Filtros:
              </span>
              <select
                className="form-control"
                style={{ width: '190px' }}
                value={filterHistoria}
                onChange={(e) => {
                  setFilterHistoria(e.target.value);
                  loadSubmissions({ tipo_historia: e.target.value });
                }}
                aria-label="Filtrar por historia"
              >
                <option value="">Todas las Historias (A y B)</option>
                <option value="A">Historia A — Escritura</option>
                <option value="B">Historia B — Fluidez Lectora</option>
              </select>

              <select
                className="form-control"
                style={{ width: '145px' }}
                value={filterGrado}
                onChange={(e) => {
                  setFilterGrado(e.target.value);
                  loadSubmissions({ grado: e.target.value });
                }}
                aria-label="Filtrar por grado"
              >
                <option value="">Todos los grados</option>
                <option value="3ro">3ro</option>
                <option value="4to">4to</option>
                <option value="5to">5to</option>
                <option value="6to">6to</option>
              </select>

              <select
                className="form-control"
                style={{ width: '165px' }}
                value={filterAlerta}
                onChange={(e) => {
                  setFilterAlerta(e.target.value);
                  loadSubmissions({ nivel_alerta: e.target.value });
                }}
                aria-label="Filtrar por nivel de alerta"
              >
                <option value="">Todas las alertas</option>
                <option value="Alta">🔴 Alerta Alta</option>
                <option value="Media">🟡 Alerta Media</option>
                <option value="Baja">🟢 Alerta Baja</option>
              </select>

              <span style={{ marginLeft: 'auto', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                {submissions.length} entregas encontradas
              </span>
            </div>

            {/* Horizontal selectable submission strip */}
            {loadingInbox ? (
              <div style={{ padding: '16px', textAlign: 'center' }}>
                <Loader2 size={22} className="spinner" />
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  gap: '10px',
                  overflowX: 'auto',
                  paddingTop: '14px',
                  paddingBottom: '4px',
                }}
                role="listbox"
                aria-label="Lista de entregas para revisar"
              >
                {submissions.map((sub) => {
                  const isActive = selectedDetail?.id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => openSubmissionDetail(sub.id)}
                      style={{
                        flex: '0 0 235px',
                        textAlign: 'left',
                        padding: '12px',
                        borderRadius: '12px',
                        border: isActive ? '2px solid var(--discere-green)' : '1.5px solid var(--border-color)',
                        background: isActive ? '#ecfdf5' : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span className={`badge ${sub.tipo_historia === 'A' ? 'badge-amber' : 'badge-blue'}`}>
                          Hist. {sub.tipo_historia} · {sub.grado}
                        </span>
                        <AlertBadge level={sub.nivel_alerta} />
                      </div>
                      <strong style={{ display: 'block', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                        {sub.student_nombre}
                      </strong>
                      <span
                        style={{
                          display: 'block',
                          fontSize: '0.78rem',
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {sub.activity_titulo}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Side-by-Side Correction View */}
          {loadingDetail ? (
            <div className="card" style={{ textAlign: 'center', padding: '50px' }}>
              <Loader2 size={32} className="spinner" color="#007a5e" />
              <p style={{ marginTop: '10px', fontWeight: 700 }}>Cargando evidencia firmada y análisis Explainable AI...</p>
            </div>
          ) : !selectedDetail ? (
            <div className="card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Seleccioná una entrega arriba para abrir la Vista de Corrección Lado a Lado.
            </div>
          ) : (
            <div className="split-review-grid">
              {/* LEFT: Original Signed Evidence + Reference Text */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                  <div>
                    <h3 className="card-title" style={{ marginBottom: '2px' }}>
                      Evidencia Original ({selectedDetail.student_nombre})
                    </h3>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {selectedDetail.grado} · {selectedDetail.activity_titulo}
                    </span>
                  </div>
                  <span className="badge badge-green">🔒 Signed URL · 10 min</span>
                </div>

                {/* Media Viewer */}
                {selectedDetail.evidence_url && selectedDetail.mime_type?.startsWith('image/') ? (
                  <div>
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.25).toFixed(2))))}
                      >
                        <ZoomIn size={14} /> Acercar
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                      >
                        <ZoomOut size={14} /> Alejar
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setZoom(1)}
                      >
                        <RotateCcw size={14} /> 100%
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setLightboxOpen(true)}
                        style={{ marginLeft: 'auto' }}
                      >
                        <Maximize2 size={14} /> Ampliar
                      </button>
                    </div>
                    <div className="evidence-viewer-frame">
                      <div className="evidence-zoom-stage">
                        <img
                          src={selectedDetail.evidence_url}
                          alt={`Manuscrito de ${selectedDetail.student_nombre}`}
                          style={{
                            maxWidth: zoom === 1 ? '100%' : 'none',
                            width: zoom === 1 ? 'auto' : `${Math.round(zoom * 100)}%`,
                            borderRadius: '6px',
                            transition: 'width 0.15s ease',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : selectedDetail.evidence_url && selectedDetail.mime_type?.startsWith('audio/') ? (
                  <div
                    style={{
                      background: '#f0f9ff',
                      border: '1.5px solid #bae6fd',
                      borderRadius: '14px',
                      padding: '22px',
                      textAlign: 'center',
                    }}
                  >
                    <FileAudio size={38} color="#0284c7" style={{ marginBottom: '8px' }} />
                    <div style={{ fontWeight: 800, marginBottom: '12px' }}>
                      Audio de Lectura · {selectedDetail.file_name}
                    </div>
                    <audio
                      controls
                      src={selectedDetail.evidence_url}
                      style={{ width: '100%' }}
                      aria-label={`Audio de lectura de ${selectedDetail.student_nombre}`}
                    />
                  </div>
                ) : selectedDetail.evidence_url && selectedDetail.mime_type?.startsWith('video/') ? (
                  <div className="evidence-viewer-frame">
                    <video
                      controls
                      src={selectedDetail.evidence_url}
                      style={{ width: '100%', maxHeight: '380px' }}
                    />
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '24px',
                      background: '#f8fafc',
                      borderRadius: '12px',
                      border: '1px dashed var(--border-strong)',
                      color: 'var(--text-muted)',
                      fontSize: '0.9rem',
                    }}
                  >
                    Entrega enviada en formato de texto sin archivo adjunto.
                  </div>
                )}

                {/* Reference Text for Historia B (highlighting stumbles) */}
                {selectedDetail.tipo_historia === 'B' && selectedDetail.texto_referencia && (
                  <div
                    style={{
                      marginTop: '16px',
                      padding: '16px',
                      borderRadius: '12px',
                      background: '#fffdf5',
                      border: '1.5px solid #fde68a',
                    }}
                  >
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#92400e', marginBottom: '6px' }}>
                      TEXTO DE REFERENCIA ASIGNADO (con palabras trancadas resaltadas):
                    </div>
                    <HighlightedReferenceText
                      text={selectedDetail.texto_referencia}
                      stumbles={selectedDetail.metricas?.palabras_trancadas || []}
                    />
                  </div>
                )}

                {/* Student Feedback + Socratic Chat History */}
                <div
                  style={{
                    marginTop: '18px',
                    padding: '16px',
                    borderRadius: '12px',
                    background: '#f8fafc',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <h4 style={{ margin: '0 0 8px', fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MessageSquare size={16} color="#007a5e" />
                    Devolución Recibida por el Estudiante + Chat Socrático
                  </h4>
                  <p style={{ margin: '0 0 10px', fontSize: '0.88rem', background: '#ecfdf5', padding: '10px 12px', borderRadius: '10px' }}>
                    <strong>Copiloto:</strong> {selectedDetail.mensaje_estudiante}
                  </p>
                  {selectedDetail.chat_messages?.length > 0 ? (
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {selectedDetail.chat_messages.map((m, idx) => (
                        <div
                          key={m.id || idx}
                          style={{
                            fontSize: '0.84rem',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: m.role === 'user' ? '#e0f2fe' : '#ffffff',
                            border: '1px solid var(--border-color)',
                          }}
                        >
                          <strong>{m.role === 'user' ? selectedDetail.student_nombre.split(' ')[0] : 'Copiloto'}:</strong>{' '}
                          {m.content}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      El estudiante aún no continuó con el chat socrático en esta entrega.
                    </span>
                  )}
                </div>
              </div>

              {/* RIGHT: Literal AI Transcription + Metrics + Explainable AI */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                  <h3 className="card-title" style={{ margin: 0 }}>
                    Evaluación Multimodal IA
                  </h3>
                  <AlertBadge level={selectedDetail.nivel_alerta} />
                </div>

                {/* Literal Transcription */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '14px',
                    marginBottom: '16px',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    TRANSCRIPCIÓN LITERAL DETECTADA POR LA IA
                  </div>
                  <p style={{ margin: 0, fontSize: '0.94rem', fontStyle: 'italic', color: 'var(--text-primary)' }}>
                    “{selectedDetail.transcripcion}”
                  </p>
                </div>

                {/* Story A vs Story B Metrics */}
                {selectedDetail.tipo_historia === 'A' ? (
                  <div>
                    <MetricBar label="Coherencia Narrativa" value={selectedDetail.metricas?.coherencia_score} />
                    <MetricBar label="Ortografía y Puntuación" value={selectedDetail.metricas?.ortografia_score} />
                    <MetricBar label="Riqueza de Vocabulario" value={selectedDetail.metricas?.vocabulario_score} />

                    {selectedDetail.analisis_trazo && (
                      <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', background: '#fffbeb', border: '1px solid #fde68a', fontSize: '0.87rem' }}>
                        <strong>✍️ Análisis de Caligrafía y Trazo:</strong> {selectedDetail.analisis_trazo}
                      </div>
                    )}

                    {selectedDetail.metricas?.errores_detectados?.length > 0 && (
                      <div style={{ marginTop: '12px' }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: '6px' }}>
                          Hallazgos puntuales detectados:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          {selectedDetail.metricas.errores_detectados.map((errItem, idx) => (
                            <span
                              key={idx}
                              style={{
                                fontSize: '0.8rem',
                                padding: '5px 10px',
                                borderRadius: '8px',
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                color: '#991b1b',
                              }}
                            >
                              “{errItem.fragmento}” → <strong>{errItem.sugerencia}</strong> ({errItem.tipo})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1e40af' }}>VELOCIDAD LECTORA</div>
                        <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#1e3a8a' }}>
                          {selectedDetail.metricas?.palabras_por_minuto ?? '—'} <span style={{ fontSize: '0.9rem' }}>WPM</span>
                        </div>
                      </div>
                      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#065f46' }}>PRECISIÓN LECTORA</div>
                        <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#064e3b' }}>
                          {selectedDetail.metricas?.precision_lectora_pct != null
                            ? `${Math.round(selectedDetail.metricas.precision_lectora_pct)}%`
                            : '—'}
                        </div>
                      </div>
                    </div>

                    <MetricBar
                      label="Pausas y Respeto de Puntuación"
                      value={selectedDetail.metricas?.pausas_puntuacion_score}
                    />

                    <div style={{ marginTop: '12px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: '6px' }}>
                        Palabras con tranca / vacilación:
                      </div>
                      {selectedDetail.metricas?.palabras_trancadas?.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                          {selectedDetail.metricas.palabras_trancadas.map((w) => (
                            <span key={w} className="badge badge-red">
                              {w}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="badge badge-green">Sin trancas significativas</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Explainable AI (Transparencia Pedagógica) */}
                <div className="xai-panel">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <Brain size={20} color="#6d28d9" />
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#4c1d95' }}>
                      Transparencia Pedagógica · Explainable AI (XAI)
                    </h4>
                  </div>

                  <div style={{ display: 'grid', gap: '10px', fontSize: '0.88rem' }}>
                    <div>
                      <strong style={{ color: '#4c1d95' }}>Acción sugerida para el docente:</strong>
                      <p style={{ margin: '2px 0 0' }}>{selectedDetail.mensaje_docente}</p>
                    </div>
                    <div>
                      <strong style={{ color: '#4c1d95' }}>Justificación pedagógica (por qué esta evaluación):</strong>
                      <p style={{ margin: '2px 0 0' }}>{selectedDetail.justificacion_pedagogica}</p>
                    </div>
                    <div>
                      <strong style={{ color: '#4c1d95' }}>Diagnóstico de avance:</strong>
                      <p style={{ margin: '2px 0 0' }}>{selectedDetail.diagnostico_avance}</p>
                    </div>
                  </div>

                  {/* Technical Telemetry */}
                  <div
                    style={{
                      marginTop: '14px',
                      paddingTop: '10px',
                      borderTop: '1px solid #ddd6fe',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#5b21b6',
                    }}
                  >
                    <span className="badge badge-purple">Modelo: {selectedDetail.modelo_utilizado}</span>
                    <span className="badge badge-neutral">Modo: {selectedDetail.modo_ia}</span>
                    <span className="badge badge-neutral">
                      Tokens: {selectedDetail.tokens_entrada ?? 0} in / {selectedDetail.tokens_salida ?? 0} out
                    </span>
                    <span className="badge badge-neutral">
                      Latencia: {selectedDetail.latencia_ms ?? 0} ms
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Fullscreen Lightbox for Image Evidence */}
          {lightboxOpen && selectedDetail?.evidence_url && (
            <div
              className="modal-backdrop"
              onClick={() => setLightboxOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Vista ampliada del cuaderno"
            >
              <div
                style={{ position: 'relative', maxWidth: '94vw', maxHeight: '92vh' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ position: 'absolute', top: '10px', right: '10px', zIndex: 10 }}
                  onClick={() => setLightboxOpen(false)}
                >
                  <X size={16} /> Cerrar
                </button>
                <img
                  src={selectedDetail.evidence_url}
                  alt="Cuaderno ampliado"
                  style={{ maxWidth: '92vw', maxHeight: '90vh', borderRadius: '12px', background: '#ffffff' }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 3: TAREAS A REALIZAR (CARGA MANUAL TEXTO/IMAGEN + GENERADOR IA)
          ==================================================================== */}
      {activeTab === 'activities' && canManageActivities && (
        <div className="split-review-grid">
          <section className="card">
            {/* Mode Switcher */}
            {canCreateActivity && canGenerateAi && (
              <div className="segmented-control" role="tablist" aria-label="Modo de creación de tarea">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activityMode === 'manual'}
                  className={`segmented-btn ${activityMode === 'manual' ? 'active' : ''}`}
                  onClick={() => {
                    setError('');
                    setActivityMode('manual');
                  }}
                >
                  <PenLine size={16} />
                  ✍️ Carga Manual con Texto / Imagen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activityMode === 'ai'}
                  className={`segmented-btn ${activityMode === 'ai' ? 'active' : ''}`}
                  onClick={() => {
                    setError('');
                    setActivityMode('ai');
                  }}
                >
                  <Sparkles size={16} />
                  ✨ Generador con IA
                </button>
              </div>
            )}

            {activityMode === 'manual' && canCreateActivity ? (
              <div>
                <h2 className="card-title">
                  <ClipboardPlus size={20} color="#007a5e" />
                  Cargar Nueva Tarea a Realizar (Texto y/o Imagen)
                </h2>
                <p className="card-subtitle">
                  Creá una consigna propia en texto y adjuntá opcionalmente una lámina o imagen para que tus estudiantes la vean en su espacio.
                </p>

                <form onSubmit={handleCreateManualActivity}>
                  <div className="form-grid" style={{ marginBottom: '14px' }}>
                    <div className="form-field">
                      <label htmlFor="man-grado">Grado Escolar</label>
                      <select
                        id="man-grado"
                        className="form-control"
                        value={manGrado}
                        onChange={(e) => setManGrado(e.target.value)}
                      >
                        <option value="3ro">3ro Primaria (8–9 años)</option>
                        <option value="4to">4to Primaria (9–10 años)</option>
                        <option value="5to">5to Primaria (10–11 años)</option>
                        <option value="6to">6to Primaria (11–12 años)</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="man-historia">Tipo de Tarea</label>
                      <select
                        id="man-historia"
                        className="form-control"
                        value={manHistoria}
                        onChange={(e) => setManHistoria(e.target.value)}
                      >
                        <option value="A">Historia A — Producción Escrita</option>
                        <option value="B">Historia B — Fluidez Lectora</option>
                      </select>
                    </div>

                    {manHistoria === 'B' && (
                      <div className="form-field">
                        <label htmlFor="man-wpm">Meta WPM (palabras/min)</label>
                        <input
                          id="man-wpm"
                          type="number"
                          min={30}
                          max={220}
                          className="form-control"
                          value={manWpm}
                          onChange={(e) => setManWpm(e.target.value)}
                          placeholder="95"
                        />
                      </div>
                    )}
                  </div>

                  <div className="form-field" style={{ marginBottom: '12px' }}>
                    <label htmlFor="man-titulo">Título de la tarea *</label>
                    <input
                      id="man-titulo"
                      type="text"
                      className="form-control"
                      maxLength={180}
                      required
                      value={manTitulo}
                      onChange={(e) => setManTitulo(e.target.value)}
                      placeholder="Ej: Observamos la lámina del río Uruguay y creamos un relato"
                    />
                  </div>

                  <div className="form-field" style={{ marginBottom: '12px' }}>
                    <label htmlFor="man-consigna">Consigna / Instrucciones en texto *</label>
                    <textarea
                      id="man-consigna"
                      className="form-control"
                      rows={3}
                      required
                      value={manConsigna}
                      onChange={(e) => setManConsigna(e.target.value)}
                      placeholder="Describí paso a paso qué debe escribir o leer el estudiante..."
                    />
                  </div>

                  <div className="form-field" style={{ marginBottom: '14px' }}>
                    <label htmlFor="man-texto-ref">
                      Texto de lectura o referencia{' '}
                      <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                        {manHistoria === 'B' ? '(recomendado para Historia B)' : '(opcional en Historia A)'}
                      </span>
                    </label>
                    <textarea
                      id="man-texto-ref"
                      className="form-control"
                      rows={3}
                      value={manTextoRef}
                      onChange={(e) => setManTextoRef(e.target.value)}
                      placeholder={
                        manHistoria === 'B'
                          ? 'Pegá aquí el texto completo que el estudiante deberá leer en voz alta...'
                          : 'Podés agregar un disparador, inicio de historia o banco de palabras...'
                      }
                    />
                  </div>

                  {/* Image attachment */}
                  <div className="form-field" style={{ marginBottom: '18px' }}>
                    <label htmlFor="man-file-input">
                      Adjuntar Imagen de la Tarea (lámina, consigna ilustrada o ficha)
                    </label>
                    <div className="inline-upload-box">
                      <input
                        ref={manFileInputRef}
                        id="man-file-input"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleManualFileChange(e.target.files?.[0])}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                        <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                          <ImageIcon size={18} color="#007a5e" />
                          {manFile ? (
                            <strong>{manFile.name}</strong>
                          ) : (
                            'Opcional: seleccioná una imagen (.png, .jpg, .webp) para acompañar la consigna'
                          )}
                        </span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => manFileInputRef.current?.click()}
                          >
                            <Upload size={14} /> {manFile ? 'Cambiar imagen' : 'Elegir imagen'}
                          </button>
                          {manFile && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={clearManualFile}
                            >
                              <Trash2 size={14} /> Quitar
                            </button>
                          )}
                        </div>
                      </div>

                      {manFilePreview && (
                        <div style={{ marginTop: '12px', textAlign: 'center' }}>
                          <img
                            src={manFilePreview}
                            alt="Vista previa de la imagen de la tarea"
                            style={{
                              maxWidth: '100%',
                              maxHeight: '220px',
                              borderRadius: '10px',
                              border: '1px solid var(--border-color)',
                              objectFit: 'contain',
                              background: '#ffffff',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    disabled={creatingManual}
                    style={{ width: '100%' }}
                  >
                    {creatingManual ? (
                      <>
                        <Loader2 size={18} className="spinner" /> Guardando tarea...
                      </>
                    ) : (
                      <>
                        <ClipboardPlus size={18} /> Publicar Tarea Manual para el Aula
                      </>
                    )}
                  </button>
                </form>

                {createdManualActivity && (
                  <div
                    style={{
                      marginTop: '20px',
                      padding: '18px',
                      borderRadius: '14px',
                      background: '#ecfdf5',
                      border: '2px solid #86efac',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                      <span className="badge badge-green">
                        <CheckCircle2 size={13} /> Tarea publicada y visible para estudiantes
                      </span>
                      <span className="badge badge-blue">
                        Hist. {createdManualActivity.tipo_historia} · {createdManualActivity.grado}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem' }}>{createdManualActivity.titulo}</h3>
                    <p style={{ margin: '0 0 10px', fontSize: '0.92rem' }}>{createdManualActivity.consigna}</p>
                    {createdManualActivity.texto_referencia && (
                      <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '10px', border: '1px solid #a7f3d0', fontSize: '0.88rem', marginBottom: '10px' }}>
                        <strong>Texto de referencia:</strong>
                        <p style={{ margin: '4px 0 0' }}>{createdManualActivity.texto_referencia}</p>
                      </div>
                    )}
                    {createdManualActivity.attachment_url && (
                      <div style={{ marginTop: '10px' }}>
                        <span className="badge badge-green" style={{ marginBottom: '6px' }}>
                          🖼️ Imagen adjunta guardada
                        </span>
                        <img
                          src={createdManualActivity.attachment_url}
                          alt={createdManualActivity.titulo}
                          style={{
                            display: 'block',
                            maxWidth: '100%',
                            maxHeight: '220px',
                            borderRadius: '10px',
                            border: '1px solid #86efac',
                            background: '#ffffff',
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* AI ACTIVITY GENERATOR */
              <div>
                <h2 className="card-title">
                  <Sparkles size={20} color="#007a5e" />
                  Generador Docente de Ejercicios a Medida con IA
                </h2>
                <p className="card-subtitle">
                  Creá en 1 clic actividades de escritura o textos graduados de lectura adaptados a los intereses de tu grupo en Discere.
                </p>

                <form onSubmit={handleGenerateActivity}>
                  <div className="form-grid" style={{ marginBottom: '14px' }}>
                    <div className="form-field">
                      <label htmlFor="gen-grado">Grado Escolar</label>
                      <select
                        id="gen-grado"
                        className="form-control"
                        value={genGrado}
                        onChange={(e) => setGenGrado(e.target.value)}
                      >
                        <option value="3ro">3ro Primaria (8–9 años)</option>
                        <option value="4to">4to Primaria (9–10 años)</option>
                        <option value="5to">5to Primaria (10–11 años)</option>
                        <option value="6to">6to Primaria (11–12 años)</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="gen-historia">Tipo de Actividad</label>
                      <select
                        id="gen-historia"
                        className="form-control"
                        value={genHistoria}
                        onChange={(e) => setGenHistoria(e.target.value)}
                      >
                        <option value="A">Historia A — Producción Escrita</option>
                        <option value="B">Historia B — Fluidez Lectora</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="gen-dificultad">Nivel de Dificultad</label>
                      <select
                        id="gen-dificultad"
                        className="form-control"
                        value={genDificultad}
                        onChange={(e) => setGenDificultad(e.target.value)}
                      >
                        <option value="inicial">Inicial (andamiaje alto)</option>
                        <option value="intermedia">Intermedia (estándar del grado)</option>
                        <option value="avanzada">Avanzada (desafío extendido)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-field" style={{ marginBottom: '12px' }}>
                    <label htmlFor="gen-tematica">Temática de interés del grupo</label>
                    <input
                      id="gen-tematica"
                      type="text"
                      className="form-control"
                      maxLength={200}
                      value={genTematica}
                      onChange={(e) => setGenTematica(e.target.value)}
                      placeholder="Ej: Dinosaurios en Tacuarembó, Fútbol infantil, Cuidado del mar..."
                    />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', marginBottom: '18px' }}>
                    {TOPIC_PRESETS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        className="suggestion-chip"
                        onClick={() => setGenTematica(topic)}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-lg" disabled={generating} style={{ width: '100%' }}>
                    {generating ? (
                      <>
                        <Loader2 size={18} className="spinner" /> Generando con Gemini...
                      </>
                    ) : (
                      <>
                        <Wand2 size={18} /> Generar y Publicar Actividad para el Aula
                      </>
                    )}
                  </button>
                </form>

                {generatedActivity && (
                  <div
                    style={{
                      marginTop: '20px',
                      padding: '18px',
                      borderRadius: '14px',
                      background: '#ecfdf5',
                      border: '2px solid #86efac',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="badge badge-green">
                        <CheckCircle2 size={13} /> Publicada y disponible para estudiantes
                      </span>
                      <span className="badge badge-blue">
                        Hist. {generatedActivity.tipo_historia} · {generatedActivity.grado}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem' }}>{generatedActivity.titulo}</h3>
                    <p style={{ margin: '0 0 10px', fontSize: '0.92rem' }}>{generatedActivity.consigna}</p>
                    {generatedActivity.texto_referencia && (
                      <div style={{ background: '#ffffff', padding: '12px', borderRadius: '10px', border: '1px solid #a7f3d0', fontSize: '0.92rem' }}>
                        <strong>Texto generado para lectura ({generatedActivity.wpm_esperado_min || 95} WPM meta):</strong>
                        <p style={{ margin: '6px 0 0' }}>{generatedActivity.texto_referencia}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Existing Active Activities Catalog */}
          <section className="card">
            <h3 className="card-title">Actividades Activas en el Aula ({existingActivities.length})</h3>
            <p className="card-subtitle">
              Las tareas manuales y generadas por IA aparecen instantáneamente en el Espacio del Estudiante.
            </p>
            <div style={{ display: 'grid', gap: '10px', maxHeight: '620px', overflowY: 'auto' }}>
              {existingActivities.map((act) => (
                <div
                  key={act.id}
                  style={{
                    padding: '13px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    background: '#f8fafc',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '5px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span className={`badge ${act.tipo_historia === 'A' ? 'badge-amber' : 'badge-blue'}`}>
                          Hist. {act.tipo_historia}
                        </span>
                        <span className="badge badge-neutral">{act.grado}</span>
                        {act.created_by_ai && <span className="badge badge-purple">✨ Generada IA</span>}
                        {act.attachment_url && (
                          <span className="badge badge-green">🖼️ Con imagen adjunta</span>
                        )}
                      </div>
                      {act.wpm_esperado_min && (
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                          Meta: {act.wpm_esperado_min} WPM
                        </span>
                      )}
                    </div>
                    <strong style={{ fontSize: '0.95rem' }}>{act.titulo}</strong>
                    <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {act.consigna}
                    </p>
                  </div>

                  {act.attachment_url && (
                    <img
                      src={act.attachment_url}
                      alt={`Miniatura de ${act.titulo}`}
                      className="activity-thumb"
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          TAB 4: CARGAR TAREA REALIZADA (POR ALUMNO)
          ==================================================================== */}
      {activeTab === 'upload_done' && canCreateForStudent && (
        <div className="split-review-grid">
          <section className="card">
            <h2 className="card-title">
              <UploadCloud size={20} color="#007a5e" />
              Cargar Tarea Realizada (Por Alumno)
            </h2>
            <p className="card-subtitle">
              Registrá el trabajo entregado por un estudiante (texto escrito, foto del cuaderno o audio de lectura) para que la IA lo evalúe y lo sume al seguimiento del grupo.
            </p>

            <form onSubmit={handleSubmitDoneForStudent}>
              {/* 1. Student Selector */}
              <div className="form-field" style={{ marginBottom: '14px' }}>
                <label htmlFor="done-student-select">1. Estudiante *</label>
                <select
                  id="done-student-select"
                  className="form-control"
                  value={subStudentId}
                  onChange={(e) => setSubStudentId(e.target.value)}
                  required
                >
                  {studentOptions.length === 0 ? (
                    <option value="">No hay estudiantes cargados</option>
                  ) : (
                    studentOptions.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.nombre} {st.grado ? `(${st.grado})` : ''}
                        {st.codigo_acceso ? ` · [${st.codigo_acceso}]` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* 2. Activity Selector */}
              <div className="form-field" style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label htmlFor="done-activity-select">2. Tarea a realizar (Activity) *</label>
                  {selectedStudentObj?.grado && (
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={subFilterByGrade}
                        onChange={(e) => setSubFilterByGrade(e.target.checked)}
                      />
                      Filtrar por grado del alumno ({selectedStudentObj.grado})
                    </label>
                  )}
                </div>
                <select
                  id="done-activity-select"
                  className="form-control"
                  value={subActivityId}
                  onChange={(e) => setSubActivityId(e.target.value)}
                  required
                >
                  {availableActivitiesForDone.length === 0 ? (
                    <option value="">No hay tareas disponibles para este filtro</option>
                  ) : (
                    availableActivitiesForDone.map((act) => (
                      <option key={act.id} value={act.id}>
                        [Hist. {act.tipo_historia} · {act.grado}] {act.titulo}
                        {act.attachment_url ? ' 🖼️' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Selected Activity Preview */}
              {selectedActivityForDone && (
                <div
                  style={{
                    marginBottom: '16px',
                    padding: '13px 15px',
                    borderRadius: '12px',
                    background: '#f8fafc',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '5px', flexWrap: 'wrap' }}>
                    <span className={`badge ${selectedActivityForDone.tipo_historia === 'A' ? 'badge-amber' : 'badge-blue'}`}>
                      Historia {selectedActivityForDone.tipo_historia}
                    </span>
                    <span className="badge badge-neutral">{selectedActivityForDone.grado}</span>
                    {selectedActivityForDone.attachment_url && (
                      <span className="badge badge-green">🖼️ Con imagen de referencia</span>
                    )}
                  </div>
                  <p style={{ margin: '0 0 6px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                    <strong>Consigna:</strong> {selectedActivityForDone.consigna}
                  </p>
                  {selectedActivityForDone.texto_referencia && (
                    <p style={{ margin: '0 0 6px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      <strong>Referencia:</strong> {selectedActivityForDone.texto_referencia}
                    </p>
                  )}
                  {selectedActivityForDone.attachment_url && (
                    <img
                      src={selectedActivityForDone.attachment_url}
                      alt={selectedActivityForDone.titulo}
                      style={{
                        marginTop: '6px',
                        maxHeight: '140px',
                        maxWidth: '100%',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        background: '#ffffff',
                      }}
                    />
                  )}
                </div>
              )}

              {/* 3. Text of completed task */}
              <div className="form-field" style={{ marginBottom: '14px' }}>
                <label htmlFor="done-text-area">
                  3. Texto de la tarea realizada (transcripción, texto del alumno o notas)
                </label>
                <textarea
                  id="done-text-area"
                  className="form-control"
                  rows={4}
                  value={subText}
                  onChange={(e) => setSubText(e.target.value)}
                  placeholder="Pegá o escribí aquí el texto producido por el estudiante (puede enviarse solo texto o combinado con foto/audio)..."
                />
              </div>

              {/* 4. Evidence File Upload */}
              <div className="form-field" style={{ marginBottom: '18px' }}>
                <label htmlFor="done-file-input">
                  4. Subir Imagen / Audio de la tarea realizada (opcional si ingresaste texto)
                </label>
                <div className="inline-upload-box">
                  <input
                    ref={doneFileInputRef}
                    id="done-file-input"
                    type="file"
                    accept="image/*,audio/*,video/*,.txt"
                    className="sr-only"
                    onChange={(e) => handleDoneFileChange(e.target.files?.[0])}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                      <Upload size={17} color="#007a5e" />
                      {subFile ? (
                        <strong>{subFile.name}</strong>
                      ) : (
                        'Foto de cuaderno, audio de lectura (.mp3/.wav/.webm), video o .txt'
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => doneFileInputRef.current?.click()}
                      >
                        <Upload size={14} /> {subFile ? 'Cambiar archivo' : 'Seleccionar archivo'}
                      </button>
                      {subFile && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={clearDoneFile}
                        >
                          <Trash2 size={14} /> Quitar
                        </button>
                      )}
                    </div>
                  </div>

                  {subFile && subFilePreview && (
                    <div style={{ marginTop: '12px' }}>
                      {subFile.type.startsWith('image/') ? (
                        <img
                          src={subFilePreview}
                          alt="Vista previa de tarea realizada"
                          style={{
                            maxWidth: '100%',
                            maxHeight: '220px',
                            borderRadius: '10px',
                            border: '1px solid var(--border-color)',
                            display: 'block',
                            margin: '0 auto',
                          }}
                        />
                      ) : subFile.type.startsWith('audio/') ? (
                        <audio controls src={subFilePreview} style={{ width: '100%' }} />
                      ) : subFile.type.startsWith('video/') ? (
                        <video controls src={subFilePreview} style={{ width: '100%', maxHeight: '220px', borderRadius: '8px' }} />
                      ) : (
                        <span className="badge badge-blue">📄 Archivo listo: {subFile.name}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submittingDone || !selectedStudentObj || !selectedActivityForDone}
                style={{ width: '100%' }}
              >
                {submittingDone ? (
                  <>
                    <Loader2 size={18} className="spinner" /> Guardando y evaluando con IA...
                  </>
                ) : (
                  <>
                    <UploadCloud size={18} /> Guardar y Evaluar Tarea Realizada
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Right Panel: Evaluation Result */}
          <section className="card">
            <h3 className="card-title">Resultado de la Evaluación Multimodal</h3>
            <p className="card-subtitle">
              Al guardar una tarea realizada, verás inmediatamente su transcripción, métricas y devolución pedagógica.
            </p>

            {!doneResult ? (
              <div
                style={{
                  padding: '38px 20px',
                  textAlign: 'center',
                  borderRadius: '14px',
                  background: '#f8fafc',
                  border: '1.5px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                }}
              >
                <UploadCloud size={34} color="#94a3b8" style={{ marginBottom: '10px' }} />
                <p style={{ margin: 0, fontSize: '0.92rem' }}>
                  Completá el formulario a la izquierda y presioná{' '}
                  <strong>“Guardar y Evaluar Tarea Realizada”</strong> para ver aquí el diagnóstico generado.
                </p>
              </div>
            ) : (
              <div>
                <div
                  className="alert-banner success"
                  style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle2 size={18} />
                    Entrega #{doneResult.id} registrada para <strong>{doneResult.student_nombre}</strong>
                  </span>
                  <AlertBadge level={doneResult.nivel_alerta} />
                </div>

                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '13px',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '5px' }}>
                    TRANSCRIPCIÓN / CONTENIDO ANALIZADO
                  </div>
                  <p style={{ margin: 0, fontSize: '0.92rem', fontStyle: 'italic' }}>
                    “{doneResult.transcripcion}”
                  </p>
                </div>

                {doneResult.tipo_historia === 'A' ? (
                  <div style={{ marginBottom: '14px' }}>
                    <MetricBar label="Coherencia Narrativa" value={doneResult.metricas?.coherencia_score} />
                    <MetricBar label="Ortografía y Puntuación" value={doneResult.metricas?.ortografia_score} />
                    <MetricBar label="Riqueza de Vocabulario" value={doneResult.metricas?.vocabulario_score} />
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e40af' }}>VELOCIDAD</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e3a8a' }}>
                        {doneResult.metricas?.palabras_por_minuto ?? '—'} WPM
                      </div>
                    </div>
                    <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46' }}>PRECISIÓN</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#064e3b' }}>
                        {doneResult.metricas?.precision_lectora_pct != null
                          ? `${Math.round(doneResult.metricas.precision_lectora_pct)}%`
                          : '—'}
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '12px', padding: '12px', marginBottom: '12px', fontSize: '0.88rem' }}>
                  <strong>Devolución para el estudiante:</strong>
                  <p style={{ margin: '4px 0 0' }}>{doneResult.mensaje_estudiante}</p>
                </div>

                <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '12px', padding: '12px', marginBottom: '16px', fontSize: '0.88rem' }}>
                  <strong style={{ color: '#4c1d95' }}>Sugerencia docente (XAI):</strong>
                  <p style={{ margin: '4px 0 0' }}>{doneResult.mensaje_docente}</p>
                </div>

                {canReviewGroup && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => handleInspectFromRoster(doneResult.id)}
                  >
                    <Eye size={16} />
                    Abrir entrega #{doneResult.id} en Bandeja Lado a Lado
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
