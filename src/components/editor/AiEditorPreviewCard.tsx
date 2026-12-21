import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  Columns2,
  Loader2,
  RotateCcw,
  Settings,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { EditorAiActionDef } from '../../core/ai/aiService';

interface AiEditorPreviewCardProps {
  action: EditorAiActionDef;
  originalText: string;
  generatedText: string;
  isStreaming: boolean;
  error: string | null;
  hasSelection: boolean;
  onStop: () => void;
  onReplace: () => void;
  onInsertBelow: () => void;
  onInsertTop?: () => void;
  onRetry: () => void;
  onDiscard: () => void;
  onOpenSettings: () => void;
}

export const AiEditorPreviewCard: React.FC<AiEditorPreviewCardProps> = ({
  action,
  originalText,
  generatedText,
  isStreaming,
  error,
  hasSelection,
  onStop,
  onReplace,
  onInsertBelow,
  onInsertTop,
  onRetry,
  onDiscard,
  onOpenSettings,
}) => {
  const [showDiff, setShowDiff] = useState(false);

  return (
    <div
      data-zurea-popover="open"
      className="zurea-no-print zurea-popover-enter my-3 rounded-2xl border overflow-hidden shadow-xl"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border-strong))',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          background: 'color-mix(in srgb, var(--accent-soft) 55%, var(--bg-elevated))',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isStreaming ? (
            <Loader2 size={14} className="animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
          ) : (
            <Sparkles size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
          )}
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
            {action.label}
          </span>
          {isStreaming && (
            <span className="text-[11px] text-[var(--text-muted)]">gerando…</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasSelection && originalText.trim() && generatedText.trim() && (
            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                showDiff
                  ? 'text-[var(--accent)] border-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={!showDiff ? { borderColor: 'var(--border-subtle)' } : undefined}
              title="Comparar original com a sugestão da IA"
            >
              <Columns2 size={12} />
              <span>{showDiff ? 'Ver só resultado' : 'Comparar'}</span>
            </button>
          )}
          {isStreaming && (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-red-500/15 text-red-500 hover:bg-red-500/25 cursor-pointer"
            >
              <Square size={10} fill="currentColor" />
              Parar
            </button>
          )}
          <button
            type="button"
            onClick={onDiscard}
            aria-label="Descartar sugestão"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Body: Error OR Diff / Streaming Preview */}
      <div className="p-3.5 max-h-[340px] overflow-y-auto text-[13px] leading-relaxed">
        {error ? (
          <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <p className="text-[12.5px] leading-snug">{error}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Settings size={12} />
                Configurar IA
              </button>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <RotateCcw size={12} />
                Tentar novamente
              </button>
            </div>
          </div>
        ) : showDiff && hasSelection ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="p-2.5 rounded-xl border space-y-1"
              style={{
                background: 'color-mix(in srgb, #ef4444 6%, var(--bg-canvas))',
                borderColor: 'color-mix(in srgb, #ef4444 25%, var(--border-subtle))',
              }}
            >
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-red-500">
                Original
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--text-secondary)] m-0">
                {originalText}
              </pre>
            </div>
            <div
              className="p-2.5 rounded-xl border space-y-1"
              style={{
                background: 'color-mix(in srgb, #10b981 6%, var(--bg-canvas))',
                borderColor: 'color-mix(in srgb, #10b981 28%, var(--border-subtle))',
              }}
            >
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-500">
                Sugestão da IA
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--text-primary)] m-0">
                {generatedText}
              </pre>
            </div>
          </div>
        ) : (
          <div
            className="p-3 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {generatedText ? (
              <pre className="whitespace-pre-wrap font-sans text-[13px] text-[var(--text-primary)] m-0">
                {generatedText}
                {isStreaming && (
                  <span
                    className="inline-block w-2 h-3.5 ml-0.5 align-middle animate-pulse rounded-xs"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
              </pre>
            ) : (
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)] py-2">
                <Loader2 size={14} className="animate-spin" style={{ color: 'var(--accent)' }} />
                <span>Conectando ao Gemini e preparando resposta…</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Action Buttons (never overwrites without confirmation) */}
      {!error && (
        <div
          className="px-3.5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {hasSelection && (
              <button
                type="button"
                disabled={isStreaming || !generatedText.trim()}
                onClick={onReplace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50 transition-opacity"
                style={{ background: 'var(--accent)' }}
              >
                <Check size={13} />
                Substituir
              </button>
            )}
            {action.preferTopInsert && onInsertTop && (
              <button
                type="button"
                disabled={isStreaming || !generatedText.trim()}
                onClick={onInsertTop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50 transition-opacity"
                style={{ background: 'var(--accent)' }}
              >
                <ArrowUpToLine size={13} />
                Inserir no topo
              </button>
            )}
            <button
              type="button"
              disabled={isStreaming || !generatedText.trim()}
              onClick={onInsertBelow}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                !hasSelection && !action.preferTopInsert
                  ? 'text-white'
                  : 'border text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={
                !hasSelection && !action.preferTopInsert
                  ? { background: 'var(--accent)' }
                  : { background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }
              }
            >
              <ArrowDownToLine size={13} />
              Inserir abaixo
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isStreaming}
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <RotateCcw size={12} />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={onDiscard}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <X size={12} />
              Descartar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
