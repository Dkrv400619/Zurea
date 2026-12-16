import React, { useEffect, useState } from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { AppFailure } from '../core/errors/AppFailure';
import { subscribeGlobalFailures } from '../core/errors/globalErrorHandler';

export const LoadingState: React.FC<{ message?: string; fullScreen?: boolean }> = ({
  message = 'Carregando...',
  fullScreen = false,
}) => (
  <div
    className={`${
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
      className="max-w-sm w-full rounded-2xl border p-5 text-center space-y-3"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="w-10 h-10 mx-auto rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
        <AlertCircle size={20} />
      </div>
      <div className="space-y-1">
        <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-[12.5px] text-[var(--text-secondary)]">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
          style={{ background: 'var(--accent)' }}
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
  <div className="w-full min-h-[180px] flex flex-col items-center justify-center text-center p-6 gap-2.5">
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
        className="mt-1 px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
        style={{ background: 'var(--accent)' }}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const GlobalErrorToast: React.FC = () => {
  const [activeFailure, setActiveFailure] = useState<AppFailure | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    const unsub = subscribeGlobalFailures((failure) => {
      setActiveFailure(failure);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setActiveFailure(null), 6500);
    });
    return () => {
      unsub();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!activeFailure) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-[9998] max-w-sm rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5"
      style={{
        background: 'var(--toolbar-bg)',
        borderColor: 'rgba(239, 68, 68, 0.4)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-[12.5px] text-[var(--text-primary)]">
        <div className="font-semibold">Atenção</div>
        <div className="text-[var(--text-secondary)]">{activeFailure.userMessage}</div>
      </div>
      <button
        type="button"
        onClick={() => setActiveFailure(null)}
        className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        aria-label="Fechar aviso"
      >
        <X size={14} />
      </button>
    </div>
  );
};
