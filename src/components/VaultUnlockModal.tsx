import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Fingerprint, Loader2, Lock, ShieldAlert, X } from 'lucide-react';
import { useVaultStore } from '../store/stores/useVaultStore';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';

export const VaultUnlockModal: React.FC = () => {
  const open = useVaultStore((s) => s.unlockModalOpen);
  const reason = useVaultStore((s) => s.unlockPromptReason);
  const biometricEnrolled = useVaultStore((s) => s.biometricEnrolled);
  const lockoutUntil = useVaultStore((s) => s.lockoutUntil);
  const failedAttempts = useVaultStore((s) => s.failedAttempts);
  const closeUnlockModal = useVaultStore((s) => s.closeUnlockModal);
  const unlockWithPin = useVaultStore((s) => s.unlockWithPin);
  const unlockWithBiometric = useVaultStore((s) => s.unlockWithBiometric);

  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useOverlayBackHandler(open, closeUnlockModal);

  useEffect(() => {
    if (!open) return;
    setPin('');
    setError(null);
    setBusy(false);
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  // Live countdown when locked out after 5+ wrong attempts
  useEffect(() => {
    if (!open || lockoutUntil <= Date.now()) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [open, lockoutUntil]);

  if (!open) return null;

  const remainingLockSecs = Math.max(0, Math.ceil((lockoutUntil - nowTs) / 1000));

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || busy || remainingLockSecs > 0) return;
    setBusy(true);
    setError(null);
    try {
      await unlockWithPin(pin);
      setPin('');
    } catch (err) {
      setError((err as Error).message || 'PIN incorreto.');
      setPin('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    } finally {
      setBusy(false);
    }
  };

  const handleBiometric = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await unlockWithBiometric();
    } catch (err) {
      setError((err as Error).message || 'Falha na biometria. Use seu PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="zurea-backdrop-enter zurea-no-print fixed inset-0 z-[9992] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeUnlockModal();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Desbloquear Cofre"
        className="zurea-modal-enter w-full max-w-sm rounded-[var(--ds-radius-sheet)] border p-6 space-y-4 relative"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <button
          type="button"
          onClick={closeUnlockModal}
          aria-label="Fechar"
          className="absolute top-2.5 right-2.5 min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex flex-col items-center text-center gap-2">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Lock size={22} />
          </div>
          <h2 className="text-[16.5px] font-bold text-[var(--text-primary)]">
            Desbloquear Cofre
          </h2>
          <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
            {reason || 'Digite seu PIN/senha do cofre ou use a biometria deste dispositivo.'}
          </p>
        </div>

        {biometricEnrolled && (
          <button
            type="button"
            disabled={busy}
            onClick={handleBiometric}
            className="w-full py-2.5 px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Fingerprint size={17} />}
            Desbloquear com Biometria
          </button>
        )}

        {error && (
          <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-[12px] text-red-500 flex items-start gap-2">
            <ShieldAlert size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handlePinSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="zurea-vault-pin" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
              PIN ou senha do cofre
            </label>
            <div
              className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <input
                id="zurea-vault-pin"
                ref={inputRef}
                type={showPin ? 'text' : 'password'}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Digite seu PIN ou senha"
                autoComplete="current-password"
                disabled={busy || remainingLockSecs > 0}
                className="flex-1 min-w-0 bg-transparent text-[1rem] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
              <button
                type="button"
                onClick={() => setShowPin((s) => !s)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
              >
                {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !pin.trim() || remainingLockSecs > 0}
            className="w-full min-h-[48px] px-4 rounded-[var(--ds-radius-control)] text-[0.9375rem] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              background: biometricEnrolled ? 'var(--bg-subtle)' : 'var(--accent)',
              color: biometricEnrolled
                ? 'var(--text-primary)'
                : 'var(--accent-foreground, #ffffff)',
            }}
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {remainingLockSecs > 0
              ? `Aguarde ${remainingLockSecs}s...`
              : 'Desbloquear com PIN'}
          </button>

          {failedAttempts >= 3 && remainingLockSecs === 0 && (
            <p className="text-[11px] text-center text-[var(--text-muted)]">
              {failedAttempts} tentativas incorretas. Após 5 erros há pausa progressiva.
            </p>
          )}
        </form>
      </div>
    </div>
  );
};
