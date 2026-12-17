import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { AppFailure } from '../core/errors/AppFailure';
import { subscribeGlobalFailures } from '../core/errors/globalErrorHandler';

export const LoadingState: React.FC<{ message?: string; fullScreen?: boolean }> = ({
  message = 'Carregando...',
  fullScreen = false,
}) => (
  <div
    className={`zurea-backdrop-enter ${
      fullScreen ? 'h-screen w-screen' : 'h-full w-full min-h-[200px]'
    } flex flex-col items-center justify-center gap-3 p-6 bg-[var(--bg-canvas)] text-[var(--text-secondary)]`}
  >
    <Loader2 size={24} className="animate-spin" style={{ color: 'var(--accent)' }} />
    <span className="text-[13.5px] font-medium">{message}</span>
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}> = ({
  title = 'Não foi possível carregar',
  message,
  onRetry,
  retryLabel = 'Tentar novamente',
}) => (
  <div className="h-full w-full min-h-[220px] flex items-center justify-center p-6">
    <div
      className="zurea-modal-enter max-w-sm w-full rounded-2xl border p-5 text-center space-y-3"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <div className="w-10 h-10 mx-auto rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
        <AlertCircle size={20} />
      </div>
      <div className="space-y-1">
        <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <RefreshCw size={13} />
          {retryLabel}
        </button>
      )}
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="zurea-page-enter w-full min-h-[180px] flex flex-col items-center justify-center text-center p-6 gap-2.5">
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--text-muted)]"
      style={{ background: 'var(--bg-subtle)' }}
    >
      <Inbox size={20} />
    </div>
    <div className="space-y-1 max-w-xs">
      <div className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</div>
      {description && <div className="text-[12.5px] text-[var(--text-secondary)]">{description}</div>}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-1 px-3.5 py-1.5 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
        style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const GlobalErrorToast: React.FC = () => {
  const [activeFailure, setActiveFailure] = useState<AppFailure | null>(null);
  const [copied, setCopied] = useState(false);
  const hoveredRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const scheduleDismiss = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (!hoveredRef.current) {
        setActiveFailure(null);
      }
    }, 6500);
  };

  useEffect(() => {
    const unsub = subscribeGlobalFailures((failure) => {
      setActiveFailure(failure);
      setCopied(false);
      scheduleDismiss();
    });
    return () => {
      unsub();
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!activeFailure) return null;

  return (
    <div
      role="alert"
      onMouseEnter={() => {
        hoveredRef.current = true;
        if (timerRef.current) window.clearTimeout(timerRef.current);
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
        scheduleDismiss();
      }}
      className="zurea-toast-enter fixed bottom-[4.75rem] md:bottom-4 right-4 left-4 sm:left-auto z-[9998] sm:max-w-sm rounded-2xl border px-3.5 py-3 flex items-start gap-2.5 backdrop-blur-md"
      style={{
        background: 'color-mix(in srgb, var(--toolbar-bg) 94%, transparent)',
        borderColor: 'rgba(239, 68, 68, 0.35)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <div className="p-1.5 rounded-lg bg-red-500/12 text-red-500 shrink-0 mt-0.5">
        <AlertCircle size={15} />
      </div>
      <div className="flex-1 min-w-0 text-[12.5px] text-[var(--text-primary)] space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold">Atenção</span>
          <span
            className="text-[10px] font-mono px-1.5 py-0.5 rounded-md text-[var(--text-muted)]"
            style={{ background: 'var(--bg-subtle)' }}
          >
            {activeFailure.code}
          </span>
        </div>
        <div className="text-[var(--text-secondary)] leading-snug">{activeFailure.userMessage}</div>
        <div className="pt-0.5">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard?.writeText(
                  `[${activeFailure.code}] ${activeFailure.userMessage} — ${activeFailure.technicalMessage}`
                );
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                // ignore
              }
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check size={11} className="text-emerald-500" /> Detalhe copiado
              </>
            ) : (
              <>
                <Copy size={11} /> Copiar código
              </>
            )}
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setActiveFailure(null)}
        className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        aria-label="Fechar aviso"
      >
        <X size={14} />
      </button>
    </div>
  );
};
