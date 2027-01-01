import React, { useEffect, useState } from 'react';
import { Cookie, FileText, ShieldCheck, X } from 'lucide-react';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';

export type LegalDocTab = 'privacy' | 'cookies' | 'terms';

export const CURRENT_PRIVACY_VERSION = '2026-01';

export interface LegalDocsModalProps {
  open: boolean;
  initialTab?: LegalDocTab;
  onClose: () => void;
}

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({
  open,
  initialTab = 'privacy',
  onClose,
}) => {
  const [tab, setTab] = useState<LegalDocTab>(initialTab);

  useOverlayBackHandler(open, onClose);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Documentos legais e privacidade"
      className="zurea-backdrop-enter fixed inset-0 z-[9996] bg-black/60 backdrop-blur-xs flex items-center justify-center safe-area-x safe-area-top safe-area-bottom py-6 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zurea-modal-enter w-full max-w-2xl max-h-[85dvh] rounded-[var(--ds-radius-sheet)] border flex flex-col overflow-hidden"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <h2 className="ds-h3 text-[var(--text-primary)] truncate">
              Privacidade, Cookies e Termos de Uso
            </h2>
            <p className="text-[0.75rem] text-[var(--text-muted)]">
              Versão {CURRENT_PRIVACY_VERSION} · Conformidade LGPD (Lei nº 13.709/2018) e Marco Civil
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar documentos legais"
            className="min-w-[48px] min-h-[48px] -mr-2 rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center gap-2 shrink-0"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              { id: 'privacy', label: 'Privacidade (LGPD)', icon: <ShieldCheck size={16} /> },
              { id: 'cookies', label: 'Cookies', icon: <Cookie size={16} /> },
              { id: 'terms', label: 'Termos de Uso', icon: <FileText size={16} /> },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] px-3.5 rounded-[var(--ds-radius-control)] text-[0.875rem] inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold border'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={active ? { borderColor: 'var(--border-subtle)' } : undefined}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-[0.9375rem] leading-[1.6] text-[var(--text-secondary)]">
          {tab === 'privacy' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  1. Arquitetura Local-First e Minimização de Dados
                </h3>
                <p>
                  O <strong>Zurea</strong> foi projetado para funcionar 100% localmente no seu
                  dispositivo (sem conta e sem envio de dados a terceiros). Caso você conecte o app
                  a um servidor de sincronização Zurea, coletamos apenas os dados estritamente
                  necessários para autenticação e sincronização: <strong>nome</strong>,{' '}
                  <strong>e-mail</strong>, <strong>hash criptográfico de senha (bcrypt)</strong> e o
                  conteúdo do seu workspace.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  2. Criptografia e Cofre Zero-Knowledge
                </h3>
                <p>
                  Notas e espaços protegidos no <strong>Cofre Privado</strong> são cifrados no
                  dispositivo com <strong>PBKDF2-SHA256 (310.000 iterações) + AES-256-GCM</strong>{' '}
                  antes de serem gravados no IndexedDB ou enviados ao servidor. A chave do cofre
                  nunca é enviada ao servidor.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  3. Operadores e Integrações Opcionais (IA e Telegram)
                </h3>
                <p>
                  Os recursos de Inteligência Artificial (Google Gemini, OpenAI, Groq ou Ollama
                  local) e o Bot do Telegram são <strong>100% opcionais</strong> e só funcionam
                  quando configurados explicitamente por você com sua própria chave de API (BYOK).
                  Notas marcadas com <em>Desativar IA</em> ou trancadas no Cofre nunca são enviadas
                  a provedores de IA.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  4. Retenção e Direitos do Titular (LGPD — Art. 18)
                </h3>
                <p>
                  Versões diárias de documentos são mantidas por até <strong>15 dias</strong> e
                  backups automáticos no servidor são limitados aos últimos{' '}
                  <strong>30 snapshots</strong>. Você pode, a qualquer momento, consultar, corrigir,
                  exportar integralmente seus dados (Backup Completo <code>.zip</code> / Markdown) e{' '}
                  <strong>excluir definitivamente sua conta e todos os seus dados</strong> em{' '}
                  <strong>Configurações → Sobre o App</strong>.
                </p>
              </section>
            </>
          )}

          {tab === 'cookies' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  1. Zero Cookies de Rastreamento ou Publicidade
                </h3>
                <p>
                  O Zurea <strong>não utiliza</strong> cookies de marketing, publicidade, analytics
                  de terceiros ou rastreadores entre sites.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  2. Cookie Estritamente Necessário de Sessão
                </h3>
                <p>
                  Quando conectado a um servidor Zurea pelo navegador, utilizamos apenas o cookie
                  estritamente necessário <code>zurea_refresh_token</code> (marcado como{' '}
                  <code>HttpOnly</code>, <code>Secure</code> em produção e <code>SameSite=Strict</code>
                  ) exclusivamente para manter sua sessão autenticada de forma segura.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  3. Armazenamento Local (IndexedDB e localStorage)
                </h3>
                <p>
                  Usamos o <code>IndexedDB</code> do navegador para guardar suas notas, bases de
                  dados e anexos offline, e o <code>localStorage</code> para preferências visuais
                  (tema, idioma, barra mobile). Você pode apagar todos os dados locais a qualquer
                  momento em <strong>Configurações → Geral &amp; Dados</strong>.
                </p>
              </section>
            </>
          )}

          {tab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  1. Licença e Uso do Software
                </h3>
                <p>
                  O Zurea é distribuído sob a licença de código aberto <strong>MIT</strong>. Você
                  mantém 100% da propriedade intelectual sobre todo conteúdo, notas, arquivos e
                  bases de dados criados ou importados no aplicativo.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  2. Transparência sobre Inteligência Artificial
                </h3>
                <p>
                  Respostas geradas pelo Assistente de IA utilizam modelos de linguagem externos ou
                  locais escolhidos por você e podem conter imprecisões ou alucinações. Revise
                  sempre informações críticas antes de tomar decisões profissionais, jurídicas ou
                  médicas.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">
                  3. Responsabilidade pelo Servidor Self-Hosted e Encerramento
                </h3>
                <p>
                  Quando hospedado em servidor próprio, o administrador da instância é o controlador
                  dos dados armazenados no respectivo servidor. Você pode encerrar sua conta e
                  remover permanentemente seus dados a qualquer momento sem custos ou barreiras.
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex justify-end shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
