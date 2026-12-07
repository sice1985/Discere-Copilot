const TOKEN_KEY = 'discere_auth_token';
const USER_KEY = 'discere_auth_user';

export function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasPermission(user, perm) {
  return Array.isArray(user?.permissions) && user.permissions.includes(perm);
}

function buildHeaders(extra = {}, isMultipart = false) {
  const headers = { ...extra };
  if (!isMultipart && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getStoredToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function request(path, options = {}) {
  const isMultipart = options.body instanceof FormData;
  const response = await fetch(path, {
    ...options,
    headers: buildHeaders(options.headers, isMultipart),
  });

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const errData = await response.json();
      if (Array.isArray(errData.detail)) {
        detail = errData.detail
          .map((item) => item?.msg || (typeof item === 'string' ? item : JSON.stringify(item)))
          .join(' · ');
      } else if (typeof errData.detail === 'string' && errData.detail) {
        detail = errData.detail;
      } else if (typeof errData.message === 'string' && errData.message) {
        detail = errData.message;
      }
    } catch {
      try {
        const text = await response.text();
        if (text) detail = text.slice(0, 200);
      } catch {
        // ignore
      }
    }
    throw new Error(detail);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  return response;
}

export const api = {
  // Health
  getReadiness: () => request('/health/readiness'),
  getLiveness: () => request('/health/liveness'),

  // Auth, RBAC & Ecosystem simulators
  getDemoUsers: () => request('/api/v1/auth/demo-users'),
  login: ({ codigo = null, user_id = null, email = null } = {}) =>
    request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ codigo, user_id, email }),
    }),
  getMe: () => request('/api/v1/auth/me'),
  getRoles: () => request('/api/v1/auth/roles'),
  createRole: ({ slug, nombre, descripcion, permissions }) =>
    request('/api/v1/auth/roles', {
      method: 'POST',
      body: JSON.stringify({ slug, nombre, descripcion, permissions }),
    }),
  updateRolePermissions: (roleId, permissions) =>
    request(`/api/v1/auth/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    }),
  getEntities: () => request('/api/v1/auth/entities'),
  createEntity: (payload) =>
    request('/api/v1/auth/entities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEntity: (entityId, payload) =>
    request(`/api/v1/auth/entities/${entityId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  simulateCasCallback: ({ role, ticket = null }) =>
    request('/api/v1/auth/cas/callback-sim', {
      method: 'POST',
      body: JSON.stringify({ role, ticket }),
    }),
  simulateLtiLaunch: ({ role, course_context, grado }) =>
    request('/api/v1/auth/lti/launch-sim', {
      method: 'POST',
      body: JSON.stringify({ role, course_context, grado }),
    }),

  // Activities
  getActivities: ({ grado, tipo_historia } = {}) => {
    const params = new URLSearchParams();
    if (grado) params.set('grado', grado);
    if (tipo_historia) params.set('tipo_historia', tipo_historia);
    const qs = params.toString();
    return request(`/api/v1/activities${qs ? `?${qs}` : ''}`);
  },
  createActivity: ({
    tipo_historia,
    grado,
    titulo,
    consigna,
    texto_referencia,
    wpm_esperado_min,
    archivo,
  }) => {
    const form = new FormData();
    form.append('tipo_historia', tipo_historia);
    form.append('grado', grado);
    form.append('titulo', titulo.trim());
    form.append('consigna', consigna.trim());
    if (texto_referencia?.trim()) {
      form.append('texto_referencia', texto_referencia.trim());
    }
    if (wpm_esperado_min != null && wpm_esperado_min !== '') {
      form.append('wpm_esperado_min', String(wpm_esperado_min));
    }
    if (archivo) {
      form.append('archivo', archivo, archivo.name || 'consigna.png');
    }
    return request('/api/v1/activities', {
      method: 'POST',
      body: form,
    });
  },
  generateActivity: ({ tipo_historia, grado, tematica, dificultad }) =>
    request('/api/v1/activities/generate', {
      method: 'POST',
      body: JSON.stringify({ tipo_historia, grado, tematica, dificultad }),
    }),

  // Submissions & Socratic Chat
  createSubmission: ({ activity_id, tipo_historia, student_id, texto_opcional, archivo }) => {
    const form = new FormData();
    form.append('activity_id', String(activity_id));
    form.append('tipo_historia', tipo_historia);
    if (student_id != null) form.append('student_id', String(student_id));
    if (texto_opcional && texto_opcional.trim()) {
      form.append('texto_opcional', texto_opcional.trim());
    }
    if (archivo) {
      form.append('archivo', archivo, archivo.name || 'evidencia');
    }
    return request('/api/v1/submissions', {
      method: 'POST',
      body: form,
    });
  },
  getSubmissions: ({ tipo_historia, nivel_alerta, grado, student_id } = {}) => {
    const params = new URLSearchParams();
    if (tipo_historia) params.set('tipo_historia', tipo_historia);
    if (nivel_alerta) params.set('nivel_alerta', nivel_alerta);
    if (grado) params.set('grado', grado);
    if (student_id != null) params.set('student_id', String(student_id));
    const qs = params.toString();
    return request(`/api/v1/submissions${qs ? `?${qs}` : ''}`);
  },
  getSubmissionDetail: (submissionId) => request(`/api/v1/submissions/${submissionId}`),
  sendSocraticChat: (submissionId, message) =>
    request(`/api/v1/submissions/${submissionId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  // TTS
  speakText: (text) =>
    request('/api/v1/tts/speak', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  // Analytics
  getTeacherRoster: ({ grado, tipo_historia } = {}) => {
    const params = new URLSearchParams();
    if (grado) params.set('grado', grado);
    if (tipo_historia) params.set('tipo_historia', tipo_historia);
    const qs = params.toString();
    return request(`/api/v1/analytics/teacher-roster${qs ? `?${qs}` : ''}`);
  },
  getExecutiveAnalytics: ({ centro, grado } = {}) => {
    const params = new URLSearchParams();
    if (centro) params.set('centro', centro);
    if (grado) params.set('grado', grado);
    const qs = params.toString();
    return request(`/api/v1/analytics/executive${qs ? `?${qs}` : ''}`);
  },
  exportResearchDataset: async (format = 'jsonl') => {
    const url = `/api/v1/analytics/export-research?format=${encodeURIComponent(format)}`;
    const response = await fetch(url, {
      headers: buildHeaders({}, true),
    });
    if (!response.ok) {
      throw new Error(`No se pudo descargar el dataset (${response.status})`);
    }
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = format === 'csv' ? 'discere_indicadores_anonimizados.csv' : 'discere_bigquery_anonimizado.jsonl';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
  },
};

// Audio / Speech Synthesis Helper (accessible TTS in es-UY / Rioplatense Spanish)
let currentAudioEl = null;

export function stopSpeaking() {
  if (currentAudioEl) {
    try {
      currentAudioEl.pause();
      currentAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function speakWithWebSpeech(text, { rate = 0.96, onEnd, onError } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.(new Error('Tu navegador no soporta lectura en voz alta.'));
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'es-UY';
  utterance.rate = rate;
  utterance.pitch = 1.03;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice =
    voices.find((v) => /es-UY/i.test(v.lang)) ||
    voices.find((v) => /es-AR/i.test(v.lang)) ||
    voices.find((v) => /es-419|es-MX|es-ES/i.test(v.lang)) ||
    voices.find((v) => /^es/i.test(v.lang));
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export async function speakAccessible(text, { rate = 0.96, onStart, onEnd, onError } = {}) {
  if (!text || !text.trim()) return;
  stopSpeaking();
  onStart?.();

  try {
    const res = await api.speakText(text);
    if (res && res.mode === 'audio_base64' && res.audio_base64) {
      const mime = res.mime_type || 'audio/wav';
      const audio = new Audio(`data:${mime};base64,${res.audio_base64}`);
      currentAudioEl = audio;
      audio.onended = () => {
        currentAudioEl = null;
        onEnd?.();
      };
      audio.onerror = () => {
        currentAudioEl = null;
        speakWithWebSpeech(text, { rate, onEnd, onError });
      };
      await audio.play();
      return;
    }
    speakWithWebSpeech(res?.text || text, { rate, onEnd, onError });
  } catch {
    // Seamless browser TTS fallback
    speakWithWebSpeech(text, { rate, onEnd, onError });
  }
}
