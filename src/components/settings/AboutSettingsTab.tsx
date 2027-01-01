import React, { useState } from 'react';
import {
  Check,
  Cookie,
  Copy,
  ExternalLink,
  GitBranch,
  Loader2,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ZureaLogo } from '../ZureaLogo';
import { LegalDocsModal, LegalDocTab } from '../LegalDocsModal';
import { useAuth } from '../../store/AuthContext';
import { toAppFailure } from '../../core/errors/AppFailure';

export interface AboutSettingsTabProps {
  isInstalled: boolean;
  onCopyVersion: (text: string) => void;
}

export const AboutSettingsTab: React.FC<AboutSettingsTabProps> = React.memo(
  ({ isInstalled, onCopyVersion }) => {
    const { user, isLocalMode, accessToken, deleteAccount } = useAuth();
    const [legalTab, setLegalTab] = useState<LegalDocTab | null>(null);
    const [showDeleteForm, setShowDeleteForm] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [deletingAccount, setDeletingAccount] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const canDeleteServerAccount = Boolean(user && !isLocalMode && accessToken);

    const handleDeleteAccount = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!deletePassword) {
        setDeleteError('Informe sua senha atual para confirmar a exclusão.');
        return;
      }
      setDeleteError(null);
      setDeletingAccount(true);
      try {
        await deleteAccount(deletePassword);
      } catch (err) {
        setDeleteError(toAppFailure(err).userMessage);
      } finally {
        setDeletingAccount(false);
      }
    };

    const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.5.0';
    const gitCommit = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : '';
    const repoUrl = (
      (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined) ||
      'https://github.com/Dkrv400619/Zurea'
    ).replace(/\/+$/, '');
    const operatorName = ((import.meta.env.VITE_OPERATOR_NAME as string | undefined) || '').trim();
    const operatorDocument = ((import.meta.env.VITE_OPERATOR_DOCUMENT as string | undefined) || '').trim();
    const supportEmail = ((import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || '').trim();
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    const isCapacitor = typeof window !== 'undefined' && 'Capacitor' in window;
    const runtimeLabel = isTauri
      ? 'Desktop Nativo (Tauri v2)'
      : isCapacitor
        ? 'Mobile Nativo (Android Capacitor)'
        : isInstalled
          ? 'PWA Instalado (Standalone)'
          : 'Navegador Web';

    return (
      <>
        <div>
          <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)]">
            Sobre o Zurea
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            Informações da versão, ambiente de execução, arquitetura e código aberto.
          </p>
        </div>

        {/* Hero Card */}
        <section
          className="zurea-card p-5 rounded-2xl border space-y-4"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ZureaLogo size={46} />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[17px] font-bold text-[var(--text-primary)]">Zurea</h2>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    v{appVersion}
                  </span>
                  {gitCommit && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono text-[var(--text-muted)] border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                      title="Commit Git atual"
                    >
                      <GitBranch size={11} />
                      {gitCommit}
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                  Workspace local-first com notas ricas, bases de dados, grafo, IA nativa e cofre criptografado.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const text = `Zurea v${appVersion}${gitCommit ? ` (${gitCommit})` : ''} · ${runtimeLabel}`;
                onCopyVersion(text);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Copy size={13} />
              <span>Copiar versão</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] text-[var(--text-muted)]">Versão Git</div>
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                v{appVersion}
              </div>
            </div>
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] text-[var(--text-muted)]">Plataforma</div>
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                {runtimeLabel}
              </div>
            </div>
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] text-[var(--text-muted)]">Licença</div>
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)] mt-0.5">
                Open Source (MIT)
              </div>
            </div>
          </div>
        </section>

        {/* Destaques da Arquitetura */}
        <section
          className="zurea-card p-5 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Destaques da Versão v{appVersion}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12.5px] text-[var(--text-secondary)]">
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>Armazenamento Local-First (IndexedDB + sincronização opcional self-hosted)</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>Suíte completa de IA (Gemini, OpenAI, Groq, Ollama), RAG semântico e flashcards</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>Cofre Privado com criptografia real AES-256-GCM e desbloqueio biométrico</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>Bases de dados com Tabela, Kanban, Calendário, Timeline, Rollups e Fórmulas</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>11 paletas de temas, 12 cores de acento e personalização de títulos H1–H4</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <span>Exportação PDF multipágina, Markdown (.zip), Localizar e Substituir com Regex</span>
            </li>
          </ul>
        </section>

        {/* Links Oficiais */}
        <section
          className="zurea-card p-5 rounded-2xl border divide-y divide-[var(--border-subtle)]"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                Repositório no GitHub
              </div>
              <div className="text-[12px] text-[var(--text-muted)] truncate">{repoUrl}</div>
            </div>
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <ExternalLink size={13} /> Abrir GitHub
            </a>
          </div>
          <div className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                Notas de Versão (Releases)
              </div>
              <div className="text-[12px] text-[var(--text-muted)]">
                Acompanhe atualizações e downloads para Windows, Linux e Android
              </div>
            </div>
            <a
              href={`${repoUrl}/releases`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <ExternalLink size={13} /> Ver Releases
            </a>
          </div>
          <div className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                Reportar Problema ou Sugestão
              </div>
              <div className="text-[12px] text-[var(--text-muted)]">
                Abra uma issue para bugs ou melhorias
              </div>
            </div>
            <a
              href={`${repoUrl}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <ExternalLink size={13} /> Abrir Issue
            </a>
          </div>
        </section>

        {/* Privacidade, Termos & Direitos do Titular (LGPD) */}
        <section
          className="zurea-card p-5 rounded-2xl border space-y-4"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Privacidade, Conformidade & LGPD
            </div>
            <p className="text-[12.5px] text-[var(--text-secondary)] mt-1">
              Consulte nossos documentos legais ou exerça seus direitos como titular de dados (Lei nº 13.709/2018).
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLegalTab('privacy')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <ShieldCheck size={14} style={{ color: 'var(--accent)' }} />
              Política de Privacidade
            </button>
            <button
              type="button"
              onClick={() => setLegalTab('cookies')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Cookie size={14} style={{ color: 'var(--accent)' }} />
              Política de Cookies
            </button>
            <button
              type="button"
              onClick={() => setLegalTab('terms')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Scale size={14} style={{ color: 'var(--accent)' }} />
              Termos de Uso
            </button>
          </div>

          <div
            className="p-3 rounded-xl border text-[12px] text-[var(--text-secondary)] space-y-1"
            style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="font-semibold text-[var(--text-primary)]">
              Identificação do Operador / Canal de Suporte e DPO
            </div>
            {operatorName || operatorDocument || supportEmail ? (
              <div className="space-y-0.5">
                {operatorName && <div>Responsável: {operatorName}</div>}
                {operatorDocument && <div>CNPJ/CPF: {operatorDocument}</div>}
                {supportEmail && (
                  <div>
                    Contato / Encarregado (DPO):{' '}
                    <a
                      href={`mailto:${supportEmail}`}
                      className="underline font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      {supportEmail}
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div>
                Instância open-source (licença MIT). No modo self-hosted, o administrador do servidor configurado é o controlador dos dados e canal de suporte/DPO.
              </div>
            )}
          </div>

          {canDeleteServerAccount && (
            <div
              className="pt-4 border-t space-y-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-red-600 dark:text-red-400">
                    Excluir minha conta e dados (LGPD Art. 18, VI)
                  </div>
                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    Remove permanentemente sua conta ({user?.email}), workspaces sincronizados, versões de documentos, sessões e anexos no servidor. Ação irreversível.
                  </p>
                </div>
                {!showDeleteForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteForm(true);
                      setDeleteError(null);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-semibold text-red-600 dark:text-red-400 border-red-500/40 bg-red-500/10 hover:bg-red-500/20 shrink-0 cursor-pointer"
                  >
                    <Trash2 size={14} /> Excluir conta
                  </button>
                )}
              </div>

              {showDeleteForm && (
                <form
                  onSubmit={handleDeleteAccount}
                  className="p-3.5 rounded-xl border border-red-500/35 bg-red-500/5 space-y-3"
                >
                  <label
                    htmlFor="zurea-delete-account-pw"
                    className="block text-[12.5px] font-medium text-[var(--text-primary)]"
                  >
                    Digite sua senha atual para confirmar a exclusão definitiva:
                  </label>
                  <input
                    id="zurea-delete-account-pw"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Sua senha atual"
                    className="w-full min-h-[48px] px-3 rounded-[var(--ds-radius-control)] border text-[1rem] text-[var(--text-primary)] outline-none"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                    required
                  />
                  {deleteError && (
                    <div
                      role="alert"
                      className="text-[12.5px] font-medium text-red-600 dark:text-red-400"
                    >
                      {deleteError}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={deletingAccount}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {deletingAccount && <Loader2 size={14} className="animate-spin" />}
                      Confirmar exclusão definitiva
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => {
                        setShowDeleteForm(false);
                        setDeletePassword('');
                        setDeleteError(null);
                      }}
                      className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>

        <LegalDocsModal
          open={legalTab !== null}
          initialTab={legalTab ?? 'privacy'}
          onClose={() => setLegalTab(null)}
        />
      </>
    );
  }
);

AboutSettingsTab.displayName = 'AboutSettingsTab';
