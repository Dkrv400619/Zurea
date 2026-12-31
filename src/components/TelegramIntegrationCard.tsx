import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Power,
  Send,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { httpRequest } from '../core/http/httpClient';
import { getSavedServerUrl } from '../core/config/apiConfig';
import { toAppFailure } from '../core/errors/AppFailure';
import { CardHelpTip } from './CardHelpTip';

interface TelegramConfigResponse {
  enabled: boolean;
  mode?: 'polling' | 'webhook';
  pollingActive?: boolean;
  hasBotToken: boolean;
  botTokenMasked: string;
  webhookSecret: string;
  webhookPath: string;
  allowedChatIds: string;
  targetUserEmail: string;
}

export const TelegramIntegrationCard: React.FC = () => {
  const { user, accessToken, isServerAdmin, refreshSession } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [registering, setRegistering] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<'polling' | 'webhook'>('polling');
  const [pollingActive, setPollingActive] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [botToken, setBotToken] = useState('');
  const [botTokenMasked, setBotTokenMasked] = useState('');
  const [hasBotToken, setHasBotToken] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [allowedChatIds, setAllowedChatIds] = useState('');
  const [targetUserEmail, setTargetUserEmail] = useState(() => user?.email || '');
  const [publicBaseUrl, setPublicBaseUrl] = useState(() => {
    const saved = getSavedServerUrl();
    if (saved) return saved;
    if (typeof window !== 'undefined' && /^https:\/\//i.test(window.location.origin)) {
      return window.location.origin;
    }
    return '';
  });

  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isServerAdmin || !accessToken) return;
    let active = true;
    setLoading(true);
    httpRequest<TelegramConfigResponse>('/integrations/telegram/config', {
      method: 'GET',
      accessToken,
      onUnauthorized: refreshSession,
      maxRetries: 0,
      timeoutMs: 6000,
    })
      .then((res) => {
        if (!active) return;
        setEnabled(res.enabled);
        setMode(res.mode === 'webhook' ? 'webhook' : 'polling');
        setPollingActive(Boolean(res.pollingActive));
        setHasBotToken(res.hasBotToken);
        setBotTokenMasked(res.botTokenMasked);
        setAllowedChatIds(res.allowedChatIds || '');
        setTargetUserEmail(res.targetUserEmail || user?.email || '');
      })
      .catch(() => {
        // ignore if server doesn't have endpoint yet
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isServerAdmin, accessToken, refreshSession, user?.email]);

  const handleSave = async (): Promise<boolean> => {
    if (!accessToken) return false;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await httpRequest<TelegramConfigResponse & { ok: boolean }>(
        '/integrations/telegram/config',
        {
          method: 'PUT',
          accessToken,
          onUnauthorized: refreshSession,
          body: {
            enabled,
            botToken: botToken.trim() || undefined,
            allowedChatIds,
            targetUserEmail,
          },
          maxRetries: 0,
          timeoutMs: 8000,
        }
      );
      setEnabled(res.enabled);
      setMode(res.mode === 'webhook' ? 'webhook' : 'polling');
      setPollingActive(Boolean(res.pollingActive));
      setHasBotToken(res.hasBotToken);
      setBotTokenMasked(res.botTokenMasked);
      setBotToken('');
      setStatusMsg({
        ok: true,
        text: 'Configuração do Bot do Telegram salva com segurança no banco do servidor!',
      });
      return true;
    } catch (err) {
      setStatusMsg({ ok: false, text: toAppFailure(err).userMessage });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleStartPolling = async () => {
    if (!accessToken) return;
    setStatusMsg(null);

    if (botToken.trim() || !hasBotToken) {
      const saved = await handleSave();
      if (!saved) return;
    }

    setRegistering(true);
    try {
      const res = await httpRequest<{ ok: boolean; botUsername: string }>(
        '/integrations/telegram/start-polling',
        {
          method: 'POST',
          accessToken,
          onUnauthorized: refreshSession,
          maxRetries: 0,
          timeoutMs: 18000,
        }
      );
      setEnabled(true);
      setMode('polling');
      setPollingActive(true);
      setStatusMsg({
        ok: true,
        text: `Bot ${res.botUsername} ativado em Modo Direto! Envie qualquer texto ou link no Telegram para salvar direto na sua Inbox.`,
      });
    } catch (err) {
      setStatusMsg({ ok: false, text: toAppFailure(err).userMessage });
    } finally {
      setRegistering(false);
    }
  };

  const handleActivateWebhook = async () => {
    if (!accessToken) return;
    setStatusMsg(null);

    if (botToken.trim() || !hasBotToken) {
      const saved = await handleSave();
      if (!saved) return;
    }

    setRegistering(true);
    try {
      const res = await httpRequest<{ ok: boolean; botUsername: string; webhookUrl: string }>(
        '/integrations/telegram/register-webhook',
        {
          method: 'POST',
          accessToken,
          onUnauthorized: refreshSession,
          body: { publicBaseUrl: publicBaseUrl.trim() },
          maxRetries: 0,
          timeoutMs: 12000,
        }
      );
      setEnabled(true);
      setMode('webhook');
      setPollingActive(false);
      setStatusMsg({
        ok: true,
        text: `Bot ${res.botUsername} conectado e webhook ativado! Envie qualquer texto ou link para salvar na Inbox.`,
      });
    } catch (err) {
      setStatusMsg({ ok: false, text: toAppFailure(err).userMessage });
    } finally {
      setRegistering(false);
    }
  };

  const handleDisconnectTelegram = async () => {
    if (!accessToken) return;
    setToggling(true);
    setStatusMsg(null);
    try {
      const res = await httpRequest<TelegramConfigResponse & { ok: boolean }>(
        '/integrations/telegram/config',
        {
          method: 'PUT',
          accessToken,
          onUnauthorized: refreshSession,
          body: {
            enabled: false,
            allowedChatIds,
            targetUserEmail,
          },
          maxRetries: 0,
          timeoutMs: 8000,
        }
      );
      setEnabled(res.enabled);
      setPollingActive(Boolean(res.pollingActive));
      setStatusMsg({
        ok: true,
        text: 'Conexão do Bot do Telegram desligada com sucesso. Seu token continua salvo caso queira religar depois.',
      });
    } catch (err) {
      setStatusMsg({ ok: false, text: toAppFailure(err).userMessage });
    } finally {
      setToggling(false);
    }
  };

  const isTelegramActive = enabled && hasBotToken;

  return (
    <section
      className="p-4 sm:p-5 rounded-2xl border space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <Send size={15} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <h3 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
            Bot do Telegram → Inbox
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
              isTelegramActive
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isTelegramActive ? 'bg-emerald-500' : 'bg-zinc-400'
              }`}
            />
            {isTelegramActive
              ? mode === 'webhook'
                ? 'Ativo (Webhook)'
                : pollingActive
                  ? 'Ativo (Modo Direto)'
                  : 'Ativo'
              : 'Desligado'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isServerAdmin && isTelegramActive && (
            <button
              type="button"
              disabled={toggling || registering || saving}
              onClick={() => void handleDisconnectTelegram()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
              title="Desligar Bot do Telegram sem apagar o token salvo"
            >
              {toggling ? <Loader2 size={12} className="animate-spin" /> : <Power size={12} />}
              <span>Desligar Bot</span>
            </button>
          )}
          <CardHelpTip text="Envie textos, ideias ou links pelo Telegram para salvar automaticamente como notas na sua Inbox do Zurea para revisar depois. O token fica guardado criptografado no SQLite do seu servidor." />
        </div>
      </div>

      {!isServerAdmin ? (
        <div
          className="p-3.5 rounded-xl border text-[12.5px] text-[var(--text-secondary)]"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          Conecte-se ao seu servidor Zurea com uma conta <strong>Admin (Master)</strong> para configurar o Bot do Telegram diretamente pelo aplicativo.
        </div>
      ) : loading ? (
        <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)] py-2">
          <Loader2 size={14} className="animate-spin" /> Carregando configuração do servidor...
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Bot Token */}
          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Token do Bot (obtido no @BotFather)
            </label>
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <input
                type={showToken ? 'text' : 'password'}
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={
                  hasBotToken
                    ? `Token salvo (${botTokenMasked}) — vazio p/ manter`
                    : '123456789:ABCdefGHI...'
                }
                className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-mono text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowToken((s) => !s)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                aria-label="Mostrar ou ocultar token"
              >
                {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                URL HTTPS do seu servidor
              </label>
              <input
                type="url"
                value={publicBaseUrl}
                onChange={(e) => setPublicBaseUrl(e.target.value)}
                placeholder="https://debian.tail41fab6.ts.net"
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                E-mail da conta destino (Inbox)
              </label>
              <input
                type="email"
                value={targetUserEmail}
                onChange={(e) => setTargetUserEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Chat IDs autorizados (opcional, separados por vírgula)
            </label>
            <input
              type="text"
              value={allowedChatIds}
              onChange={(e) => setAllowedChatIds(e.target.value)}
              placeholder="Ex.: 123456789 (envie /start ao bot para descobrir seu Chat ID)"
              className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-xl border text-[12px] flex items-start gap-2 ${
                statusMsg.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              {statusMsg.ok ? (
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              ) : (
                <WifiOff size={15} className="shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={registering || saving}
              onClick={() => void handleStartPolling()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ background: 'var(--accent)' }}
            >
              {registering ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              {registering ? 'Conectando...' : 'Ativar Bot (Modo Direto)'}
            </button>
            <button
              type="button"
              disabled={saving || registering}
              onClick={() => void handleSave()}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              type="button"
              disabled={registering || saving}
              onClick={() => void handleActivateWebhook()}
              title="Use apenas se o servidor tiver domínio público HTTPS acessível pela internet"
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer disabled:opacity-60"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
            >
              Webhook HTTPS
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
