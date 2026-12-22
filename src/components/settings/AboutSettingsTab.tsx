import React from 'react';
import { Check, Copy, ExternalLink, GitBranch } from 'lucide-react';
import { ZureaLogo } from '../ZureaLogo';

export interface AboutSettingsTabProps {
  isInstalled: boolean;
  onCopyVersion: (text: string) => void;
}

export const AboutSettingsTab: React.FC<AboutSettingsTabProps> = React.memo(
  ({ isInstalled, onCopyVersion }) => {
    const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.5.0';
    const gitCommit = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : '';
    const repoUrl = (
      (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined) ||
      'https://github.com/Dkrv400619/Zurea'
    ).replace(/\/+$/, '');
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
      </>
    );
  }
);

AboutSettingsTab.displayName = 'AboutSettingsTab';
