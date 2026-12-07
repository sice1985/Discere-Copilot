import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square, AlertCircle, Smartphone } from 'lucide-react';

function formatDuration(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const DEFAULT_BARS = [14, 22, 16, 28, 18, 26, 15, 24, 19, 25, 16, 20];

export default function VoiceRecorder({ onAudioReady, disabled = false }) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [error, setError] = useState('');
  const [waveHeights, setWaveHeights] = useState(DEFAULT_BARS);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const rafRef = useRef(null);
  const audioCtxRef = useRef(null);
  const nativeAudioInputRef = useRef(null);

  const isInsecureHttp =
    typeof window !== 'undefined' &&
    window.isSecureContext === false &&
    window.location.protocol === 'http:';

  const cleanupRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleNativeCapturedFile = (file) => {
    if (!file) return;
    setError('');
    setElapsed(0);
    const nextUrl = URL.createObjectURL(file);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    onAudioReady(file);
  };

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (isInsecureHttp) {
        setError(
          `Estás en una dirección HTTP sin cifrar (${window.location.origin}). Android/Chrome bloquea el micrófono en vivo salvo que entres con HTTPS (ej. tu enlace https://...ts.net) o uses el botón "Grabador del celular" aquí abajo.`,
        );
      } else {
        setError(
          'Este visor no soporta micrófono directo (si abriste el link dentro de una app, tocá ⋮ → "Abrir en Chrome" o usá el botón "Grabador del celular").',
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
              ? 'audio/mp4'
              : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const ext = finalMime.includes('ogg') ? 'ogg' : finalMime.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `lectura_en_voz_alta_${Date.now()}.${ext}`, {
          type: finalMime,
        });
        const nextUrl = URL.createObjectURL(blob);
        setAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        onAudioReady(file);
        cleanupRecording();
      };

      recorder.start();
      setIsRecording(true);
      setElapsed(0);
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl('');
      }
      onAudioReady(null);

      timerRef.current = setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);

      // Live Web Audio API waveform animation
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateWave = () => {
            analyser.getByteFrequencyData(dataArray);
            const bars = [];
            for (let i = 0; i < 12; i += 1) {
              const val = dataArray[i * 2] || 20;
              bars.push(Math.max(8, Math.min(42, Math.round((val / 255) * 44))));
            }
            setWaveHeights(bars);
            rafRef.current = requestAnimationFrame(updateWave);
          };
          updateWave();
        }
      } catch {
        // Fallback subtle animated wave
      }
    } catch (err) {
      cleanupRecording();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError(
          'El navegador o visor interno bloqueó el micrófono para este sitio. Si abriste el link dentro de Antigravity, tocá ⋮ arriba a la derecha → "Abrir en Chrome" (y revisá el icono al lado de la URL → Permisos → Micrófono), o usá "Grabador del celular".',
        );
      } else {
        setError(
          'No pudimos acceder al micrófono directo. Podés grabar igual tocando "Grabador del celular" aquí abajo.',
        );
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setWaveHeights(DEFAULT_BARS);
  };

  const resetRecording = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setElapsed(0);
    if (nativeAudioInputRef.current) nativeAudioInputRef.current.value = '';
    onAudioReady(null);
  };

  return (
    <div className={`recorder-box ${isRecording ? 'recording' : ''}`}>
      <h3 style={{ margin: '0 0 6px', fontSize: '1.15rem', fontWeight: 900 }}>
        {isRecording
          ? '¡Te estoy escuchando! Leé tranquilo/a y a tu ritmo'
          : audioUrl
            ? '¡Excelente! Escuchá tu grabación antes de enviarla'
            : 'Tocá el micrófono rojo para grabar tu lectura'}
      </h3>

      <div className="recorder-timer" aria-live="polite">
        {formatDuration(elapsed)}
      </div>

      {isRecording && (
        <div className="wave-bars" aria-hidden="true">
          {waveHeights.map((h, idx) => (
            <span key={idx} className="wave-bar" style={{ height: `${h}px` }} />
          ))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', marginTop: '12px', flexWrap: 'wrap' }}>
        {!isRecording ? (
          <button
            type="button"
            className="record-btn-big"
            onClick={startRecording}
            disabled={disabled}
            aria-label="Comenzar a grabar voz"
          >
            <Mic size={36} />
          </button>
        ) : (
          <button
            type="button"
            className="record-btn-big recording"
            onClick={stopRecording}
            aria-label="Detener grabación"
          >
            <Square size={30} fill="#ffffff" />
          </button>
        )}
      </div>

      <p style={{ margin: '10px 0 0', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
        {isRecording ? 'Tocá el cuadrado para terminar' : 'Botón grande de grabación en vivo'}
      </p>

      {!isRecording && (
        <div style={{ marginTop: '12px' }}>
          <input
            ref={nativeAudioInputRef}
            type="file"
            accept="audio/*"
            capture
            className="sr-only"
            id="native-mobile-mic-capture"
            onChange={(e) => handleNativeCapturedFile(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => nativeAudioInputRef.current?.click()}
            disabled={disabled}
          >
            <Smartphone size={15} />
            Grabador nativo del celular
          </button>
        </div>
      )}

      {audioUrl && !isRecording && (
        <div
          style={{
            marginTop: '18px',
            background: '#ffffff',
            borderRadius: '14px',
            padding: '14px',
            border: '1.5px solid #bae6fd',
          }}
        >
          <audio
            controls
            src={audioUrl}
            style={{ width: '100%', maxWidth: '460px' }}
            aria-label="Reproductor de tu lectura grabada"
          />
          <div style={{ marginTop: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetRecording}
              disabled={disabled}
            >
              <RotateCcw size={14} />
              Grabar de nuevo
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="alert-banner error" role="alert" style={{ marginTop: '14px', textAlign: 'left', marginBottom: 0 }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
