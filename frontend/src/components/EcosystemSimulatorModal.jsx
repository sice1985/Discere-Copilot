import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  KeyRound,
  Layers,
  Loader2,
  Pause,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../services/api';

export default function EcosystemSimulatorModal({ isOpen, onClose, onAuthenticated }) {
  const [activeTab, setActiveTab] = useState('cas'); // 'cas' | 'lti'
  const [casRole, setCasRole] = useState('docente');
  const [casTicket, setCasTicket] = useState('ST-DISCERE-2026-UY-98412');

  const [ltiRole, setLtiRole] = useState('estudiante');
  const [ltiGrado, setLtiGrado] = useState('5to');
  const [ltiContext, setLtiContext] = useState('LMS-2026-LENGUA-5A');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setResult(null);
      setError('');
      setCountdown(null);
      setPaused(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!result || paused || countdown === null) return;
    if (countdown <= 0) {
      onAuthenticated(result.access_token, result.user);
      onClose();
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [result, paused, countdown, onAuthenticated, onClose]);

  if (!isOpen) return null;

  const handleCasSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await api.simulateCasCallback({
        role: casRole,
        ticket: casTicket.trim() || null,
      });
      setResult(data);
      setPaused(false);
      setCountdown(5);
    } catch (err) {
      setError(err.message || 'Error al simular callback SSO CAS 3.0');
    } finally {
      setLoading(false);
    }
  };

  const handleLtiSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await api.simulateLtiLaunch({
        role: ltiRole,
        course_context: ltiContext.trim() || `LMS-2026-LENGUA-${ltiGrado}`,
        grado: ltiGrado,
      });
      setResult(data);
      setPaused(false);
      setCountdown(5);
    } catch (err) {
      setError(err.message || 'Error al simular lanzamiento LTI 1.3');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterNow = () => {
    if (!result) return;
    onAuthenticated(result.access_token, result.user);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sim-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h2 id="sim-modal-title" style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <KeyRound size={20} color="#007a5e" aria-hidden="true" />
              Simulador Ecosistema Discere (SSO Institucional CAS 3.0 &amp; LMS LTI 1.3)
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Valida en vivo la interoperabilidad federada con SSO Institucional CAS 3.0 y LMS Institucional (Moodle / Canvas / Classroom / Schoology vía LTI 1.3).
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Cerrar simulador"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs-bar" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cas'}
              className={`tab-btn ${activeTab === 'cas' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('cas');
                setResult(null);
                setError('');
                setCountdown(null);
              }}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              SSO Institucional (CAS 3.0)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lti'}
              className={`tab-btn ${activeTab === 'lti' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('lti');
                setResult(null);
                setError('');
                setCountdown(null);
              }}
            >
              <Layers size={16} aria-hidden="true" />
              LMS Institucional (LTI 1.3 Advantage)
            </button>
          </div>

          {error && (
            <div className="alert-banner error" role="alert">
              {error}
            </div>
          )}

          {activeTab === 'cas' ? (
            <form onSubmit={handleCasSubmit}>
              <div className="form-grid" style={{ marginBottom: '16px' }}>
                <div className="form-field">
                  <label htmlFor="cas-role">Rol devuelto por servicio CAS</label>
                  <select
                    id="cas-role"
                    className="form-control"
                    value={casRole}
                    onChange={(e) => setCasRole(e.target.value)}
                  >
                    <option value="estudiante">Estudiante (3ro a 6to)</option>
                    <option value="docente">Docente de Aula</option>
                    <option value="direccion">Dirección Escolar</option>
                    <option value="inspeccion">Inspección Nacional</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="cas-ticket">Service Ticket (ST)</label>
                  <input
                    id="cas-ticket"
                    type="text"
                    className="form-control"
                    value={casTicket}
                    onChange={(e) => setCasTicket(e.target.value)}
                    placeholder="ST-DISCERE-2026-..."
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? <Loader2 size={16} className="spinner" /> : <ShieldCheck size={16} />}
                Disparar Callback /p3/serviceValidate (CAS 3.0)
              </button>
            </form>
          ) : (
            <form onSubmit={handleLtiSubmit}>
              <div className="form-grid" style={{ marginBottom: '16px' }}>
                <div className="form-field">
                  <label htmlFor="lti-role">Rol en aula LMS Institucional</label>
                  <select
                    id="lti-role"
                    className="form-control"
                    value={ltiRole}
                    onChange={(e) => setLtiRole(e.target.value)}
                  >
                    <option value="estudiante">Estudiante (Learner)</option>
                    <option value="docente">Docente (Instructor)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="lti-grado">Grado escolar</label>
                  <select
                    id="lti-grado"
                    className="form-control"
                    value={ltiGrado}
                    onChange={(e) => {
                      const g = e.target.value;
                      setLtiGrado(g);
                      setLtiContext(`LMS-2026-LENGUA-${g.toUpperCase()}`);
                    }}
                  >
                    <option value="3ro">3ro Primaria</option>
                    <option value="4to">4to Primaria</option>
                    <option value="5to">5to Primaria</option>
                    <option value="6to">6to Primaria</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="lti-context">ID de Curso LMS (Context)</label>
                  <input
                    id="lti-context"
                    type="text"
                    className="form-control"
                    value={ltiContext}
                    onChange={(e) => setLtiContext(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-accent" disabled={loading}>
                {loading ? <Loader2 size={16} className="spinner" /> : <Layers size={16} />}
                Simular Lanzamiento OIDC / JWT desde LMS Institucional (LTI 1.3)
              </button>
            </form>
          )}

          {/* Live Decoded Payload Preview */}
          {result && (
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={20} color="#059669" />
                  <strong style={{ color: '#065f46' }}>
                    Autenticación {result.protocol} validada — {result.user?.nombre} ({result.user?.rol})
                  </strong>
                </div>
                <span className="badge badge-blue">
                  <Code2 size={13} />
                  {result.cas_xml_preview ? 'XML CAS 3.0 en vivo' : 'Claims JWT LTI 1.3 decodificados'}
                </span>
              </div>

              <pre className="code-preview" aria-label="Payload decodificado de autenticación">
                {result.cas_xml_preview
                  ? result.cas_xml_preview
                  : JSON.stringify(result.lti_claims, null, 2)}
              </pre>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  marginTop: '14px',
                  padding: '12px 14px',
                  background: '#ecfdf5',
                  borderRadius: '12px',
                  border: '1px solid #a7f3d0',
                }}
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#065f46' }}>
                  {paused
                    ? 'Redirección pausada para inspección del payload.'
                    : `Redirigiendo automáticamente a la vista de ${result.user?.rol} en ${countdown}s...`}
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPaused((p) => !p)}
                  >
                    {paused ? <Play size={14} /> : <Pause size={14} />}
                    {paused ? 'Reanudar' : 'Pausar'}
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleEnterNow}>
                    Entrar ahora
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
