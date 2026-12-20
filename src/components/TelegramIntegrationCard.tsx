import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Send,
  Sparkles,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { httpRequest } from '../core/http/httpClient';
import { getSavedServerUrl } from '../core/config/apiConfig';
import { toAppFailure } from '../core/errors/AppFailure';
import { AI_PROVIDER_PRESETS, AiProviderId, loadAiConfig } from '../core/ai/aiClient';
import { CardHelpTip } from './CardHelpTip';

interface TelegramConfigResponse {
  enabled: boolean;
  hasBotToken: boolean;
  botTokenMasked: string;
  webhookSecret: string;
  webhookPath: string;
  allowedChatIds: string;
  targetUserEmail: string;
  aiEnabled?: boolean;
  aiProvider?: AiProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  hasAiApiKey?: boolean;
  aiApiKeyMasked?: string;
}

export const TelegramIntegrationCard: React.FC = () => {
  const { user, accessToken, isServerAdmin, refreshSession } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [registering, setRegistering] = useState(false);

  const [enabled, setEnabled] = useState(false);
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

  // Telegram Bot AI settings
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiProvider, setAiProvider] = useState<AiProviderId>('gemini');
  const [aiModel, setAiModel] = useState(AI_PROVIDER_PRESETS.gemini.defaultModel);
  const [aiBaseUrl, setAiBaseUrl] = useState(AI_PROVIDER_PRESETS.gemini.defaultBaseUrl);
  const [aiApiKey, setAiApiKey] = useState('');
  const [hasAiApiKey, setHasAiApiKey] = useState(false);
  const [aiApiKeyMasked, setAiApiKeyMasked] = useState('');
  const [showCommandsHelp, setShowCommandsHelp] = useState(false);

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
        setHasBotToken(res.hasBotToken);
        setBotTokenMasked(res.botTokenMasked);
        setAllowedChatIds(res.allowedChatIds || '');
        setTargetUserEmail(res.targetUserEmail || user?.email || '');
        if (typeof res.aiEnabled === 'boolean') setAiEnabled(res.aiEnabled);
        if (res.aiProvider) setAiProvider(res.aiProvider);
        if (res.aiModel) setAiModel(res.aiModel);
        if (res.aiBaseUrl) setAiBaseUrl(res.aiBaseUrl);
        if (typeof res.hasAiApiKey === 'boolean') setHasAiApiKey(res.hasAiApiKey);
        if (res.aiApiKeyMasked) setAiApiKeyMasked(res.aiApiKeyMasked);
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
            aiEnabled,
            aiProvider,
            aiModel: aiModel.trim() || AI_PROVIDER_PRESETS[aiProvider].defaultModel,
            aiBaseUrl: aiBaseUrl.trim() || AI_PROVIDER_PRESETS[aiProvider].defaultBaseUrl,
            aiApiKey: aiApiKey.trim() || undefined,
          },
          maxRetries: 0,
          timeoutMs: 8000,
        }
      );
      setEnabled(res.enabled);
      setHasBotToken(res.hasBotToken);
      setBotTokenMasked(res.botTokenMasked);
      setBotToken('');
      if (typeof res.aiEnabled === 'boolean') setAiEnabled(res.aiEnabled);
      if (typeof res.hasAiApiKey === 'boolean') setHasAiApiKey(res.hasAiApiKey);
      if (res.aiApiKeyMasked !== undefined) setAiApiKeyMasked(res.aiApiKeyMasked);
      setAiApiKey('');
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
      setStatusMsg({
        ok: true,
        text: `Bot ${res.botUsername} ativado em Modo Direto (funciona em Tailscale privado, LAN e Docker)! Mande /start ou qualquer mensagem para ele no Telegram.`,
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

    // Save pending token/settings first if user typed a new token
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
      setStatusMsg({
        ok: true,
        text: `Bot ${res.botUsername} conectado e webhook ativado! Mande /start ou qualquer mensagem para ele no Telegram.`,
      });
    } catch (err) {
      setStatusMsg({ ok: false, text: toAppFailure(err).userMessage });
    } finally {
      setRegistering(false);
    }
  };

  return (
    <section
      className="p-4 sm:p-5 rounded-2xl border space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Send size={15} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <h3 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
            Bot do Telegram → Inbox
          </h3>
          <span
            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
              enabled && hasBotToken
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
            }`}
          >
            {enabled && hasBotToken ? 'Ativo' : 'Desativado'}
          </span>
        </div>
        <CardHelpTip text="Envie textos e links pelo Telegram para salvar automaticamente na sua Inbox do Zurea. O token é guardado no SQLite do seu servidor e nunca reexibido em claro." />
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

          {/* AI inside Telegram Bot */}
          <div
            className="p-3.5 rounded-xl border space-y-3"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
                  IA no Bot do Telegram (/ia, /nota, /resumir, /flashcards)
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                  className="accent-[var(--accent)] cursor-pointer"
                />
                <span>{aiEnabled ? 'Ativa' : 'Desativada'}</span>
              </label>
            </div>

            {aiEnabled && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[var(--text-muted)]">
                    Copie a IA já configurada acima com 1 clique ou defina um provedor para o servidor:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const localAi = loadAiConfig();
                      setAiProvider(localAi.provider);
                      setAiModel(localAi.model || AI_PROVIDER_PRESETS[localAi.provider].defaultModel);
                      setAiBaseUrl(localAi.baseUrl || AI_PROVIDER_PRESETS[localAi.provider].defaultBaseUrl);
                      if (localAi.apiKey) setAiApiKey(localAi.apiKey);
                      setStatusMsg({
                        ok: true,
                        text: `Configuração de ${AI_PROVIDER_PRESETS[localAi.provider].label} (${localAi.model}) copiada! Clique em "Salvar" para ativar no Bot.`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Copy size={12} style={{ color: 'var(--accent)' }} />
                    Usar mesma IA do Zurea
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      Provedor
                    </label>
                    <select
                      value={aiProvider}
                      onChange={(e) => {
                        const next = e.target.value as AiProviderId;
                        setAiProvider(next);
                        setAiModel(AI_PROVIDER_PRESETS[next].defaultModel);
                        setAiBaseUrl(AI_PROVIDER_PRESETS[next].defaultBaseUrl);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[]).map((id) => (
                        <option key={id} value={id}>
                          {AI_PROVIDER_PRESETS[id].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      Modelo
                    </label>
                    <input
                      type="text"
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      placeholder={AI_PROVIDER_PRESETS[aiProvider].defaultModel}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                  </div>
                </div>

                {AI_PROVIDER_PRESETS[aiProvider].requiresKey && (
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      Chave de API no servidor
                    </label>
                    <input
                      type="password"
                      value={aiApiKey}
                      onChange={(e) => setAiApiKey(e.target.value)}
                      placeholder={
                        hasAiApiKey
                          ? `Chave salva (${aiApiKeyMasked}) — vazio p/ manter`
                          : AI_PROVIDER_PRESETS[aiProvider].keyHint
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] font-mono bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Commands Cheat Sheet */}
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setShowCommandsHelp((v) => !v)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-[12px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span>Ver lista de comandos do Bot no Telegram</span>
              {showCommandsHelp ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showCommandsHelp && (
              <div
                className="px-3.5 pb-3 pt-1 text-[11.5px] text-[var(--text-secondary)] space-y-1 border-t"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div><code>/ajuda</code> — Lista todos os comandos</div>
                <div><code>Texto livre</code> — Salva direto na Inbox</div>
                <div><code>/diario texto</code> — Anexa na Nota de Hoje</div>
                <div><code>/tarefa texto</code> — Adiciona tarefa [ ] na Nota de Hoje</div>
                <div><code>/salvar Espaço | texto</code> — Salva em um espaço específico</div>
                <div><code>/buscar termo</code> — Busca nas suas notas</div>
                <div><code>/espacos</code> — Lista seus espaços</div>
                <div><code>/ia pergunta</code> — IA responde usando suas notas (RAG)</div>
                <div><code>/nota texto</code> — IA organiza e salva na Inbox</div>
                <div><code>/resumir título ou texto</code> — Resumo rápido com IA</div>
                <div><code>/flashcards tema</code> — Cria flashcards SM-2 no Zurea</div>
              </div>
            )}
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
