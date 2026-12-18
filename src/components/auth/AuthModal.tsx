import React, { useEffect, useRef, useState } from 'react';
import { Check, ClockAlert, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, RefreshCw, ShieldCheck, User, WifiOff, X } from 'lucide-react';
import { useAuth } from '../../store/AuthContext';
import { useServerStatusStore } from '../../core/http/serverStatus';
import { ZureaLogo } from '../ZureaLogo';
import { toAppFailure } from '../../core/errors/AppFailure';
import {
  sanitizeTextInput,
  validateEmail,
  validateStrongPassword,
} from '../../core/security/validation';

export const AuthModal: React.FC<{ required?: boolean }> = ({ required = false }) => {
  const {
    authModalOpen,
    authModalMode,
    closeAuthModal,
    login,
    register,
    forgotPassword,
    resetPassword,
    changePassword,
    prefillEmail,
    clearPrefillEmail,
    recentAccounts,
    removeRecentAccount,
    user,
  } = useAuth();
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const serverStatus = useServerStatusStore((s) => s.status);
  const serverHost = useServerStatusStore((s) => s.serverHost);
  const checkServerHealth = useServerStatusStore((s) => s.checkServerHealth);
  const isServerDown = serverStatus !== 'online';
  const isCheckingServer = serverStatus === 'checking';

  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'change-password'>(authModalMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(authModalMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDevCodeHint(null);
    setResetStep('request');
  }, [authModalMode, authModalOpen]);

  useEffect(() => {
    if (prefillEmail !== null) {
      setEmail(prefillEmail);
      setPassword('');
      setMode('login');
      clearPrefillEmail();
      if (prefillEmail) {
        window.setTimeout(() => passwordInputRef.current?.focus(), 60);
      }
    }
  }, [prefillEmail, clearPrefillEmail]);

  if (!required && !authModalOpen) return null;

  const pwCheck = validateStrongPassword(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      setSubmitting(true);

      if (mode === 'login') {
        const em = validateEmail(email);
        if (!em.valid) {
          setErrorMsg(em.error || 'E-mail inválido.');
          return;
        }
        if (!password) {
          setErrorMsg('Informe sua senha.');
          return;
        }
        await login(em.normalized, password);
        setPassword('');
        return;
      }

      if (mode === 'register') {
        const cleanName = sanitizeTextInput(name, 80);
        if (cleanName.length < 2) {
          setErrorMsg('Informe seu nome (mín. 2 caracteres).');
          return;
        }
        const em = validateEmail(email);
        if (!em.valid) {
          setErrorMsg(em.error || 'E-mail inválido.');
          return;
        }
        if (!pwCheck.valid) {
          setErrorMsg(`Senha fraca: ${pwCheck.errors[0]}.`);
          return;
        }
        await register(cleanName, em.normalized, password);
        setPassword('');
        return;
      }

      if (mode === 'forgot') {
        const em = validateEmail(email);
        if (!em.valid) {
          setErrorMsg(em.error || 'E-mail inválido.');
          return;
        }
        if (resetStep === 'request') {
          const res = await forgotPassword(em.normalized);
          setSuccessMsg(res.message);
          if (res.devResetCode) setDevCodeHint(res.devResetCode);
          setResetStep('confirm');
        } else {
          if (!resetCode.trim()) {
            setErrorMsg('Informe o código de recuperação.');
            return;
          }
          if (!pwCheck.valid) {
            setErrorMsg(`Nova senha fraca: ${pwCheck.errors[0]}.`);
            return;
          }
          const msg = await resetPassword(em.normalized, resetCode.trim(), password);
          setSuccessMsg(msg);
          setPassword('');
          setResetCode('');
          setMode('login');
        }
        return;
      }

      if (mode === 'change-password') {
        if (!currentPassword) {
          setErrorMsg('Informe sua senha atual.');
          return;
        }
        if (!pwCheck.valid) {
          setErrorMsg(`Nova senha fraca: ${pwCheck.errors[0]}.`);
          return;
        }
        const msg = await changePassword(currentPassword, password);
        setSuccessMsg(msg);
        setCurrentPassword('');
        setPassword('');
      }
    } catch (err) {
      setErrorMsg(toAppFailure(err).userMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={
        required
          ? 'min-h-screen w-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)] relative overflow-hidden'
          : 'fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs'
      }
      onMouseDown={(e) => {
        if (!required && e.target === e.currentTarget) closeAuthModal();
      }}
    >
      {required && (
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, var(--accent) 0%, transparent 55%)',
          }}
        />
      )}
      <div
        className="w-full max-w-md rounded-2xl border p-6 space-y-5 relative z-10"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {!required && (
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Fechar"
          >
            <X size={16} />
          </button>
        )}

        {/* Brand header */}
        <div className="flex flex-col items-center text-center gap-2">
          <ZureaLogo size={44} />
          <div>
            <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
              {mode === 'login' && 'Entrar no Zurea'}
              {mode === 'register' && 'Criar conta no Zurea'}
              {mode === 'forgot' && 'Recuperar senha'}
              {mode === 'change-password' && 'Alterar senha'}
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              {mode === 'change-password'
                ? `Conta conectada: ${user?.email}`
                : 'Sincronize PC e Celular com criptografia AES-256 e backups automáticos.'}
            </p>
          </div>
        </div>

        {/* Mode switch tabs (when not change-password) */}
        {mode !== 'change-password' && (
          <div
            className="grid grid-cols-2 p-1 rounded-xl border text-[12.5px] font-semibold"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Criar conta
            </button>
          </div>
        )}

        {isServerDown && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[12px] space-y-2.5">
            <div className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
              {serverStatus === 'timeout' ? (
                <ClockAlert size={16} className="shrink-0 mt-0.5" />
              ) : (
                <WifiOff size={16} className="shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 leading-relaxed">
                <p className="font-semibold">
                  {serverStatus === 'browser-offline'
                    ? 'Dispositivo sem internet'
                    : serverStatus === 'timeout'
                    ? `Servidor ${serverHost} demorou para responder`
                    : `Não foi possível conectar ao servidor ${serverHost}`}
                </p>
                <p className="opacity-85 mt-0.5">
                  Verifique sua conexão, o <strong>Tailscale</strong> ou se o servidor Debian está ligado. Se você já fez login antes neste aparelho, entre normalmente com seu <strong>e-mail e senha</strong>.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={isCheckingServer}
                onClick={async () => {
                  setErrorMsg(null);
                  const ok = await checkServerHealth();
                  if (ok) {
                    setSuccessMsg('Conexão restabelecida! Você já pode entrar na sua conta.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 border border-amber-500/30 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw size={12} className={isCheckingServer ? 'animate-spin' : ''} />
                {isCheckingServer ? 'Verificando...' : 'Tentar reconectar'}
              </button>
            </div>
          </div>
        )}

        {mode === 'login' && recentAccounts.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Contas recentes neste dispositivo
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recentAccounts.map((acc) => {
                const selected = email.trim().toLowerCase() === acc.email;
                return (
                  <div
                    key={acc.email}
                    className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full border text-[11.5px] transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setErrorMsg(null);
                        window.setTimeout(() => passwordInputRef.current?.focus(), 40);
                      }}
                      title={`Preencher e-mail ${acc.email}`}
                      className="truncate max-w-[190px] cursor-pointer"
                    >
                      {acc.name} · <span className="opacity-75">{acc.email}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentAccount(acc.email)}
                      title="Remover da lista"
                      aria-label={`Remover ${acc.email} da lista`}
                      className="p-0.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[12.5px] text-red-500">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[12.5px] text-emerald-600 dark:text-emerald-400">
            {successMsg}
            {devCodeHint && (
              <div className="mt-1 font-mono font-bold">
                Código (modo dev): {devCodeHint}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">Nome</label>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <User size={15} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  autoComplete="name"
                  className="flex-1 bg-transparent outline-none text-[13.5px] text-[var(--text-primary)]"
                  required
                />
              </div>
            </div>
          )}

          {mode !== 'change-password' && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">E-mail</label>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <Mail size={15} className="text-[var(--text-muted)]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  autoComplete="email"
                  className="flex-1 bg-transparent outline-none text-[13.5px] text-[var(--text-primary)]"
                  required
                />
              </div>
            </div>
          )}

          {mode === 'change-password' && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Senha atual
              </label>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <Lock size={15} className="text-[var(--text-muted)]" />
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••"
                  autoComplete="current-password"
                  className="flex-1 bg-transparent outline-none text-[13.5px] text-[var(--text-primary)]"
                  required
                />
              </div>
            </div>
          )}

          {mode === 'forgot' && resetStep === 'confirm' && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Código de recuperação (6 dígitos)
              </label>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <KeyRound size={15} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  className="flex-1 bg-transparent outline-none text-[13.5px] font-mono text-[var(--text-primary)]"
                  required
                />
              </div>
            </div>
          )}

          {(mode !== 'forgot' || resetStep === 'confirm') && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                {mode === 'change-password' || mode === 'forgot' ? 'Nova senha' : 'Senha'}
              </label>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <Lock size={15} className="text-[var(--text-muted)]" />
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="flex-1 bg-transparent outline-none text-[13.5px] text-[var(--text-primary)]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Mostrar senha"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>

              {/* Strong password checklist for register / reset / change */}
              {mode !== 'login' && password.length > 0 && (
                <div className="pt-1.5 space-y-1">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className="h-1 flex-1 rounded-full transition-colors"
                        style={{
                          background:
                            pwCheck.score >= n
                              ? pwCheck.score >= 5
                                ? '#16a34a'
                                : pwCheck.score >= 3
                                  ? '#f59e0b'
                                  : '#ef4444'
                              : 'var(--border-subtle)',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                    {pwCheck.valid ? (
                      <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                        <Check size={12} /> Senha forte aprovada
                      </span>
                    ) : (
                      pwCheck.errors.map((err) => <span key={err}>• {err}</span>)
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl text-[13.5px] font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            {submitting && <Loader2 size={15} className="animate-spin" />}
            {mode === 'login' && 'Entrar e Sincronizar'}
            {mode === 'register' && 'Criar Conta Segura'}
            {mode === 'forgot' && (resetStep === 'request' ? 'Enviar Código' : 'Redefinir Senha')}
            {mode === 'change-password' && 'Salvar Nova Senha'}
          </button>
        </form>

        {/* Footer links */}
        <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {mode === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setErrorMsg(null);
              }}
              className="hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Esqueci minha senha
            </button>
          ) : mode === 'forgot' ? (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className="hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Voltar ao login
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)]">
              <ShieldCheck size={13} /> AES-256 + bcrypt + JWT
            </span>
          )}

          <button
            type="button"
            onClick={closeAuthModal}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Continuar offline
          </button>
        </div>
      </div>
    </div>
  );
};
