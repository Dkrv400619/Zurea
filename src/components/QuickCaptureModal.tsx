import React, { useEffect, useRef, useState } from 'react';
import { CalendarCheck, CheckSquare, Inbox, Link2, Send, X, Zap } from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../store/stores/useKnowledgeStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';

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

  if (!open) return null;
  return <QuickCaptureModalInner onClose={() => setOpen(false)} />;
};

const QuickCaptureModalInner: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const appendToDailyNote = useKnowledgeStore((s) => s.appendToDailyNote);
  const captureToInboxSpace = useKnowledgeStore((s) => s.captureToInboxSpace);

  const [text, setText] = useState('');
  const [dest, setDest] = useState<CaptureDest>('daily');
  const [asChecklist, setAsChecklist] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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

    const html = buildCaptureHtml(trimmed, asChecklist);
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
            rows={4}
            placeholder={
              asChecklist
                ? 'Uma tarefa por linha...\nRevisar artigo 5º CF\nResponder mensagem'
                : 'Anote uma ideia, tarefa ou cole um link... (Ctrl+Enter para salvar)'
            }
            className="w-full px-3.5 py-2.5 rounded-xl border text-[14px] leading-relaxed bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] resize-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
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
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Link2 size={11} /> Links clicáveis automáticos
              </span>
            </div>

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
