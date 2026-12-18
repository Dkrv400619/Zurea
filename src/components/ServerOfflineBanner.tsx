import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClockAlert,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useServerStatusStore } from '../core/http/serverStatus';
import { useAuth } from '../store/AuthContext';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';

export const ServerOfflineBanner: React.FC = () => {
  const status = useServerStatusStore((s) => s.status);
  const serverHost = useServerStatusStore((s) => s.serverHost);
  const lastError = useServerStatusStore((s) => s.lastError);
  const dismissedBanner = useServerStatusStore((s) => s.dismissedBanner);
  const reconnectedToast = useServerStatusStore((s) => s.reconnectedToast);
  const checkServerHealth = useServerStatusStore((s) => s.checkServerHealth);
  const dismissBanner = useServerStatusStore((s) => s.dismissBanner);
  const setBrowserOffline = useServerStatusStore((s) => s.setBrowserOffline);

  const { refreshSession, isLocalMode, accessToken } = useAuth();
  const syncNow = useWorkspaceSyncStore((s) => s.syncNow);
  const [diagOpen, setDiagOpen] = useState(false);

  // Listen to native browser online/offline events
  useEffect(() => {
    if (isLocalMode) return;
    const onOffline = () => setBrowserOffline(true);
    const onOnline = async () => {
      setBrowserOffline(false);
      const ok = await checkServerHealth();
      if (ok) {
        if (!accessToken) {
          await refreshSession();
        }
        syncNow().catch(() => {});
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [isLocalMode, accessToken, setBrowserOffline, checkServerHealth, refreshSession, syncNow]);

  if (isLocalMode) return null;

  const handleRetry = async () => {
    const ok = await checkServerHealth();
    if (ok) {
      if (!accessToken) {
        await refreshSession();
      }
      syncNow().catch(() => {});
    }
  };

  const isTailscaleHost = serverHost.endsWith('.ts.net');

  return (
    <>
      {/* Reconnected Success Toast */}
      {reconnectedToast && (
        <div
          role="status"
          aria-live="polite"
          className="zurea-no-print fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full border shadow-lg inline-flex items-center gap-2 text-[12.5px] font-medium"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'rgba(16, 185, 129, 0.45)',
            color: 'var(--text-primary)',
          }}
        >
          <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
          <span>Conexão com {serverHost} restaurada! Sincronizando...</span>
        </div>
      )}

      {/* Offline / Timeout Top Banner */}
      {status !== 'online' && !dismissedBanner && (
        <div
          role="alert"
          className="zurea-no-print shrink-0 px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[12px]"
          style={{
            background: 'var(--callout-warning-bg)',
            borderColor: 'color-mix(in srgb, var(--callout-warning-border) 35%, transparent)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {status === 'checking' ? (
              <Loader2 size={14} className="animate-spin shrink-0" style={{ color: 'var(--callout-warning-border)' }} />
            ) : status === 'timeout' ? (
              <ClockAlert size={14} className="shrink-0" style={{ color: 'var(--callout-warning-border)' }} />
            ) : (
              <WifiOff size={14} className="shrink-0" style={{ color: 'var(--callout-warning-border)' }} />
            )}
            <span className="truncate">
              <strong>
                {status === 'checking'
                  ? `Reconectando a ${serverHost}...`
                  : status === 'browser-offline'
                    ? 'Sem internet — Modo Offline'
                    : status === 'timeout'
                      ? `Servidor demorou para responder (${serverHost})`
                      : `Servidor inacessível (${serverHost})`}
              </strong>
              <span className="hidden sm:inline text-[var(--text-secondary)]">
                {' '}· Suas edições continuam sendo salvas localmente.
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={status === 'checking'}
              onClick={handleRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold border hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <RefreshCw size={11.5} className={status === 'checking' ? 'animate-spin' : ''} />
              <span>Tentar reconectar</span>
            </button>
            <button
              type="button"
              onClick={() => setDiagOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <HelpCircle size={12} />
              <span className="hidden sm:inline">Diagnóstico</span>
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Ocultar aviso"
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Diagnostic Modal */}
      {diagOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="zurea-no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDiagOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14.5px] font-bold text-[var(--text-primary)]">
                <ClockAlert size={17} style={{ color: 'var(--callout-warning-border)' }} />
                <span>Servidor não respondeu</span>
              </div>
              <button
                type="button"
                onClick={() => setDiagOpen(false)}
                className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div
              className="p-3 rounded-xl border text-[12.5px] space-y-1"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="font-semibold text-[var(--text-primary)]">Host: {serverHost}</div>
              <div className="text-[var(--text-secondary)]">
                {lastError || 'Tempo limite esgotado ao aguardar resposta do servidor (ERR_CONNECTION_TIMED_OUT).'}
              </div>
            </div>

            <div className="space-y-2 text-[12.5px] text-[var(--text-secondary)]">
              <div className="font-semibold text-[var(--text-primary)]">O que verificar:</div>
              <ol className="list-decimal pl-5 space-y-1.5">
                {isTailscaleHost && (
                  <li>
                    <strong>Tailscale / VPN:</strong> confirme se o Tailscale está conectado neste dispositivo e no servidor Linux (<code>tailscale status</code>).
                  </li>
                )}
                <li>
                  <strong>Conexão de rede:</strong> verifique Wi-Fi, dados móveis, proxy ou firewall bloqueando a porta do servidor.
                </li>
                <li>
                  <strong>Serviço no servidor:</strong> confirme se o backend do Zurea está em execução no Debian (<code>systemctl status zurea</code> ou <code>pm2 status</code>).
                </li>
              </ol>
            </div>

            <div
              className="p-3 rounded-xl border flex items-start gap-2 text-[12px]"
              style={{
                background: 'var(--callout-tip-bg)',
                borderColor: 'color-mix(in srgb, var(--callout-tip-border) 30%, transparent)',
                color: 'var(--text-primary)',
              }}
            >
              <ShieldCheck size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--callout-tip-border)' }} />
              <span>
                <strong>Seus dados estão seguros:</strong> você pode continuar lendo e editando normalmente em Modo Offline. Tudo fica salvo no IndexedDB e sincroniza automaticamente quando o servidor voltar.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDiagOpen(false)}
                className="px-3 py-1.5 rounded-lg text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Continuar Offline
              </button>
              <button
                type="button"
                disabled={status === 'checking'}
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--accent-foreground, #ffffff)',
                }}
              >
                <RefreshCw size={13} className={status === 'checking' ? 'animate-spin' : ''} />
                <span>Testar conexão agora</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
