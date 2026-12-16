import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, HelpCircle } from 'lucide-react';

export interface AlertOptions {
  title: string;
  message: string;
  variant?: 'info' | 'success' | 'error';
  buttonLabel?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface PromptOptions {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface SelectOptionItem {
  value: string;
  label: string;
  subtitle?: string;
}

export interface SelectModalOptions {
  title: string;
  message?: string;
  options: SelectOptionItem[];
}

type ActiveDialog =
  | { type: 'alert'; options: AlertOptions; resolve: () => void }
  | { type: 'confirm'; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { type: 'prompt'; options: PromptOptions; resolve: (val: string | null) => void }
  | { type: 'select'; options: SelectModalOptions; resolve: (val: string | null) => void };

interface DialogContextValue {
  showAlert: (options: AlertOptions) => Promise<void>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  showPrompt: (options: PromptOptions) => Promise<string | null>;
  showSelect: (options: SelectModalOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [inputValue, setInputValue] = useState('');

  const showAlert = useCallback((options: AlertOptions) => {
    return new Promise<void>((resolve) => {
      setDialog({ type: 'alert', options, resolve });
    });
  }, []);

  const showConfirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ type: 'confirm', options, resolve });
    });
  }, []);

  const showPrompt = useCallback((options: PromptOptions) => {
    setInputValue(options.defaultValue ?? '');
    return new Promise<string | null>((resolve) => {
      setDialog({ type: 'prompt', options, resolve });
    });
  }, []);

  const showSelect = useCallback((options: SelectModalOptions) => {
    return new Promise<string | null>((resolve) => {
      setDialog({ type: 'select', options, resolve });
    });
  }, []);

  const closeCancel = useCallback(() => {
    setDialog((curr) => {
      if (!curr) return null;
      if (curr.type === 'alert') curr.resolve();
      else if (curr.type === 'confirm') curr.resolve(false);
      else curr.resolve(null);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, closeCancel]);

  return (
    <DialogContext.Provider value={{ showAlert, showConfirm, showPrompt, showSelect }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          onMouseDown={closeCancel}
        >
          <div
            className="w-full max-w-md rounded-2xl border overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            style={{
              background: 'var(--toolbar-bg)',
              borderColor: 'var(--toolbar-border)',
              boxShadow: 'var(--shadow-float)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {dialog.type === 'alert' && dialog.options.variant === 'success' && (
                  <span className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-500">
                    <CheckCircle2 size={18} />
                  </span>
                )}
                {dialog.type === 'alert' && dialog.options.variant === 'error' && (
                  <span className="p-1.5 rounded-lg bg-red-500/15 text-red-500">
                    <AlertTriangle size={18} />
                  </span>
                )}
                {dialog.type === 'alert' &&
                  (!dialog.options.variant || dialog.options.variant === 'info') && (
                    <span className="p-1.5 rounded-lg bg-amber-500/15 text-[var(--accent)]">
                      <Info size={18} />
                    </span>
                  )}
                {dialog.type === 'confirm' && (
                  <span
                    className={`p-1.5 rounded-lg ${
                      dialog.options.danger
                        ? 'bg-red-500/15 text-red-500'
                        : 'bg-amber-500/15 text-[var(--accent)]'
                    }`}
                  >
                    {dialog.options.danger ? <AlertTriangle size={18} /> : <HelpCircle size={18} />}
                  </span>
                )}
                <h3 className="text-[15.5px] font-semibold text-[var(--text-primary)] leading-snug">
                  {dialog.options.title}
                </h3>
              </div>

              <button
                onClick={closeCancel}
                className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 pb-5">
              {dialog.type === 'alert' && (
                <>
                  <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {dialog.options.message}
                  </p>
                  <div className="mt-5 flex justify-end">
                    <button
                      autoFocus
                      onClick={() => {
                        const r = dialog.resolve;
                        setDialog(null);
                        r();
                      }}
                      className="px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      {dialog.options.buttonLabel ?? 'OK'}
                    </button>
                  </div>
                </>
              )}

              {dialog.type === 'confirm' && (
                <>
                  <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {dialog.options.message}
                  </p>
                  <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                      onClick={closeCancel}
                      className="px-3.5 py-2 rounded-lg text-[13px] border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {dialog.options.cancelLabel ?? 'Cancelar'}
                    </button>
                    <button
                      autoFocus
                      onClick={() => {
                        const r = dialog.resolve;
                        setDialog(null);
                        r(true);
                      }}
                      className={`px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer ${
                        dialog.options.danger ? 'bg-red-600 hover:bg-red-700' : ''
                      }`}
                      style={dialog.options.danger ? undefined : { background: 'var(--accent)' }}
                    >
                      {dialog.options.confirmLabel ?? (dialog.options.danger ? 'Excluir' : 'Confirmar')}
                    </button>
                  </div>
                </>
              )}

              {dialog.type === 'prompt' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const r = dialog.resolve;
                    const val = inputValue;
                    setDialog(null);
                    r(val);
                  }}
                >
                  {dialog.options.message && (
                    <p className="text-[13px] text-[var(--text-secondary)] mb-3">
                      {dialog.options.message}
                    </p>
                  )}
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={dialog.options.placeholder}
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full px-3 py-2 text-[13.5px] rounded-lg border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={closeCancel}
                      className="px-3.5 py-2 rounded-lg text-[13px] border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {dialog.options.cancelLabel ?? 'Cancelar'}
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      {dialog.options.confirmLabel ?? 'Confirmar'}
                    </button>
                  </div>
                </form>
              )}

              {dialog.type === 'select' && (
                <div className="space-y-2">
                  {dialog.options.message && (
                    <p className="text-[13px] text-[var(--text-secondary)] mb-2">
                      {dialog.options.message}
                    </p>
                  )}
                  <div className="max-h-64 overflow-y-auto space-y-1">
                    {dialog.options.options.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => {
                          const r = dialog.resolve;
                          setDialog(null);
                          r(opt.value);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-left hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                          {opt.label}
                        </span>
                        {opt.subtitle && (
                          <span className="text-[11.5px] text-[var(--text-muted)] shrink-0">
                            {opt.subtitle}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={closeCancel}
                      className="px-3.5 py-1.5 rounded-lg text-[12.5px] border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider');
  return ctx;
}
