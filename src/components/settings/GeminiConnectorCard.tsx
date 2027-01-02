import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../store/AuthContext';
import { httpRequest } from '../../core/http/httpClient';
import { buildApiUrl } from '../../core/config/apiConfig';
import { toAppFailure } from '../../core/errors/AppFailure';

interface ConnectorTokenItem {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  lastUsedAt: number | null;
  createdAt: number;
}

export const GeminiConnectorCard: React.FC = () => {
  const { user, isLocalMode, accessToken, refreshSession } = useAuth();
  const isConnected = Boolean(user && !isLocalMode && accessToken);

  const [tokens, setTokens] = useState<ConnectorTokenItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('Gemini CLI / Conector');
  const [allowWrite, setAllowWrite] = useState(true);
  const [justCreatedToken, setJustCreatedToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [guideTab, setGuideTab] = useState<'mcp' | 'rest'>('mcp');

  const mcpUrl = (() => {
    const u = buildApiUrl('/connectors/gemini/mcp');
    if (u.startsWith('http://') || u.startsWith('https://')) return u;
    if (typeof window !== 'undefined') return `${window.location.origin}${u}`;
    return u;
  })();

  const restBaseUrl = mcpUrl.replace(/\/mcp$/, '');
  const openApiUrl = `${restBaseUrl}/openapi.json`;

  const loadTokens = useCallback(async () => {
    if (!isConnected) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await httpRequest<{ tokens: ConnectorTokenItem[] }>('/connectors/gemini/tokens', {
        method: 'GET',
        accessToken,
        onUnauthorized: refreshSession,
        timeoutMs: 8000,
      });
      setTokens(res.tokens || []);
    } catch (err) {
      setErrorMsg(toAppFailure(err).userMessage);
    } finally {
      setLoading(false);
    }
  }, [isConnected, accessToken, refreshSession]);

  useEffect(() => {
    void loadTokens();
  }, [loadTokens]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    setErrorMsg(null);
    setJustCreatedToken(null);
    try {
      const scopes = allowWrite ? ['notes:read', 'notes:write'] : ['notes:read'];
      const res = await httpRequest<{
        id: string;
        name: string;
        token: string;
        tokenPrefix: string;
        scopes: string[];
        createdAt: number;
      }>('/connectors/gemini/tokens', {
        method: 'POST',
        body: { name: newName.trim(), scopes },
        accessToken,
        onUnauthorized: refreshSession,
        timeoutMs: 8000,
      });
      setJustCreatedToken(res.token);
      setNewName('');
      await loadTokens();
    } catch (err) {
      setErrorMsg(toAppFailure(err).userMessage);
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setErrorMsg(null);
    try {
      await httpRequest(`/connectors/gemini/tokens/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        accessToken,
        onUnauthorized: refreshSession,
        timeoutMs: 8000,
      });
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setErrorMsg(toAppFailure(err).userMessage);
    }
  };

  const displayToken = justCreatedToken || 'SEU_TOKEN_ZRC_AQUI';
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        zurea: {
          httpUrl: mcpUrl,
          headers: {
            Authorization: `Bearer ${displayToken}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <section
      className="zurea-card p-5 rounded-2xl border space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles size={19} />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
              Conector Gemini (MCP &amp; API)
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Conecte o Zurea ao <strong>Gemini CLI</strong>, <strong>Antigravity</strong> ou clientes MCP/HTTP para ler suas <strong>notas não restritas</strong> e salvar qualquer conversa do Gemini direto no Zurea no formato nativo do app.
            </p>
          </div>
        </div>
      </div>

      {/* Privacy guarantee banner */}
      <div
        className="p-3 rounded-xl border flex items-start gap-2.5 text-[12px] text-[var(--text-secondary)]"
        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
      >
        <ShieldCheck size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
        <span>
          <strong>Isolamento garantido no servidor:</strong> notas do <strong>Cofre Privado</strong>, notas/espaços marcados como <em>bloqueados para IA</em>, conteúdos criptografados e itens na lixeira <strong>nunca</strong> são expostos ao conector.
        </span>
      </div>

      {!isConnected ? (
        <div
          className="p-3.5 rounded-xl border text-[12.5px] text-[var(--text-secondary)]"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          Conecte-se a um servidor Zurea em <strong>Usuários &amp; Sincronização</strong> para gerar tokens do conector MCP/API. No modo 100% local, você ainda pode salvar qualquer chat do Gemini direto pelo botão <strong>Assistente IA → Salvar conversa / Importar chat</strong>.
        </div>
      ) : (
        <>
          {/* Create new token */}
          <form onSubmit={handleCreateToken} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do conector (ex: Gemini CLI Notebook)"
                className="flex-1 min-h-[44px] px-3 rounded-xl border text-[13.5px] text-[var(--text-primary)] outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                required
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl text-[13px] font-semibold text-white shrink-0 disabled:opacity-60 cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                {creating ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Gerar token
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={allowWrite}
                onChange={(e) => setAllowWrite(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              Permitir salvar conversas do Gemini diretamente como notas no Zurea (<code>notes:write</code>)
            </label>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-[12.5px] text-red-600 dark:text-red-400"
            >
              {errorMsg}
            </div>
          )}

          {/* Newly created raw token (shown once) */}
          {justCreatedToken && (
            <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2">
              <div className="text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                Token gerado! Copie agora — ele não será exibido novamente:
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-black/30 text-[12px] font-mono break-all text-[var(--text-primary)]">
                  {justCreatedToken}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy('raw-token', justCreatedToken)}
                  className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white text-[12px] font-semibold shrink-0 cursor-pointer"
                >
                  {copiedKey === 'raw-token' ? <Check size={13} /> : <Copy size={13} />}
                  {copiedKey === 'raw-token' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>
          )}

          {/* Active tokens list */}
          <div className="space-y-2">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tokens ativos ({tokens.length})
            </div>
            {loading ? (
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)] py-2">
                <Loader2 size={14} className="animate-spin" /> Carregando tokens...
              </div>
            ) : tokens.length === 0 ? (
              <div className="text-[12.5px] text-[var(--text-muted)]">
                Nenhum token criado ainda. Gere um token acima para conectar o Gemini.
              </div>
            ) : (
              <div className="space-y-1.5">
                {tokens.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <KeyRound size={13} style={{ color: 'var(--accent)' }} />
                        <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                          {t.name}
                        </span>
                        <code className="text-[11px] font-mono text-[var(--text-muted)]">
                          {t.tokenPrefix}•••
                        </code>
                      </div>
                      <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                        Permissões: {t.scopes.join(', ')}
                        {t.lastUsedAt
                          ? ` · Último uso: ${new Date(t.lastUsedAt).toLocaleString('pt-BR')}`
                          : ' · Nunca usado'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevoke(t.id)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-[12px] font-medium cursor-pointer"
                    >
                      <Trash2 size={13} /> Revogar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ready-to-copy MCP / REST config */}
          <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGuideTab('mcp')}
                className="px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer"
                style={
                  guideTab === 'mcp'
                    ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                MCP (Gemini CLI / Antigravity)
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('rest')}
                className="px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer"
                style={
                  guideTab === 'rest'
                    ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                API REST / OpenAPI
              </button>
            </div>

            {guideTab === 'mcp' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                  <span>
                    Adicione ao <code>~/.gemini/settings.json</code> (ferramentas:{' '}
                    <code>zurea_list_spaces</code>, <code>zurea_search_notes</code>,{' '}
                    <code>zurea_read_note</code>, <code>zurea_save_gemini_chat</code>):
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('mcp-json', mcpConfigJson)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {copiedKey === 'mcp-json' ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey === 'mcp-json' ? 'Copiado' : 'Copiar JSON'}
                  </button>
                </div>
                <pre
                  className="p-3 rounded-xl border text-[11.5px] font-mono overflow-x-auto text-[var(--text-primary)]"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  {mcpConfigJson}
                </pre>
              </div>
            ) : (
              <div
                className="p-3 rounded-xl border space-y-2 text-[12px] text-[var(--text-secondary)]"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    OpenAPI 3.1: <code className="text-[var(--text-primary)]">{openApiUrl}</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('openapi', openApiUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {copiedKey === 'openapi' ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey === 'openapi' ? 'Copiado' : 'Copiar URL'}
                  </button>
                </div>
                <ul className="space-y-1 font-mono text-[11.5px] text-[var(--text-primary)]">
                  <li>GET {restBaseUrl}/spaces</li>
                  <li>GET {restBaseUrl}/notes?q=termo</li>
                  <li>GET {restBaseUrl}/notes/:id</li>
                  <li>POST {restBaseUrl}/save-chat</li>
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
