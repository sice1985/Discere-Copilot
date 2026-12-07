import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  FileAudio,
  History,
  Loader2,
  Mic,
  PenTool,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, speakAccessible, stopSpeaking } from '../services/api';
import VoiceRecorder from './VoiceRecorder';
import SocraticChat from './SocraticChat';

function getFriendlyBadges(result) {
  if (!result) return [];
  const badges = [];
  const m = result.metricas || {};
  if (result.tipo_historia === 'A') {
    if ((m.coherencia_score ?? 80) >= 75) badges.push('🌟 Gran Imaginación');
    if ((m.vocabulario_score ?? 75) >= 75) badges.push('📚 Palabras Creativas');
    if ((m.ortografia_score ?? 70) >= 75) badges.push('✍️ Súper Escritura');
    badges.push('🚀 ¡Misión Cumplida!');
  } else {
    if ((m.precision_lectora_pct ?? 85) >= 85) badges.push('🎯 Lectura Muy Clara');
    if ((m.pausas_puntuacion_score ?? 75) >= 75) badges.push('🎵 Excelente Ritmo');
    badges.push('🎙️ ¡Valiente Lector/a!');
  }
  return badges;
}

export default function StudentWorkspace({ user }) {
  const [mission, setMission] = useState('A'); // 'A' | 'B'
  const [activities, setActivities] = useState([]);
  const [selectedActivityId, setSelectedActivityId] = useState(null);
  const [loadingActivities, setLoadingActivities] = useState(true);

  // Mission A upload state
  const [storyFile, setStoryFile] = useState(null);
  const [storyPreviewUrl, setStoryPreviewUrl] = useState('');
  const [storyNote, setStoryNote] = useState('');

  // Mission B audio state
  const [recordedFile, setRecordedFile] = useState(null);
  const [uploadedAudioFile, setUploadedAudioFile] = useState(null);
  const [uploadedAudioUrl, setUploadedAudioUrl] = useState('');
  const [readingFontSize, setReadingFontSize] = useState(1.32);

  // Submission & Feedback state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [speakingFeedback, setSpeakingFeedback] = useState(false);
  const [speakingWord, setSpeakingWord] = useState('');

  // Past submissions
  const [pastSubmissions, setPastSubmissions] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const audioInputRef = useRef(null);

  const loadActivitiesAndHistory = async () => {
    setLoadingActivities(true);
    try {
      const [actRes, subRes] = await Promise.all([
        api.getActivities({ grado: user.grado || undefined }),
        api.getSubmissions({ student_id: user.id }),
      ]);
      const list = actRes.activities || [];
      if (list.length === 0) {
        const allRes = await api.getActivities({});
        setActivities(allRes.activities || []);
      } else {
        setActivities(list);
      }
      setPastSubmissions(subRes.submissions || []);
    } catch (err) {
      setError(err.message || 'No pudimos cargar tus misiones.');
    } finally {
      setLoadingActivities(false);
    }
  };

  useEffect(() => {
    setResult(null);
    setError('');
    clearStoryFile();
    setStoryNote('');
    setRecordedFile(null);
    clearUploadedAudio();
    loadActivitiesAndHistory();
    return () => stopSpeaking();
  }, [user.id, user.grado]);

  const missionActivities = useMemo(
    () => activities.filter((a) => a.tipo_historia === mission),
    [activities, mission],
  );

  useEffect(() => {
    if (missionActivities.length > 0) {
      const stillValid = missionActivities.some((a) => a.id === selectedActivityId);
      if (!stillValid) setSelectedActivityId(missionActivities[0].id);
    } else {
      setSelectedActivityId(null);
    }
  }, [missionActivities, selectedActivityId]);

  useEffect(() => {
    return () => {
      if (storyPreviewUrl) URL.revokeObjectURL(storyPreviewUrl);
    };
  }, [storyPreviewUrl]);

  useEffect(() => {
    return () => {
      if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
    };
  }, [uploadedAudioUrl]);

  const currentActivity =
    missionActivities.find((a) => a.id === selectedActivityId) || missionActivities[0] || null;

  const handleStoryFileChange = (file) => {
    if (!file) return;
    setStoryFile(file);
    const nextUrl = URL.createObjectURL(file);
    setStoryPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setError('');
  };

  const clearStoryFile = () => {
    setStoryFile(null);
    if (storyPreviewUrl) URL.revokeObjectURL(storyPreviewUrl);
    setStoryPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleAudioFileChange = (file) => {
    if (!file) return;
    setUploadedAudioFile(file);
    setRecordedFile(null);
    const nextUrl = URL.createObjectURL(file);
    setUploadedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setError('');
  };

  const clearUploadedAudio = () => {
    setUploadedAudioFile(null);
    if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
    setUploadedAudioUrl('');
    if (audioInputRef.current) audioInputRef.current.value = '';
  };

  const handleSubmitMissionA = async (e) => {
    e.preventDefault();
    if (!currentActivity) {
      setError('Elegí una consigna primero.');
      return;
    }
    if (!storyFile && !storyNote.trim()) {
      setError('Subí una foto de tu cuaderno o escribí un poquito sobre tu cuento antes de enviar.');
      return;
    }
    setSubmitting(true);
    setError('');
    stopSpeaking();
    try {
      const detail = await api.createSubmission({
        activity_id: currentActivity.id,
        tipo_historia: 'A',
        student_id: user.id,
        texto_opcional: storyNote,
        archivo: storyFile,
      });
      setResult(detail);
      const subRes = await api.getSubmissions({ student_id: user.id });
      setPastSubmissions(subRes.submissions || []);
    } catch (err) {
      setError(err.message || 'Hubo un problema al enviar tu cuento. Probá de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitMissionB = async (e) => {
    e.preventDefault();
    if (!currentActivity) {
      setError('Elegí una lectura primero.');
      return;
    }
    const audioToSend = recordedFile || uploadedAudioFile;
    if (!audioToSend) {
      setError('Grabá tu voz con el micrófono rojo o subí un archivo de audio antes de enviar.');
      return;
    }
    setSubmitting(true);
    setError('');
    stopSpeaking();
    try {
      const detail = await api.createSubmission({
        activity_id: currentActivity.id,
        tipo_historia: 'B',
        student_id: user.id,
        archivo: audioToSend,
      });
      setResult(detail);
      const subRes = await api.getSubmissions({ student_id: user.id });
      setPastSubmissions(subRes.submissions || []);
    } catch (err) {
      setError(err.message || 'Hubo un problema al analizar tu lectura. Probá de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPastSubmission = async (subId) => {
    setError('');
    try {
      const detail = await api.getSubmissionDetail(subId);
      setMission(detail.tipo_historia);
      setResult(detail);
      setShowHistory(false);
      window.scrollTo({ top: 180, behavior: 'smooth' });
    } catch (err) {
      setError(err.message || 'No pudimos abrir esa entrega anterior.');
    }
  };

  const toggleSpeakCopilot = () => {
    if (!result?.mensaje_estudiante) return;
    if (speakingFeedback) {
      stopSpeaking();
      setSpeakingFeedback(false);
      return;
    }
    const extraQuestions =
      result.preguntas_socraticas?.length > 0
        ? ` Para seguir pensando: ${result.preguntas_socraticas.join(' ')}`
        : '';
    speakAccessible(`${result.mensaje_estudiante}${extraQuestions}`, {
      onStart: () => setSpeakingFeedback(true),
      onEnd: () => setSpeakingFeedback(false),
      onError: () => setSpeakingFeedback(false),
    });
  };

  const speakPracticeWord = (word) => {
    setSpeakingWord(word);
    speakAccessible(word, {
      rate: 0.78,
      onEnd: () => setSpeakingWord(''),
      onError: () => setSpeakingWord(''),
    });
  };

  const firstName = user.nombre?.split(' ')[0] || 'Estudiante';

  return (
    <div>
      {/* Warm Kid Welcome Banner */}
      <section className="kid-welcome" aria-labelledby="kid-greeting">
        <div>
          <h1 id="kid-greeting">¡Hola, {firstName}! 👋</h1>
          <p>
            {user.grado ? `${user.grado} · ` : ''}
            {user.centro || 'Escuela Primaria Discere'} — Elegí tu misión de hoy y aprendé con tu Copiloto.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          style={{
            background: 'rgba(255,255,255,0.2)',
            color: '#ffffff',
            borderColor: 'rgba(255,255,255,0.35)',
          }}
          onClick={() => setShowHistory((prev) => !prev)}
        >
          <History size={18} />
          Mis entregas ({pastSubmissions.length})
        </button>
      </section>

      {/* Collapsible Past Submissions */}
      {showHistory && (
        <section className="kid-card" aria-label="Tus entregas anteriores">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem', fontWeight: 900 }}>
            📂 Tus trabajos guardados
          </h2>
          {pastSubmissions.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              Todavía no enviaste trabajos hoy. ¡Elegí una misión abajo para empezar!
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
              {pastSubmissions.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleOpenPastSubmission(sub.id)}
                  style={{
                    textAlign: 'left',
                    padding: '14px',
                    borderRadius: '14px',
                    border: '2px solid var(--border-color)',
                    background: '#f8fafc',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span className={`badge ${sub.tipo_historia === 'A' ? 'badge-amber' : 'badge-blue'}`}>
                      {sub.tipo_historia === 'A' ? '✏️ Mi Cuento' : '🎙️ Mi Lectura'}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      #{sub.id}
                    </span>
                  </div>
                  <strong style={{ display: 'block', fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    {sub.activity_titulo || 'Actividad pedagógica'}
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: 'var(--discere-green-dark)', fontWeight: 700 }}>
                    Abrir devolución y chat →
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Mission Selector (Misión A / Misión B) */}
      <div className="mission-selector" role="tablist" aria-label="Selector de misión">
        <button
          type="button"
          role="tab"
          aria-selected={mission === 'A'}
          className={`mission-card ${mission === 'A' ? 'active-a' : ''}`}
          onClick={() => {
            setMission('A');
            setResult(null);
            setError('');
            stopSpeaking();
          }}
        >
          <div className="mission-icon-circle" style={{ background: '#fff1e6', color: '#ea580c' }}>
            <PenTool size={32} aria-hidden="true" />
          </div>
          <div>
            <span className="badge badge-amber" style={{ marginBottom: '5px' }}>
              Misión A · Producción Escrita
            </span>
            <h2>¡Escribo mi Cuento!</h2>
            <p>Sacale una foto a tu cuaderno y charlá con tu Copiloto para hacerlo aún mejor.</p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mission === 'B'}
          className={`mission-card ${mission === 'B' ? 'active-b' : ''}`}
          onClick={() => {
            setMission('B');
            setResult(null);
            setError('');
            stopSpeaking();
          }}
        >
          <div className="mission-icon-circle" style={{ background: '#e0f2fe', color: '#0284c7' }}>
            <Mic size={32} aria-hidden="true" />
          </div>
          <div>
            <span className="badge badge-blue" style={{ marginBottom: '5px' }}>
              Misión B · Fluidez Lectora
            </span>
            <h2>¡Leo en Voz Alta!</h2>
            <p>Leé el texto de tu maestra/o, grabá tu voz y practicá ritmo y pausas.</p>
          </div>
        </button>
      </div>

      {error && (
        <div className="alert-banner error" role="alert">
          {error}
        </div>
      )}

      {/* Activity Picker if multiple activities exist for this mission */}
      {loadingActivities ? (
        <div className="kid-card" style={{ textAlign: 'center', padding: '40px' }}>
          <Loader2 size={32} className="spinner" color="#007a5e" />
          <p style={{ fontWeight: 700, marginTop: '10px' }}>Preparando tus actividades...</p>
        </div>
      ) : !currentActivity ? (
        <div className="kid-card">
          <p style={{ margin: 0, fontWeight: 700 }}>
            No encontramos actividades para esta misión en tu grado todavía. ¡Pedile a tu maestra/o que cree una!
          </p>
        </div>
      ) : (
        <>
          {/* Mission Form (hide or collapse neatly once feedback is shown, with button to do another) */}
          {!result ? (
            <div className="kid-card">
              {missionActivities.length > 1 && (
                <div style={{ marginBottom: '18px' }}>
                  <label
                    htmlFor="student-activity-select"
                    style={{ display: 'block', fontWeight: 800, marginBottom: '6px', fontSize: '0.96rem' }}
                  >
                    Elegí tu consigna:
                  </label>
                  <select
                    id="student-activity-select"
                    className="form-control"
                    value={currentActivity.id}
                    onChange={(e) => setSelectedActivityId(Number(e.target.value))}
                    style={{ maxWidth: '520px', fontSize: '1rem', fontWeight: 700 }}
                  >
                    {missionActivities.map((act) => (
                      <option key={act.id} value={act.id}>
                        {act.titulo} ({act.grado}) {act.created_by_ai ? '✨' : ''}{act.attachment_url ? ' 🖼️' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* MISSION A: WRITING */}
              {mission === 'A' ? (
                <form onSubmit={handleSubmitMissionA}>
                  <div
                    style={{
                      background: '#fff7ed',
                      border: '2px solid #fed7aa',
                      borderRadius: '18px',
                      padding: '20px 22px',
                      marginBottom: '22px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <Sparkles size={20} color="#ea580c" />
                      <span style={{ fontWeight: 800, color: '#9a3412', fontSize: '0.9rem' }}>
                        CONSIGNA CREATIVA · {currentActivity.grado}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 8px', fontSize: '1.4rem', fontWeight: 900 }}>
                      {currentActivity.titulo}
                    </h3>
                    <p style={{ margin: 0, fontSize: '1.08rem', color: 'var(--text-primary)' }}>
                      {currentActivity.consigna}
                    </p>
                    {currentActivity.attachment_url && (
                      <figure className="activity-attachment-box">
                        <img
                          src={currentActivity.attachment_url}
                          alt={`Imagen de apoyo de la tarea ${currentActivity.titulo}`}
                        />
                        <figcaption>
                          🖼️ Lámina de apoyo cargada por tu docente
                          {currentActivity.attachment_name ? ` (${currentActivity.attachment_name})` : ''}
                        </figcaption>
                      </figure>
                    )}
                  </div>

                  {/* Photo / Camera / Video Upload */}
                  <div className="upload-dropzone">
                    <h4 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 900 }}>
                      📸 Subí una foto de tu cuaderno (o un video corto)
                    </h4>
                    <p style={{ margin: '0 0 16px', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                      Asegurate de que haya buena luz para que tu Copiloto pueda leer tu letra.
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        id="story-camera-input"
                        onChange={(e) => handleStoryFileChange(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-lg"
                        onClick={() => cameraInputRef.current?.click()}
                      >
                        <Camera size={22} />
                        Sacar foto con cámara
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,video/*"
                        className="sr-only"
                        id="story-file-input"
                        onChange={(e) => handleStoryFileChange(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary btn-lg"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={20} />
                        Elegir foto o video
                      </button>
                    </div>

                    {storyFile && storyPreviewUrl && (
                      <div className="preview-media-box">
                        {storyFile.type.startsWith('video/') ? (
                          <video controls src={storyPreviewUrl} />
                        ) : (
                          <img src={storyPreviewUrl} alt="Vista previa de tu cuaderno" />
                        )}
                        <div
                          style={{
                            width: '100%',
                            padding: '10px 14px',
                            background: '#1e293b',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.86rem',
                          }}
                        >
                          <span>📎 {storyFile.name}</span>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={clearStoryFile}
                          >
                            <Trash2 size={14} /> Quitar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional Note */}
                  <div className="form-field" style={{ marginTop: '18px' }}>
                    <label htmlFor="story-optional-note" style={{ fontSize: '1rem', fontWeight: 800 }}>
                      💬 ¿Querés contarme algo o escribir tu borrador acá? (Opcional)
                    </label>
                    <textarea
                      id="story-optional-note"
                      className="form-control"
                      rows={3}
                      value={storyNote}
                      onChange={(e) => setStoryNote(e.target.value)}
                      placeholder="Ejemplo: Me costó pensar el final, o podés escribir tu cuento aquí si no tenés cámara..."
                      style={{ fontSize: '1rem' }}
                    />
                  </div>

                  <div style={{ marginTop: '22px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn btn-warm btn-lg"
                      disabled={submitting}
                      style={{ minWidth: '260px' }}
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={22} className="spinner" />
                          Leyendo tu cuaderno...
                        </>
                      ) : (
                        <>
                          <Send size={20} />
                          ¡Enviar mi Cuento al Copiloto!
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                /* MISSION B: READING FLUENCY */
                <form onSubmit={handleSubmitMissionB}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <span className="badge badge-blue">
                        <BookOpen size={14} /> LECTURA ASIGNADA · {currentActivity.grado}
                      </span>
                      <h3 style={{ margin: '6px 0 2px', fontSize: '1.42rem', fontWeight: 900 }}>
                        {currentActivity.titulo}
                      </h3>
                      <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                        {currentActivity.consigna}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }} aria-label="Tamaño de letra de lectura">
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>Letra:</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setReadingFontSize((s) => Math.max(1.05, Number((s - 0.12).toFixed(2))))}
                        aria-label="Achicar letra"
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setReadingFontSize((s) => Math.min(1.85, Number((s + 0.12).toFixed(2))))}
                        aria-label="Agrandar letra"
                      >
                        A+
                      </button>
                    </div>
                  </div>

                  {/* Optional Teacher Attachment Image for Mission B */}
                  {currentActivity.attachment_url && (
                    <figure className="activity-attachment-box" style={{ marginTop: '16px' }}>
                      <img
                        src={currentActivity.attachment_url}
                        alt={`Imagen de apoyo de la lectura ${currentActivity.titulo}`}
                      />
                      <figcaption>
                        🖼️ Lámina de apoyo cargada por tu docente
                        {currentActivity.attachment_name ? ` (${currentActivity.attachment_name})` : ''}
                      </figcaption>
                    </figure>
                  )}

                  {/* Assigned Reference Text Card */}
                  <div
                    className="reading-paper"
                    style={{ fontSize: `${readingFontSize}rem` }}
                    aria-label="Texto asignado para leer en voz alta"
                  >
                    {currentActivity.texto_referencia ||
                      'Leé en voz alta tu texto elegido respetando las comas y los puntos.'}
                  </div>

                  {/* Integrated Live Voice Recorder */}
                  <VoiceRecorder
                    onAudioReady={(file) => {
                      setRecordedFile(file);
                      if (file) clearUploadedAudio();
                    }}
                    disabled={submitting}
                  />

                  {/* Alternative Audio/Video File Upload */}
                  <div
                    style={{
                      marginTop: '18px',
                      padding: '16px 20px',
                      borderRadius: '16px',
                      background: '#f8fafc',
                      border: '1.5px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '14px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <FileAudio size={22} color="#0284c7" />
                      <div>
                        <strong style={{ fontSize: '0.96rem' }}>
                          ¿Grabaste tu lectura en otro dispositivo?
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                          También podés subir un archivo .mp3, .wav, .mp4, .ogg o .webm
                        </p>
                      </div>
                    </div>

                    <div>
                      <input
                        ref={audioInputRef}
                        type="file"
                        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.ogg,.webm,.m4a"
                        className="sr-only"
                        id="reading-audio-upload"
                        onChange={(e) => handleAudioFileChange(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => audioInputRef.current?.click()}
                        disabled={submitting}
                      >
                        <Upload size={16} />
                        Subir audio o video
                      </button>
                    </div>
                  </div>

                  {uploadedAudioFile && uploadedAudioUrl && (
                    <div
                      style={{
                        marginTop: '12px',
                        padding: '14px',
                        borderRadius: '14px',
                        background: '#ecfdf5',
                        border: '1.5px solid #86efac',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <strong style={{ fontSize: '0.9rem', color: '#065f46' }}>
                          Archivo listo: {uploadedAudioFile.name}
                        </strong>
                        <button type="button" className="btn btn-danger btn-sm" onClick={clearUploadedAudio}>
                          <Trash2 size={14} /> Quitar
                        </button>
                      </div>
                      {uploadedAudioFile.type.startsWith('video/') ? (
                        <video controls src={uploadedAudioUrl} style={{ width: '100%', maxHeight: '220px', borderRadius: '8px' }} />
                      ) : (
                        <audio controls src={uploadedAudioUrl} style={{ width: '100%' }} />
                      )}
                    </div>
                  )}

                  <div style={{ marginTop: '22px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={submitting || (!recordedFile && !uploadedAudioFile)}
                      style={{ minWidth: '270px' }}
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={22} className="spinner" />
                          Escuchando tu lectura...
                        </>
                      ) : (
                        <>
                          <Send size={20} />
                          ¡Enviar mi Lectura al Copiloto!
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ================================================================
               PEDAGOGICAL FEEDBACK + ACCESSIBLE TTS + SOCRATIC CHAT
               ================================================================ */
            <div className="kid-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={28} color="#059669" />
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900 }}>
                      ¡Devolución de tu Copiloto!
                    </h2>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                      {result.activity_titulo} · {result.tipo_historia === 'A' ? 'Producción Escrita' : 'Fluidez Lectora'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    stopSpeaking();
                    setResult(null);
                    clearStoryFile();
                    setStoryNote('');
                    setRecordedFile(null);
                    clearUploadedAudio();
                  }}
                >
                  Hacer otra entrega
                </button>
              </div>

              {/* Copilot Positive Reinforcement Bubble + Big TTS Button */}
              <div className="copilot-bubble">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
                  <p style={{ margin: 0, fontSize: '1.14rem', lineHeight: 1.65, fontWeight: 700, flex: '1 1 320px' }}>
                    {result.mensaje_estudiante}
                  </p>
                  <button
                    type="button"
                    className={`btn btn-kid-audio ${speakingFeedback ? 'speaking' : ''}`}
                    onClick={toggleSpeakCopilot}
                  >
                    {speakingFeedback ? <VolumeX size={22} /> : <Volume2 size={22} />}
                    {speakingFeedback ? 'Detener audio' : '🔊 Escuchar al Copiloto'}
                  </button>
                </div>

                {/* Friendly Progress Badges */}
                <div className="kid-badges-row" aria-label="Insignias de progreso">
                  {getFriendlyBadges(result).map((badgeText) => (
                    <span key={badgeText} className="kid-star-badge">
                      <Award size={16} aria-hidden="true" />
                      {badgeText}
                    </span>
                  ))}
                </div>
              </div>

              {/* Mission B Specific: Practice Words & Pauses */}
              {result.tipo_historia === 'B' && (
                <div
                  style={{
                    background: '#fff7ed',
                    border: '2px solid #fed7aa',
                    borderRadius: '18px',
                    padding: '20px',
                    marginBottom: '20px',
                  }}
                >
                  <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 900, color: '#9a3412' }}>
                    🗣️ Palabras para practicar juntos
                  </h3>
                  {result.metricas?.palabras_trancadas?.length > 0 ? (
                    <>
                      <p style={{ margin: '0 0 12px', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                        Tocá cualquier palabra para escucharla despacio y repetirla en voz alta:
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                        {result.metricas.palabras_trancadas.map((word) => (
                          <button
                            key={word}
                            type="button"
                            className="practice-word-chip"
                            onClick={() => speakPracticeWord(word)}
                          >
                            <Volume2 size={16} />
                            {word}
                            {speakingWord === word ? ' ...' : ''}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p style={{ margin: 0, fontWeight: 700, color: '#065f46' }}>
                      ¡Leíste todas las palabras con muchísima claridad! Seguí practicando las pausas en cada punto y coma.
                    </p>
                  )}
                </div>
              )}

              {/* Triggering Open Questions (Anti-Cognitive Offloading) */}
              {result.preguntas_socraticas?.length > 0 && (
                <div
                  style={{
                    background: '#f0f9ff',
                    border: '2px solid #bae6fd',
                    borderRadius: '18px',
                    padding: '20px',
                    marginBottom: '18px',
                  }}
                >
                  <h3 style={{ margin: '0 0 10px', fontSize: '1.12rem', fontWeight: 900, color: '#0369a1' }}>
                    💡 Preguntas para pensar y mejorar tu trabajo
                  </h3>
                  <ul style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '8px', fontSize: '1.02rem', fontWeight: 700 }}>
                    {result.preguntas_socraticas.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Interactive Socratic Chat */}
              <SocraticChat
                submissionId={result.id}
                tipoHistoria={result.tipo_historia}
                initialMessages={result.chat_messages || []}
                socraticQuestions={result.preguntas_socraticas || []}
                onMessagesUpdated={(msgs) =>
                  setResult((prev) => (prev ? { ...prev, chat_messages: msgs } : prev))
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
