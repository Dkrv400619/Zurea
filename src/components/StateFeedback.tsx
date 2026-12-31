import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Inbox, RefreshCw, WifiOff, X } from 'lucide-react';
import { AppFailure } from '../core/errors/AppFailure';
import { subscribeGlobalFailures } from '../core/errors/globalErrorHandler';

export type SkeletonVariant = 'home' | 'list' | 'document' | 'table' | 'settings';

export const PageSkeleton: React.FC<{ variant?: SkeletonVariant; message?: string }> = ({
  variant = 'list',
  message = 'Carregando...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={message}
    className="h-full w-full overflow-hidden bg-[var(--bg-canvas)] safe-area-x py-6"
  >
    <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-[var(--ds-radius-control)] bg-[var(--bg-subtle)]" />
        <div className="h-4 w-72 max-w-full rounded-[var(--ds-radius-control)] bg-[var(--bg-subtle)]" />
      </div>

      {variant === 'document' ? (
        <div className="space-y-4 pt-2">
          <div className="h-32 w-full rounded-[var(--ds-radius-card)] bg-[var(--bg-subtle)]" />
          <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-11/12 rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-4/5 rounded bg-[var(--bg-subtle)]" />
        </div>
      ) : variant === 'home' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 rounded-[var(--ds-radius-card)] border p-4 space-y-3"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="h-4 w-1/2 rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-3/4 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : (
        <div
          className="rounded-[var(--ds-radius-card)] border divide-y overflow-hidden"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="p-4 flex items-center justify-between gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="space-y-2 flex-1 min-w-0">
                <div className="h-4 w-2/3 rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-1/3 rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="h-8 w-16 rounded-[var(--ds-radius-control)] bg-[var(--bg-subtle)] shrink-0" />
            </div>
          ))}
        </div>
      )}
      <span className="sr-only">{message}</span>
    </div>
  </div>
);

export const LoadingState: React.FC<{
  message?: string;
  fullScreen?: boolean;
  variant?: SkeletonVariant;
}> = ({ message = 'Carregando...', fullScreen = false, variant = 'home' }) => (
  <div
    className={fullScreen ? 'min-h-[100dvh] h-[100dvh] w-full bg-[var(--bg-canvas)]' : 'h-full w-full min-h-[200px]'}
  >
    <PageSkeleton variant={variant} message={message} />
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
  <div className="h-full w-full min-h-[240px] flex items-center justify-center p-4">
    <div
      className="zurea-modal-enter max-w-sm w-full rounded-[var(--ds-radius-sheet)] border p-6 text-center space-y-4"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="w-12 h-12 mx-auto rounded-[var(--ds-radius-card)] bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
        <AlertCircle size={22} />
      </div>
      <div className="space-y-1.5">
        <h3 className="ds-h3 text-[var(--text-primary)]">{title}</h3>
        <p className="text-[0.875rem] text-[var(--text-secondary)] leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <RefreshCw size={16} />
          {retryLabel}
        </button>
      )}
    </div>
  </div>
);

export const OfflineState: React.FC<{
  title?: string;
  message?: string;
  onRetry?: () => void;
}> = ({
  title = 'Você está sem internet',
  message = 'Suas notas locais continuam disponíveis. Reconecte-se para sincronizar com o servidor.',
  onRetry,
}) => (
  <div className="w-full min-h-[200px] flex items-center justify-center p-4">
    <div
      className="max-w-sm w-full rounded-[var(--ds-radius-card)] border p-6 text-center space-y-3"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div
        className="w-12 h-12 mx-auto rounded-[var(--ds-radius-card)] flex items-center justify-center"
        style={{ background: 'var(--callout-warning-bg)', color: 'var(--callout-warning-border)' }}
      >
        <WifiOff size={22} />
      </div>
      <div className="space-y-1">
        <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-[0.875rem] text-[var(--text-secondary)]">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <RefreshCw size={16} />
          Tentar novamente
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
  icon?: React.ReactNode;
}> = ({ title, description, actionLabel, onAction, icon }) => (
  <div className="zurea-page-enter w-full min-h-[200px] flex flex-col items-center justify-center text-center p-6 gap-3 rounded-[var(--ds-radius-card)] border border-dashed" style={{ borderColor: 'var(--border-strong)' }}>
    <div
      className="w-12 h-12 rounded-[var(--ds-radius-card)] flex items-center justify-center text-[var(--text-muted)]"
      style={{ background: 'var(--bg-subtle)' }}
    >
      {icon ?? <Inbox size={22} />}
    </div>
    <div className="space-y-1 max-w-sm">
      <div className="text-[1rem] font-semibold text-[var(--text-primary)]">{title}</div>
      {description && <p className="text-[0.875rem] text-[var(--text-secondary)]">{description}</p>}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[48px] mt-1 px-5 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer transition-opacity hover:opacity-90"
        style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const SuccessToast: React.FC<{ message: string; onClose?: () => void }> = ({
  message,
  onClose,
}) => (
  <div
    role="status"
    aria-live="polite"
    className="zurea-toast-enter zurea-no-print fixed bottom-[5.25rem] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-[9995] sm:max-w-sm rounded-[var(--ds-radius-card)] border px-4 py-3 flex items-center gap-3"
    style={{
      background: 'var(--bg-elevated)',
      borderColor: 'rgba(16, 185, 129, 0.45)',
      boxShadow: 'var(--shadow-float)',
    }}
  >
    <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
    <span className="text-[0.875rem] font-medium text-[var(--text-primary)] flex-1 min-w-0">
      {message}
    </span>
    {onClose && (
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar aviso"
        className="min-w-[40px] min-h-[40px] -mr-2 rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
      >
        <X size={16} />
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
      className="zurea-toast-enter fixed bottom-[5.25rem] md:bottom-4 right-4 left-4 sm:left-auto z-[9998] sm:max-w-sm rounded-[var(--ds-radius-card)] border px-4 py-3 flex items-start gap-3"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'rgba(239, 68, 68, 0.4)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <div className="p-2 rounded-[var(--ds-radius-control)] bg-red-500/10 text-red-600 dark:text-red-400 shrink-0">
        <AlertCircle size={18} />
      </div>
      <div className="flex-1 min-w-0 text-[0.875rem] text-[var(--text-primary)] space-y-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Atenção</span>
          <span
            className="text-[0.75rem] font-mono px-1.5 py-0.5 rounded text-[var(--text-muted)]"
            style={{ background: 'var(--bg-subtle)' }}
          >
            {activeFailure.code}
          </span>
        </div>
        <div className="text-[var(--text-secondary)] leading-snug">{activeFailure.userMessage}</div>
        <div className="pt-1">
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
            className="min-h-[36px] inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check size={14} className="text-emerald-500" /> Detalhe copiado
              </>
            ) : (
              <>
                <Copy size={14} /> Copiar código
              </>
            )}
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setActiveFailure(null)}
        className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        aria-label="Fechar aviso"
      >
        <X size={18} />
      </button>
    </div>
  );
};
