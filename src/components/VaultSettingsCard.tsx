import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useVaultStore } from '../store/stores/useVaultStore';
import { CardHelpTip } from './CardHelpTip';
import { useAuth } from '../store/AuthContext';
import { isPlatformAuthenticatorAvailable } from '../core/security/vaultCrypto';

export const VaultSettingsCard: React.FC = () => {
  const vaultConfig = useWorkspaceSyncStore((s) => s.settings?.vaultConfig);
  const isUnlocked = useVaultStore((s) => s.isUnlocked);
  const biometricEnrolled = useVaultStore((s) => s.biometricEnrolled);
  const activateVault = useVaultStore((s) => s.activateVault);
  const lockVault = useVaultStore((s) => s.lockVault);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);
  const changeVaultPin = useVaultStore((s) => s.changeVaultPin);
  const disableVault = useVaultStore((s) => s.disableVault);
  const enableBiometricOnDevice = useVaultStore((s) => s.enableBiometricOnDevice);
  const disableBiometricOnDevice = useVaultStore((s) => s.disableBiometricOnDevice);
  const updateVaultPolicy = useVaultStore((s) => s.updateVaultPolicy);
  const { user } = useAuth();

  const [mode, setMode] = useState<'idle' | 'setup' | 'change' | 'disable'>('idle');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [biometricSupported, setBiometricSupported] = useState(false);

  useEffect(() => {
    void isPlatformAuthenticatorAvailable().then(setBiometricSupported);
  }, []);

  const enabled = Boolean(vaultConfig?.enabled);

  const resetForms = () => {
    setMode('idle');
    setPin1('');
    setPin2('');
    setCurrentPin('');
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (pin1.length < 6) {
      setMsg({ type: 'err', text: 'O PIN/senha deve ter no mínimo 6 caracteres.' });
      return;
    }
    if (pin1 !== pin2) {
      setMsg({ type: 'err', text: 'A confirmação do PIN/senha não confere.' });
      return;
    }
    setBusy(true);
    try {
      await activateVault(pin1);
      resetForms();
      setMsg({
        type: 'ok',
        text: 'Cofre ativado! Agora você pode proteger qualquer Espaço ou Nota clicando com o botão direito na Sidebar.',
      });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (pin1.length < 6) {
      setMsg({ type: 'err', text: 'O novo PIN/senha deve ter no mínimo 6 caracteres.' });
      return;
    }
    if (pin1 !== pin2) {
      setMsg({ type: 'err', text: 'A confirmação do novo PIN/senha não confere.' });
      return;
    }
    setBusy(true);
    try {
      await changeVaultPin(currentPin, pin1);
      resetForms();
      setMsg({
        type: 'ok',
        text: 'PIN alterado e todas as notas protegidas foram recriptografadas com sucesso!',
      });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      await disableVault(currentPin);
      resetForms();
      setMsg({
        type: 'ok',
        text: 'Cofre desativado e todas as notas protegidas foram descriptografadas.',
      });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async () => {
    setMsg(null);
    if (biometricEnrolled) {
      disableBiometricOnDevice();
      setMsg({ type: 'ok', text: 'Biometria removida deste dispositivo.' });
      return;
    }
    if (!isUnlocked) {
      openUnlockModal('Desbloqueie o cofre com seu PIN para ativar a biometria neste dispositivo.');
      return;
    }
    setBusy(true);
    try {
      await enableBiometricOnDevice(user?.email || user?.name || 'Usuário Zurea');
      setMsg({ type: 'ok', text: 'Biometria (WebAuthn PRF) ativada neste dispositivo!' });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <ShieldCheck size={18} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <h3 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
              Cofre Privado (PIN &amp; Biometria)
            </h3>
            <span
              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                enabled
                  ? isUnlocked
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {!enabled ? 'Desativado' : isUnlocked ? 'Desbloqueado' : 'Trancado'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <CardHelpTip text="Proteja espaços e notas sensíveis com criptografia real AES-256-GCM (PBKDF2 · 310.000 iterações). O conteúdo cifrado nunca fica legível no IndexedDB nem no servidor." />
          {enabled && (
          <div className="flex items-center gap-2">
            {isUnlocked ? (
              <button
                type="button"
                onClick={() => void lockVault()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Lock size={13} /> Trancar agora
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openUnlockModal('Desbloqueie o cofre para gerenciar configurações.')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
              >
                <Unlock size={13} /> Desbloquear
              </button>
            )}
          </div>
          )}
        </div>
      </div>

      {msg && (
        <div
          className={`px-3 py-2 rounded-xl border text-[12px] flex items-start gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-500'
          }`}
        >
          {msg.type === 'ok' ? (
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Not Enabled Yet */}
      {!enabled && mode !== 'setup' && (
        <button
          type="button"
          onClick={() => {
            setMsg(null);
            setMode('setup');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
        >
          <Lock size={14} /> Ativar Cofre Privado
        </button>
      )}

      {/* Setup Wizard */}
      {!enabled && mode === 'setup' && (
        <form
          onSubmit={handleActivate}
          className="p-4 rounded-xl border space-y-3"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11.5px] text-amber-700 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>
              <strong>Atenção:</strong> Seu PIN nunca é salvo no dispositivo nem no servidor. Se você esquecer o PIN, <strong>não existe recuperação</strong> para notas protegidas no cofre.
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="password"
              value={pin1}
              onChange={(e) => setPin1(e.target.value)}
              placeholder="Crie um PIN/senha (mín. 6 caracteres)"
              className="px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="password"
              value={pin2}
              onChange={(e) => setPin2(e.target.value)}
              placeholder="Confirme o PIN/senha"
              className="px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer"
              style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
            >
              {busy && <Loader2 size={13} className="animate-spin" />}
              Confirmar e Ativar Cofre
            </button>
            <button
              type="button"
              onClick={resetForms}
              className="px-3 py-2 rounded-xl text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Enabled Controls */}
      {enabled && vaultConfig && (
        <div className="space-y-4">
          {/* Auto-Lock & Lock on Hidden */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="p-3 rounded-xl border space-y-1.5"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <label className="text-[11.5px] font-semibold text-[var(--text-secondary)] block">
                Auto-bloqueio por inatividade
              </label>
              <select
                value={vaultConfig.autoLockMinutes}
                onChange={(e) =>
                  updateVaultPolicy({
                    autoLockMinutes: Number(e.target.value) as 0 | 5 | 15 | 30,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value={5}>Após 5 minutos</option>
                <option value={15}>Após 15 minutos</option>
                <option value={30}>Após 30 minutos</option>
                <option value={0}>Nunca (apenas manual)</option>
              </select>
            </div>

            <label
              className="p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Trancar ao sair da aba
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Tranca automaticamente ao minimizar ou trocar de aba
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(vaultConfig.lockOnHidden)}
                onChange={(e) => updateVaultPolicy({ lockOnHidden: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>
          </div>

          {/* Biometrics + Change PIN + Disable */}
          <div className="flex flex-wrap items-center gap-2">
            {biometricSupported && (
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleBiometric}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
              >
                <Fingerprint size={14} style={{ color: 'var(--accent)' }} />
                {biometricEnrolled
                  ? 'Desativar Biometria neste dispositivo'
                  : 'Ativar Biometria neste dispositivo'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMsg(null);
                setMode(mode === 'change' ? 'idle' : 'change');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
            >
              <KeyRound size={13.5} /> Alterar PIN/Senha
            </button>

            <button
              type="button"
              onClick={() => {
                setMsg(null);
                setMode(mode === 'disable' ? 'idle' : 'disable');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-medium text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
              style={{ borderColor: 'rgba(239, 68, 68, 0.3)' }}
            >
              Desativar Cofre
            </button>
          </div>

          {mode === 'change' && (
            <form
              onSubmit={handleChangePin}
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                Alterar PIN/Senha do Cofre
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="password"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder="PIN atual"
                  className="px-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <input
                  type="password"
                  value={pin1}
                  onChange={(e) => setPin1(e.target.value)}
                  placeholder="Novo PIN (mín. 6)"
                  className="px-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <input
                  type="password"
                  value={pin2}
                  onChange={(e) => setPin2(e.target.value)}
                  placeholder="Confirmar novo PIN"
                  className="px-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer"
                  style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
                >
                  {busy ? 'Recriptografando...' : 'Salvar novo PIN'}
                </button>
                <button
                  type="button"
                  onClick={resetForms}
                  className="px-3 py-1.5 rounded-lg text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {mode === 'disable' && (
            <form
              onSubmit={handleDisable}
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{ background: 'var(--bg-canvas)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
            >
              <div className="text-[12.5px] font-semibold text-red-500">
                Desativar Cofre e descriptografar todas as notas
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder="Digite seu PIN atual para confirmar"
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="submit"
                  disabled={busy || !currentPin}
                  className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-red-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Descriptografando...' : 'Confirmar Desativação'}
                </button>
                <button
                  type="button"
                  onClick={resetForms}
                  className="px-3 py-1.5 rounded-lg text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
