import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircleHeart, Send, Volume2, VolumeX } from 'lucide-react';
import { api, speakAccessible, stopSpeaking } from '../services/api';

const DEFAULT_SUGGESTIONS_A = [
  '¿Me das una pista para el final?',
  '¿Qué otra palabra puedo usar?',
  '¿Cómo puedo describir mejor el lugar?',
  '¿Qué signo de puntuación me conviene revisar?',
];

const DEFAULT_SUGGESTIONS_B = [
  '¿Cómo practico las palabras difíciles?',
  '¿Dónde tengo que hacer pausas al leer?',
  '¿Me das un truco para leer más tranquilo/a?',
];

export default function SocraticChat({
  submissionId,
  tipoHistoria = 'A',
  initialMessages = [],
  socraticQuestions = [],
  onMessagesUpdated,
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [speakingId, setSpeakingId] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    setMessages(initialMessages || []);
  }, [submissionId, initialMessages]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => () => stopSpeaking(), []);

  const suggestions =
    tipoHistoria === 'B' ? DEFAULT_SUGGESTIONS_B : DEFAULT_SUGGESTIONS_A;

  const handleSend = async (textToSend) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending || !submissionId) return;

    setError('');
    setInput('');
    setSending(true);

    // Optimistic student message
    const tempId = `temp-${Date.now()}`;
    const optimistic = [
      ...messages,
      { id: tempId, role: 'user', content: clean, created_at: new Date().toISOString() },
    ];
    setMessages(optimistic);

    try {
      const res = await api.sendSocraticChat(submissionId, clean);
      const updated = Array.isArray(res.chat_messages)
        ? res.chat_messages
        : [
            ...optimistic,
            {
              id: `reply-${Date.now()}`,
              role: 'assistant',
              content: res.reply,
              created_at: new Date().toISOString(),
            },
          ];
      setMessages(updated);
      onMessagesUpdated?.(updated);
    } catch (err) {
      setError(err.message || 'No pudimos enviar tu mensaje ahora. Probá de nuevo.');
      setMessages(messages);
    } finally {
      setSending(false);
    }
  };

  const toggleSpeak = (msgKey, content) => {
    if (speakingId === msgKey) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    speakAccessible(content, {
      onStart: () => setSpeakingId(msgKey),
      onEnd: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    });
  };

  return (
    <section className="socratic-chat-box" aria-label="Chat Socrático con tu Copiloto">
      <div className="socratic-chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <MessageCircleHeart size={24} aria-hidden="true" />
          <div>
            <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 900 }}>
              {tipoHistoria === 'A'
                ? 'Seguir charlando sobre mi cuento'
                : 'Charlar con mi Copiloto sobre mi lectura'}
            </h3>
            <span style={{ fontSize: '0.84rem', opacity: 0.92 }}>
              Te doy pistas y preguntas para que tus ideas brillen (¡sin escribirlo por vos!)
            </span>
          </div>
        </div>
      </div>

      <div className="chat-messages-list" ref={listRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-msg assistant">
            <p style={{ margin: 0 }}>
              ¡Hola! Ya leí tu trabajo con mucha atención. Podés elegir una pregunta de abajo o
              escribirme lo que quieras mejorar.
            </p>
            {socraticQuestions.length > 0 && (
              <p style={{ margin: '8px 0 0', fontWeight: 700, color: '#0369a1' }}>
                Por ejemplo: “{socraticQuestions[0]}”
              </p>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const key = msg.id ?? `msg-${idx}`;
            const isAssistant = msg.role === 'assistant';
            const isSpeaking = speakingId === key;
            return (
              <div key={key} className={`chat-msg ${isAssistant ? 'assistant' : 'user'}`}>
                <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                {isAssistant && (
                  <div style={{ marginTop: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => toggleSpeak(key, msg.content)}
                      aria-label={isSpeaking ? 'Detener lectura' : 'Escuchar respuesta en voz alta'}
                    >
                      {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      {isSpeaking ? 'Detener' : '🔊 Escuchar'}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {sending && (
          <div className="chat-msg assistant" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Loader2 size={16} className="spinner" />
            <span>Pensando una buena pista para vos...</span>
          </div>
        )}
      </div>

      {/* Quick Click Suggestions */}
      <div className="chat-suggestions" aria-label="Preguntas sugeridas rápidas">
        {suggestions.map((q) => (
          <button
            key={q}
            type="button"
            className="suggestion-chip"
            disabled={sending}
            onClick={() => handleSend(q)}
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ padding: '8px 18px 0' }}>
          <div className="alert-banner error" style={{ marginBottom: 0 }}>
            {error}
          </div>
        </div>
      )}

      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <label htmlFor={`socratic-input-${submissionId}`} className="sr-only">
          Escribí tu pregunta para el copiloto
        </label>
        <input
          id={`socratic-input-${submissionId}`}
          type="text"
          className="form-control"
          maxLength={1000}
          placeholder="Escribí tu pregunta o idea aquí..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          style={{ fontSize: '1rem', borderRadius: '999px', paddingLeft: '18px' }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={sending || !input.trim()}
          style={{ borderRadius: '999px', padding: '10px 22px' }}
        >
          <Send size={16} aria-hidden="true" />
          Enviar
        </button>
      </form>
    </section>
  );
}
