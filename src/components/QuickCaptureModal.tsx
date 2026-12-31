import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  Camera,
  CheckSquare,
  FileAudio,
  Inbox,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import {
  createVoiceDictation,
  extractTextFromImage,
  isVoiceDictationSupported,
  structureCaptureWithAi,
  VoiceDictationController,
} from '../core/capture/smartCapture';
import { isAiConfigured, loadAiConfig } from '../core/ai/aiClient';
import {
  audioToStructuredNoteWithAi,
  imageToFormattedMarkdownWithAi,
} from '../core/ai/multimodalService';
import { richAiMarkdownToHtml } from '../core/ai/aiService';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';

type CaptureDest = 'daily' | 'inbox';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function linkifyHtml(escaped: string): string {
  return escaped.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noreferrer">$1</a>'
  );
}

function buildCaptureHtml(rawText: string, asChecklist: boolean): string {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return '';

  if (asChecklist) {
    const items = lines
      .map((line) => {
        const clean = line.replace(/^[-*]\s*(\[[ xX]\]\s*)?/, '');
        return `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${linkifyHtml(escapeHtml(clean))}</p></div></li>`;
      })
      .join('');
    return `<ul data-type="taskList">${items}</ul>`;
  }

  return lines
    .map((line) => `<p>${linkifyHtml(escapeHtml(line))}</p>`)
    .join('');
}

export const QuickCaptureModal: React.FC = () => {
  const open = useNavigationStore((s) => s.quickCaptureOpen);
  const setOpen = useNavigationStore((s) => s.setQuickCaptureOpen);
  const [prefill, setPrefill] = useState<{ text: string; dest: CaptureDest } | null>(null);

  useOverlayBackHandler(open, () => {
    setPrefill(null);
    setOpen(false);
  });

  useEffect(() => {
    const onOpenWithText = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string; dest?: CaptureDest }>).detail;
      if (detail?.text) {
        setPrefill({ text: detail.text, dest: detail.dest ?? 'inbox' });
      }
      setOpen(true);
    };
    window.addEventListener('zurea:open-quick-capture', onOpenWithText);
    return () => window.removeEventListener('zurea:open-quick-capture', onOpenWithText);
  }, [setOpen]);

  if (!open) return null;
  return (
    <QuickCaptureModalInner
      initialText={prefill?.text ?? ''}
      initialDest={prefill?.dest ?? 'daily'}
      onClose={() => {
        setPrefill(null);
        setOpen(false);
      }}
    />
  );
};

const QuickCaptureModalInner: React.FC<{
  initialText: string;
  initialDest: CaptureDest;
  onClose: () => void;
}> = ({ initialText, initialDest, onClose }) => {
  const appendToDailyNote = useKnowledgeStore((s) => s.appendToDailyNote);
  const captureToInboxSpace = useKnowledgeStore((s) => s.captureToInboxSpace);

  const [text, setText] = useState(initialText);
  const [dest, setDest] = useState<CaptureDest>(initialDest);
  const [asChecklist, setAsChecklist] = useState(false);
  const [recording, setRecording] = useState(false);
  const [interimVoice, setInterimVoice] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [audioAiLoading, setAudioAiLoading] = useState(false);
  const [audioRecording, setAudioRecording] = useState(false);
  const [aiStructuring, setAiStructuring] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceRef = useRef<VoiceDictationController | null>(null);

  const voiceSupported = isVoiceDictationSupported();
  const aiCfg = loadAiConfig();
  const aiReady = isAiConfigured(aiCfg);
  const geminiReady = aiCfg.provider === 'gemini' && aiReady;

  useEffect(() => {
    return () => {
      voiceRef.current?.stop();
      voiceRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const toggleVoice = () => {
    setCaptureError(null);
    if (recording) {
      voiceRef.current?.stop();
      voiceRef.current = null;
      setRecording(false);
      setInterimVoice('');
      return;
    }
    const ctrl = createVoiceDictation({
      onFinalText: (chunk) => {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${chunk}` : chunk));
      },
      onInterimText: (interim) => setInterimVoice(interim),
      onError: (msg) => {
        setCaptureError(msg);
        setRecording(false);
      },
      onEnd: () => {
        setRecording(false);
        setInterimVoice('');
      },
    });
    if (!ctrl) {
      setCaptureError('Ditado por voz não suportado neste navegador/dispositivo.');
      return;
    }
    voiceRef.current = ctrl;
    setRecording(true);
    ctrl.start();
  };

  const handleOcrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCaptureError(null);
    setOcrLoading(true);
    try {
      const extracted = geminiReady
        ? await imageToFormattedMarkdownWithAi(file, file.type)
        : await extractTextFromImage(file);
      setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${extracted}` : extracted));
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Falha ao extrair texto da imagem.');
    } finally {
      setOcrLoading(false);
    }
  };

  const processAudioBlobWithAi = async (blob: Blob, mimeType?: string) => {
    setCaptureError(null);
    setAudioAiLoading(true);
    try {
      const structured = await audioToStructuredNoteWithAi(blob, mimeType || blob.type);
      setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${structured}` : structured));
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Falha ao processar áudio com IA.');
    } finally {
      setAudioAiLoading(false);
    }
  };

  const handleAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processAudioBlobWithAi(file, file.type);
  };

  const toggleAudioRecordToAi = async () => {
    setCaptureError(null);
    if (audioRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setAudioRecording(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      audioInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = mr.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        audioChunksRef.current = [];
        if (blob.size > 0) {
          void processAudioBlobWithAi(blob, mime);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setAudioRecording(true);
    } catch {
      setCaptureError('Permissão de microfone negada. Você também pode anexar um arquivo de áudio.');
    }
  };

  const handleStructureWithAi = async () => {
    if (!text.trim() || aiStructuring) return;
    setCaptureError(null);
    setAiStructuring(true);
    try {
      const structured = await structureCaptureWithAi(text.trim());
      setText(structured);
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Falha ao estruturar com IA.');
    } finally {
      setAiStructuring(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = (chosenDest: CaptureDest = dest) => {
    const trimmed = text.trim();
    if (!trimmed) {
      onClose();
      return;
    }

    const looksLikeMarkdown = /^(#{1,3}\s|\|.*\|)|- \[ \]/m.test(trimmed);
    const html = !asChecklist && looksLikeMarkdown
      ? richAiMarkdownToHtml(trimmed)
      : buildCaptureHtml(trimmed, asChecklist);
    if (chosenDest === 'daily') {
      const timeLabel = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const preferredSpaceId = useWorkspaceSyncStore.getState().settings?.dailyNotesSpaceId;
      const stampedBlock = asChecklist
        ? html
        : `<p><strong>${timeLabel}</strong> — ${html.replace(/^<p>/, '').replace(/<\/p>$/, '')}</p>`;
      appendToDailyNote(stampedBlock, undefined, preferredSpaceId);
    } else {
      const firstLine = trimmed.split('\n')[0].replace(/^https?:\/\//, '').slice(0, 72);
      captureToInboxSpace(firstLine, html);
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border overflow-hidden shadow-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-0"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Zap size={15} style={{ color: 'var(--accent)' }} />
            <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Captura Rápida
            </span>
            <kbd className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] font-mono">
              Alt+Shift+N
            </kbd>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar captura rápida"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Destination 1-tap pills */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDest('daily')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12.5px] font-medium transition-colors cursor-pointer ${
                dest === 'daily'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-active)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={dest === 'daily' ? undefined : { borderColor: 'var(--border-subtle)' }}
            >
              <CalendarCheck size={14} />
              Anexar à Nota de Hoje
            </button>
            <button
              type="button"
              onClick={() => setDest('inbox')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12.5px] font-medium transition-colors cursor-pointer ${
                dest === 'inbox'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-active)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={dest === 'inbox' ? undefined : { borderColor: 'var(--border-subtle)' }}
            >
              <Inbox size={14} />
              Nova nota na Inbox
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSave();
              }
            }}
            rows={5}
            placeholder={
              asChecklist
                ? 'Uma tarefa por linha...\nRevisar artigo 5º CF\nResponder mensagem'
                : 'Anote uma ideia, dite por voz, fotografe um caderno ou cole um link... (Ctrl+Enter para salvar)'
            }
            className="w-full px-3.5 py-2.5 rounded-xl border text-[14px] leading-relaxed bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] resize-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />

          {interimVoice && (
            <div className="px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-[12px] italic text-[var(--text-secondary)]">
              🎙️ Ouvindo: "{interimVoice}..."
            </div>
          )}

          {captureError && (
            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-[12px] text-red-600 dark:text-red-400">
              {captureError}
            </div>
          )}

          {/* Smart Capture Tools: Voice + Audio AI + Camera OCR + AI Structure */}
          <input
            ref={ocrInputRef}
            type="file"
            accept="image/*"
            onChange={handleOcrFile}
            className="hidden"
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            onChange={handleAudioFile}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {geminiReady && (
              <>
                <button
                  type="button"
                  disabled={audioAiLoading}
                  onClick={() => void toggleAudioRecordToAi()}
                  title="Gravar áudio e enviar ao Gemini para gerar nota estruturada com tarefas"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors disabled:opacity-60 ${
                    audioRecording
                      ? 'border-red-500 bg-red-500/15 text-red-600 dark:text-red-400'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  style={audioRecording ? undefined : { borderColor: 'var(--border-strong)' }}
                >
                  {audioAiLoading ? (
                    <Loader2 size={13} className="animate-spin" style={{ color: 'var(--accent)' }} />
                  ) : audioRecording ? (
                    <Square size={11} fill="currentColor" />
                  ) : (
                    <Mic size={13} style={{ color: 'var(--accent)' }} />
                  )}
                  {audioAiLoading
                    ? 'Processando áudio…'
                    : audioRecording
                      ? 'Parar e estruturar'
                      : 'Áudio → IA'}
                </button>
                <button
                  type="button"
                  disabled={audioAiLoading || audioRecording}
                  onClick={() => audioInputRef.current?.click()}
                  title="Enviar arquivo de áudio (.mp3, .m4a, .wav, .ogg) para nota estruturada"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-60"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <FileAudio size={13} />
                  Arquivo áudio
                </button>
              </>
            )}
            {voiceSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors ${
                  recording
                    ? 'border-red-500 bg-red-500/15 text-red-600 dark:text-red-400'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={recording ? undefined : { borderColor: 'var(--border-subtle)' }}
              >
                {recording ? <MicOff size={13} className="animate-pulse" /> : <Mic size={13} />}
                {recording ? 'Parar voz' : 'Ditar (Voz)'}
              </button>
            )}

            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => ocrInputRef.current?.click()}
              title="Extrair texto de foto, caderno, quadro ou print (OCR)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {ocrLoading ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
              {ocrLoading ? 'Lendo foto...' : 'Foto / OCR'}
            </button>

            <button
              type="button"
              disabled={!text.trim() || aiStructuring || !aiReady}
              onClick={() => void handleStructureWithAi()}
              title={
                aiReady
                  ? 'Organizar texto capturado em tópicos limpos com IA'
                  : 'Configure uma IA em Configurações → Inteligência IA para estruturar automaticamente'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {aiStructuring ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Sparkles size={13} style={{ color: 'var(--accent)' }} />
              )}
              {aiStructuring ? 'Estruturando...' : 'Estruturar IA'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAsChecklist((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors ${
                asChecklist
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-active)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={asChecklist ? undefined : { borderColor: 'var(--border-subtle)' }}
            >
              <CheckSquare size={13} />
              Checklist
            </button>

            <button
              type="button"
              onClick={() => handleSave()}
              disabled={!text.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white cursor-pointer disabled:opacity-45"
              style={{ background: 'var(--accent)' }}
            >
              <Send size={13} />
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
