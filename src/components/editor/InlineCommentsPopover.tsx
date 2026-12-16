import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy, RotateCcw, Trash2, X } from 'lucide-react';
import { InlineCommentThread } from '../../types/workspace';

interface InlineCommentsPopoverProps {
  threads: InlineCommentThread[];
  pendingQuote: string | null;
  activeThreadId: string | null;
  top?: number;
  left?: number;
  onClose: () => void;
  onCreateThread: (quote: string, text: string) => void;
  onAddReply: (threadId: string, text: string) => void;
  onToggleResolve: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'agora mesmo';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `há ${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `há ${hr} h`;
  const days = Math.floor(hr / 24);
  return `há ${days} d`;
}

export const InlineCommentsPopover: React.FC<InlineCommentsPopoverProps> = ({
  threads,
  pendingQuote,
  activeThreadId,
  top,
  left,
  onClose,
  onCreateThread,
  onAddReply,
  onToggleResolve,
  onDeleteThread,
}) => {
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [newText, setNewText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const newInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingQuote) {
      setTab('open');
      setTimeout(() => newInputRef.current?.focus(), 30);
    }
  }, [pendingQuote]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const openThreads = threads.filter((t) => !t.resolved);
  const resolvedThreads = threads.filter((t) => t.resolved);
  const visibleThreads = tab === 'open' ? openThreads : resolvedThreads;

  const clampedTop = Math.max(16, Math.min(top ?? 90, window.innerHeight - 480));
  const clampedLeft = Math.max(16, Math.min(left ?? window.innerWidth - 440, window.innerWidth - 430));

  const handleCopyLink = (threadId: string) => {
    const url = `${window.location.origin}${window.location.pathname}#comment-${threadId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(threadId);
    setTimeout(() => setCopiedId((c) => (c === threadId ? null : c)), 1400);
  };

  const submitNew = () => {
    if (!pendingQuote || !newText.trim()) return;
    onCreateThread(pendingQuote, newText.trim());
    setNewText('');
  };

  const submitReply = (threadId: string) => {
    const txt = (replyDrafts[threadId] || '').trim();
    if (!txt) return;
    onAddReply(threadId, txt);
    setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
  };

  return (
    <div
      ref={panelRef}
      className="fixed z-[9999] w-[410px] max-w-[calc(100vw-32px)] rounded-2xl border overflow-hidden flex flex-col max-h-[75vh]"
      style={{
        top: clampedTop,
        left: clampedLeft,
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
        boxShadow: 'var(--shadow-float)',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Tabs Header */}
      <div
        className="flex items-center justify-between px-4 pt-2.5 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              tab === 'open'
                ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>Abertos</span>
            <span
              className="px-1.5 py-0.2 rounded-full text-[11px]"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {openThreads.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('resolved')}
            className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              tab === 'resolved'
                ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>Resolvidos</span>
            <span
              className="px-1.5 py-0.2 rounded-full text-[11px]"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {resolvedThreads.length}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Fechar comentários"
          className="p-1 mb-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Body */}
      <div className="overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
        {/* New Comment Composer */}
        {pendingQuote && tab === 'open' && (
          <div className="p-3.5 space-y-2.5" style={{ background: 'var(--bg-subtle)' }}>
            <div className="text-[12.5px] leading-snug">
              <span
                className="px-1.5 py-0.5 rounded font-medium"
                style={{ background: 'rgba(245, 158, 11, 0.25)', color: 'var(--text-primary)' }}
              >
                {pendingQuote}
              </span>
            </div>
            <div
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <input
                ref={newInputRef}
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submitNew();
                  }
                }}
                placeholder="Escreva um comentário..."
                className="flex-1 bg-transparent outline-none text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <button
                type="button"
                onClick={submitNew}
                disabled={!newText.trim()}
                title="Enviar comentário"
                className="w-7 h-7 rounded-full flex items-center justify-center text-white disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
                style={{ background: 'var(--accent)' }}
              >
                <ArrowUp size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Threads list */}
        {visibleThreads.length === 0 && !pendingQuote ? (
          <div className="p-8 text-center text-[13px] text-[var(--text-muted)]">
            {tab === 'open'
              ? 'Nenhum comentário aberto neste documento. Selecione um texto ou clique em ⋮⋮ → Comentar.'
              : 'Nenhum comentário resolvido.'}
          </div>
        ) : (
          visibleThreads.map((thread) => (
            <div
              key={thread.id}
              className="p-3.5 space-y-3"
              style={{
                background: activeThreadId === thread.id ? 'var(--bg-subtle)' : 'transparent',
              }}
            >
              {/* Quote + Actions */}
              <div className="flex items-start justify-between gap-2">
                <div className="text-[12.5px] leading-snug flex-1 min-w-0">
                  <span
                    className="px-1.5 py-0.5 rounded font-medium break-words"
                    style={{ background: 'rgba(245, 158, 11, 0.25)', color: 'var(--text-primary)' }}
                  >
                    {thread.quote}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(thread.id)}
                    className="px-2 py-1 rounded-md border text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer inline-flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {copiedId === thread.id ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedId === thread.id ? 'Copiado' : 'Copiar link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleResolve(thread.id)}
                    className="px-2 py-1 rounded-md border text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer inline-flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {thread.resolved ? <RotateCcw size={11} /> : null}
                    <span>{thread.resolved ? 'Reabrir' : 'Resolver'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThread(thread.id)}
                    title="Excluir thread"
                    className="p-1 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              {/* Replies */}
              <div className="space-y-2.5">
                {thread.replies.map((rep) => (
                  <div key={rep.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                        style={{ background: 'rgba(236, 72, 153, 0.16)', color: '#be185d' }}
                      >
                        {rep.initials}
                      </span>
                      <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                        {rep.author}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatRelativeTime(rep.createdAt)}
                      </span>
                    </div>
                    <div className="pl-8 text-[13px] text-[var(--text-primary)] whitespace-pre-wrap">
                      {rep.text}
                    </div>
                  </div>
                ))}
              </div>

              {/* Reply Input */}
              <div
                className="flex items-center gap-2 pt-2 border-t"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                  style={{ background: 'rgba(236, 72, 153, 0.16)', color: '#be185d' }}
                >
                  DK
                </span>
                <input
                  type="text"
                  value={replyDrafts[thread.id] || ''}
                  onChange={(e) =>
                    setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitReply(thread.id);
                    }
                  }}
                  placeholder="Escreva um comentário..."
                  className="flex-1 bg-transparent outline-none text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => submitReply(thread.id)}
                  disabled={!(replyDrafts[thread.id] || '').trim()}
                  title="Enviar resposta"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white disabled:opacity-35 cursor-pointer shrink-0"
                  style={{ background: 'var(--accent)' }}
                >
                  <ArrowUp size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
