import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClockAlert,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { AuthModalMode, AuthModalView, useAuth } from '../../store/AuthContext';
import { useServerStatusStore } from '../../core/http/serverStatus';
import {
  getRecentServerUrls,
  getSavedServerUrl,
  getServerDisplayHost,
  removeRecentServerUrl,
  ServerConnectionTestResult,
  testServerConnection,
} from '../../core/config/apiConfig';
import { ZureaLogo } from '../ZureaLogo';
import { LegalDocsModal, LegalDocTab } from '../LegalDocsModal';
import { useOverlayBackHandler } from '../../core/navigation/overlayHistory';
import { toAppFailure } from '../../core/errors/AppFailure';
import {
  sanitizeTextInput,
  validateEmail,
  validateStrongPassword,
} from '../../core/security/validation';

export const AuthConnectionModal: React.FC<{ required?: boolean }> = ({ required = false }) => {
  const {
    authModalOpen,
    authModalMode,
    authModalView,
    closeAuthModal,
    login,
    register,
    forgotPassword,
    resetPassword,
    changePassword,
    startLocalMode,
    updateServerUrl,
    prefillEmail,
    clearPrefillEmail,
    recentAccounts,
    removeRecentAccount,
    user,
    isLocalMode,
    serverUrl,
    hasConfiguredServer,
    isFirstRun,
  } = useAuth();
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const serverStatus = useServerStatusStore((s) => s.status);
  const serverHost = useServerStatusStore((s) => s.serverHost);
  const checkServerHealth = useServerStatusStore((s) => s.checkServerHealth);
  const isServerDown = !isLocalMode && hasConfiguredServer && serverStatus !== 'online';
  const isCheckingServer = serverStatus === 'checking';

  const shouldStartWelcome = required && isFirstRun && !hasConfiguredServer;
  const [view, setView] = useState<AuthModalView | 'welcome'>(() =>
    shouldStartWelcome ? 'welcome' : authModalView
  );
  const [mode, setMode] = useState<AuthModalMode>(authModalMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Custom server configuration view state
  const [serverInput, setServerInput] = useState(() => getSavedServerUrl());
  const [recentServers, setRecentServers] = useState<string[]>(() => getRecentServerUrls());
  const [testingServer, setTestingServer] = useState(false);
  const [testResult, setTestResult] = useState<ServerConnectionTestResult | null>(null);

  const prevModalOpenRef = useRef(authModalOpen);
  const prevModalModeRef = useRef(authModalMode);
  const prevModalViewRef = useRef(authModalView);

  // Back button closes auth modal when opened as an optional overlay
  useOverlayBackHandler(!required && authModalOpen, () => {
    setSubmitting(false);
    closeAuthModal();
  });

  useEffect(() => {
    const openedNow = authModalOpen && !prevModalOpenRef.current;
    const modeChanged = authModalMode !== prevModalModeRef.current;
    const viewChanged = authModalView !== prevModalViewRef.current;
    prevModalOpenRef.current = authModalOpen;
    prevModalModeRef.current = authModalMode;
    prevModalViewRef.current = authModalView;

    if (!openedNow && !modeChanged && !viewChanged) return;

    setMode(authModalMode);
    setView(
      authModalMode === 'change-password'
        ? 'auth'
        : shouldStartWelcome && !viewChanged
          ? 'welcome'
          : authModalView
    );
    setErrorMsg(null);
    setSuccessMsg(null);
    setDevCodeHint(null);
    setResetStep('request');
    setTestResult(null);
    setSubmitting(false);
    setServerInput(getSavedServerUrl());
    setRecentServers(getRecentServerUrls());
  }, [authModalMode, authModalView, authModalOpen, shouldStartWelcome]);

  useEffect(() => {
    if (required || !authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSubmitting(false);
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [required, authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (prefillEmail !== null) {
      setEmail(prefillEmail);
      setPassword('');
      setMode('login');
      setView('auth');
      clearPrefillEmail();
      if (prefillEmail) {
        window.setTimeout(() => passwordInputRef.current?.focus(), 60);
      }
    }
  }, [prefillEmail, clearPrefillEmail]);

  if (!required && !authModalOpen) return null;

  const pwCheck = validateStrongPassword(password);
  const activeServerLabel = serverUrl ? getServerDisplayHost() : 'Mesma origem (/api)';

  const handleTestServer = async (targetUrl = serverInput) => {
    setTestingServer(true);
    setTestResult(null);
    setErrorMsg(null);
    try {
      const res = await testServerConnection(targetUrl);
      setTestResult(res);
    } finally {
      setTestingServer(false);
    }
  };

  const handleSaveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const saved = updateServerUrl(serverInput.trim() || null);
    if (!saved.valid) {
      setErrorMsg(saved.error || 'URL de servidor inválida.');
      return;
    }

    setRecentServers(getRecentServerUrls());
    setView('auth');
    setMode('login');
    setSuccessMsg(
      saved.normalized
        ? `Servidor configurado: ${saved.normalized}. Agora entre ou crie sua conta.`
        : 'Usando o servidor da mesma origem (/api).'
    );
    checkServerHealth().catch(() => {});
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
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
        if (!acceptedTerms) {
          setErrorMsg('Você precisa ler e aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.');
          return;
        }
        await register(cleanName, em.normalized, password, true);
        setPassword('');
        setAcceptedTerms(false);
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
          ? 'fixed inset-0 min-h-[100dvh] h-[100dvh] w-full z-[9990] flex items-start sm:items-center justify-center safe-area-x safe-area-top safe-area-bottom py-6 bg-[var(--bg-canvas)] overflow-y-auto'
          : 'fixed inset-0 min-h-[100dvh] h-[100dvh] w-full z-[9990] flex items-start sm:items-center justify-center safe-area-x safe-area-top safe-area-bottom py-6 bg-black/55 backdrop-blur-xs overflow-y-auto'
      }
      onMouseDown={(e) => {
        if (!required && e.target === e.currentTarget) {
          setSubmitting(false);
          closeAuthModal();
        }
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
        role="dialog"
        aria-modal="true"
        aria-label={view === 'welcome' ? 'Bem-vindo ao Zurea' : view === 'server' ? 'Conectar servidor' : 'Autenticação'}
        className="w-full max-w-md rounded-[var(--ds-radius-sheet)] border p-6 space-y-6 relative z-10 my-auto"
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
            className="absolute top-3 right-3 min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        )}

        {/* Brand header */}
        <div className="flex flex-col items-center text-center gap-2">
          <ZureaLogo size={44} />
          <div>
            <h1 className="ds-h2 text-[var(--text-primary)]">
              {view === 'welcome'
                ? 'Bem-vindo ao Zurea'
                : view === 'server'
                  ? 'Conectar ao servidor Zurea'
                  : mode === 'login'
                    ? 'Entrar no Zurea'
                    : mode === 'register'
                      ? 'Criar conta no Zurea'
                      : mode === 'forgot'
                        ? 'Recuperar senha'
                        : 'Alterar senha'}
            </h1>
            <p className="text-[0.875rem] text-[var(--text-secondary)] mt-1">
              {view === 'welcome'
                ? 'Escolha como deseja começar. Você poderá alterar depois nas Configurações.'
                : view === 'server'
                  ? 'Informe o endereço do seu servidor próprio (Docker, Linux ou rede local).'
                  : mode === 'change-password'
                    ? `Conta conectada: ${user?.email}`
                    : 'Local-first com opção de sincronização no seu próprio servidor.'}
            </p>
          </div>
        </div>

        {/* ==================== FIRST-RUN WELCOME CHOICE VIEW ==================== */}
        {view === 'welcome' ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setView('server');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="w-full p-4 rounded-2xl border text-left transition-all hover:bg-[var(--bg-hover)] flex items-start gap-3.5 cursor-pointer"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--accent)',
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
                style={{ background: 'var(--accent)' }}
              >
                <Globe size={19} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Conectar ao meu servidor Zurea
                </div>
                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                  Sincronize notas, bases de dados e anexos entre PC e celular. Se sua conta já tiver dados no servidor, eles serão carregados automaticamente.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSubmitting(false);
                setErrorMsg(null);
                startLocalMode();
              }}
              className="w-full p-4 rounded-2xl border text-left transition-all hover:bg-[var(--bg-hover)] flex items-start gap-3.5 cursor-pointer"
              style={{
                background: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
              >
                <HardDrive size={19} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Iniciar 100% Local (sem conta)
                </div>
                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                  Comece agora mesmo offline neste dispositivo. Você poderá conectar um servidor a qualquer momento nas Configurações.
                </p>
              </div>
            </button>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[0.875rem] text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="min-h-[48px] inline-flex items-center gap-1.5 hover:underline cursor-pointer text-[var(--text-muted)]"
              >
                <ShieldCheck size={15} /> Privacidade e Termos
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('auth');
                  setMode('login');
                  setErrorMsg(null);
                }}
                className="min-h-[48px] px-2 inline-flex items-center font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Ir para login
              </button>
            </div>
          </div>
        ) : view === 'server' ? (
          <form onSubmit={handleSaveServer} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="zurea-server-url" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                Endereço do servidor (URL)
              </label>
              <div
                className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <Globe size={18} className="text-[var(--text-muted)] shrink-0" />
                <input
                  id="zurea-server-url"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  value={serverInput}
                  onChange={(e) => {
                    setServerInput(e.target.value);
                    setTestResult(null);
                    setErrorMsg(null);
                  }}
                  placeholder="https://zurea.seudominio.com"
                  className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] text-[var(--text-primary)]"
                />
                {serverInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setServerInput('');
                      setTestResult(null);
                    }}
                    className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Limpar URL"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <p className="text-[0.75rem] text-[var(--text-muted)]">
                Ex.: <code>https://zurea.seudominio.com</code> ou <code>http://192.168.1.10:8080</code>. Deixe em branco para usar a mesma origem.
              </p>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[12.5px] text-red-500">
                {errorMsg}
              </div>
            )}

            {testResult && (
              <div
                className={`px-3 py-2.5 rounded-xl border text-[12.5px] flex items-start gap-2 ${
                  testResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                ) : (
                  <WifiOff size={16} className="shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  {testResult.ok ? (
                    <>
                      <div className="font-semibold">
                        Servidor online · {testResult.latencyMs} ms
                      </div>
                      <div className="text-[11.5px] opacity-85">
                        API {testResult.app || 'zurea'} v{testResult.version || '1.0.0'} pronta para sincronização.
                      </div>
                    </>
                  ) : (
                    <div>{testResult.error || 'Falha ao testar conexão.'}</div>
                  )}
                </div>
              </div>
            )}

            {recentServers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Servidores recentes
                </div>
                <div className="space-y-1">
                  {recentServers.map((url) => (
                    <div
                      key={url}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[12px]"
                      style={{
                        background: 'var(--bg-canvas)',
                        borderColor:
                          serverInput.trim() === url ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setServerInput(url);
                          setTestResult(null);
                        }}
                        className="flex items-center gap-1.5 truncate text-left flex-1 text-[var(--text-primary)] cursor-pointer"
                      >
                        <Server size={13} className="text-[var(--text-muted)] shrink-0" />
                        <span className="truncate">{url}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeRecentServerUrl(url);
                          setRecentServers(getRecentServerUrls());
                        }}
                        title="Remover servidor recente"
                        className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-1">
              <button
                type="button"
                disabled={testingServer}
                onClick={() => handleTestServer()}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                {testingServer ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <RefreshCw size={16} />
                )}
                Testar conexão
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
              >
                <Check size={16} />
                Salvar e continuar
              </button>
            </div>

            <div
              className="flex items-center justify-between pt-2 border-t text-[0.875rem]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setView(shouldStartWelcome ? 'welcome' : 'auth');
                  setErrorMsg(null);
                }}
                className="min-h-[48px] px-2 -ml-2 inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft size={16} /> Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  setServerInput('');
                  setTestResult(null);
                  void handleTestServer('');
                }}
                className="min-h-[48px] px-2 -mr-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Usar mesma origem
              </button>
            </div>
          </form>
        ) : (
          /* ==================== AUTH VIEW ==================== */
          <>
            {/* Active server badge */}
            {mode !== 'change-password' && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[12px]"
                style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 min-w-0 text-[var(--text-secondary)]">
                  <Server size={13} className="shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    Servidor: <strong className="text-[var(--text-primary)]">{activeServerLabel}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setView('server');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="shrink-0 font-semibold hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Trocar servidor
                </button>
              </div>
            )}

            {/* Mode switch tabs */}
            {mode !== 'change-password' && (
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-semibold"
                style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[44px] rounded-[var(--ds-radius-control)] transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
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
                  className={`min-h-[44px] rounded-[var(--ds-radius-control)] transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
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
                      Verifique sua conexão ou altere o servidor acima. Você também pode iniciar o Zurea em modo 100% local abaixo.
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

            <form onSubmit={handleSubmitAuth} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="zurea-auth-name" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                    Nome
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <User size={18} className="text-[var(--text-muted)] shrink-0" />
                    <input
                      id="zurea-auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      autoComplete="name"
                      className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] text-[var(--text-primary)]"
                      required
                    />
                  </div>
                </div>
              )}

              {mode !== 'change-password' && (
                <div className="space-y-1.5">
                  <label htmlFor="zurea-auth-email" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                    E-mail
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <Mail size={18} className="text-[var(--text-muted)] shrink-0" />
                    <input
                      id="zurea-auth-email"
                      type="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      autoComplete="email"
                      className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] text-[var(--text-primary)]"
                      required
                    />
                  </div>
                </div>
              )}

              {mode === 'change-password' && (
                <div className="space-y-1.5">
                  <label htmlFor="zurea-auth-current-pw" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                    Senha atual
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <Lock size={18} className="text-[var(--text-muted)] shrink-0" />
                    <input
                      id="zurea-auth-current-pw"
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••••"
                      autoComplete="current-password"
                      className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] text-[var(--text-primary)]"
                      required
                    />
                  </div>
                </div>
              )}

              {mode === 'forgot' && resetStep === 'confirm' && (
                <div className="space-y-1.5">
                  <label htmlFor="zurea-auth-reset-code" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                    Código de recuperação (6 dígitos)
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <KeyRound size={18} className="text-[var(--text-muted)] shrink-0" />
                    <input
                      id="zurea-auth-reset-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] font-mono text-[var(--text-primary)]"
                      required
                    />
                  </div>
                </div>
              )}

              {(mode !== 'forgot' || resetStep === 'confirm') && (
                <div className="space-y-1.5">
                  <label htmlFor="zurea-auth-password" className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                    {mode === 'change-password' || mode === 'forgot' ? 'Nova senha' : 'Senha'}
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 min-h-[48px] rounded-[var(--ds-radius-control)] border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <Lock size={18} className="text-[var(--text-muted)] shrink-0" />
                    <input
                      id="zurea-auth-password"
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="flex-1 min-w-0 bg-transparent outline-none text-[1rem] text-[var(--text-primary)]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>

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
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[0.75rem] text-[var(--text-muted)]">
                        {pwCheck.valid ? (
                          <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                            <Check size={14} /> Senha forte aprovada
                          </span>
                        ) : (
                          pwCheck.errors.map((err) => <span key={err}>• {err}</span>)
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <label
                  htmlFor="zurea-auth-accept-terms"
                  className="flex items-start gap-3 p-3 rounded-[var(--ds-radius-control)] border cursor-pointer text-[0.8125rem] text-[var(--text-secondary)] leading-relaxed"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <input
                    id="zurea-auth-accept-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 w-5 h-5 shrink-0 rounded accent-[var(--accent)] cursor-pointer"
                  />
                  <span>
                    Li e concordo com os{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModalTab('terms');
                      }}
                      className="font-semibold underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Termos de Uso
                    </button>
                    , a{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModalTab('privacy');
                      }}
                      className="font-semibold underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Política de Privacidade (LGPD)
                    </button>{' '}
                    e a{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModalTab('cookies');
                      }}
                      className="font-semibold underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Política de Cookies
                    </button>
                    .
                  </span>
                </label>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="px-3 py-2.5 rounded-[var(--ds-radius-control)] bg-red-500/10 border border-red-500/35 text-[0.875rem] font-medium text-red-600 dark:text-red-400 leading-relaxed"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-[var(--ds-radius-control)] text-[0.9375rem] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
              >
                {submitting && <Loader2 size={18} className="animate-spin" />}
                {mode === 'login' && (isServerDown ? 'Tentar entrar (ou Offline)' : 'Entrar e sincronizar')}
                {mode === 'register' && 'Criar conta segura'}
                {mode === 'forgot' && (resetStep === 'request' ? 'Enviar código' : 'Redefinir senha')}
                {mode === 'change-password' && 'Salvar nova senha'}
              </button>
            </form>

            {/* Footer links for forgot/back */}
            <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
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
                onClick={() => setLegalModalTab('privacy')}
                className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)] hover:underline cursor-pointer"
              >
                <ShieldCheck size={12} /> Privacidade e Termos
              </button>
            </div>

            {/* Divider "ou" + 2 prominent self-hosted / local-only actions */}
            {mode !== 'change-password' && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-3 text-[11.5px] text-[var(--text-muted)]">
                  <div className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
                  <span>ou</span>
                  <div className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setView('server');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <Globe size={18} style={{ color: 'var(--accent)' }} />
                  <span>Conectar ao seu servidor Zurea</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitting(false);
                    setErrorMsg(null);
                    startLocalMode();
                  }}
                  className="w-full min-h-[48px] px-4 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                >
                  <HardDrive size={18} className="text-[var(--text-secondary)]" />
                  <span>Iniciar Zurea sem uma conta</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <LegalDocsModal
        open={legalModalTab !== null}
        initialTab={legalModalTab ?? 'privacy'}
        onClose={() => setLegalModalTab(null)}
      />
    </div>
  );
};
