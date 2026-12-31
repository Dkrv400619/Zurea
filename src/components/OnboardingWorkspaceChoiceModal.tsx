import React, { useState } from 'react';
import { BookOpen, FolderPlus, Loader2, Sparkles } from 'lucide-react';
import { ZureaLogo } from './ZureaLogo';

export interface OnboardingWorkspaceChoiceModalProps {
  userName?: string;
  onSelect: (mode: 'demo' | 'empty', includeTutorials: boolean) => Promise<void>;
}

export const OnboardingWorkspaceChoiceModal: React.FC<OnboardingWorkspaceChoiceModalProps> = ({
  userName,
  onSelect,
}) => {
  const [includeTutorials, setIncludeTutorials] = useState(true);
  const [busyMode, setBusyMode] = useState<'demo' | 'empty' | null>(null);

  const handleChoose = async (mode: 'demo' | 'empty') => {
    setBusyMode(mode);
    try {
      await onSelect(mode, includeTutorials);
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escolha inicial do workspace"
      className="fixed inset-0 z-[9994] flex items-center justify-center safe-area-x safe-area-top safe-area-bottom py-6 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div
        className="w-full max-w-lg rounded-[var(--ds-radius-sheet)] border p-6 space-y-6 my-auto"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex flex-col items-center text-center gap-2">
          <ZureaLogo size={42} />
          <div>
            <h2 className="ds-h2 text-[var(--text-primary)]">
              {userName && userName !== 'Workspace Local'
                ? `Bem-vindo ao Zurea, ${userName}!`
                : 'Bem-vindo ao Zurea!'}
            </h2>
            <p className="text-[0.875rem] text-[var(--text-secondary)] mt-1">
              Escolha como deseja iniciar seu workspace. Você pode alterar ou restaurar isso a qualquer momento nas Configurações.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => handleChoose('demo')}
            className="p-4 rounded-xl border text-left space-y-2 hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer disabled:opacity-60 flex flex-col justify-between"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <div className="space-y-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {busyMode === 'demo' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Sparkles size={18} />
                )}
              </div>
              <div className="text-[14px] font-bold text-[var(--text-primary)]">
                Dados de Demonstração
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                Vem com exemplos prontos de <strong>Projetos &amp; Tarefas</strong> (Kanban, Calendário e Rollup), <strong>Base de Conhecimento</strong> e <strong>Hábitos</strong>.
              </p>
            </div>
            <div
              className="pt-2 text-[12px] font-semibold"
              style={{ color: 'var(--accent)' }}
            >
              Iniciar com exemplos →
            </div>
          </button>

          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => handleChoose('empty')}
            className="p-4 rounded-xl border text-left space-y-2 hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer disabled:opacity-60 flex flex-col justify-between"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <div className="space-y-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                {busyMode === 'empty' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <FolderPlus size={18} />
                )}
              </div>
              <div className="text-[14px] font-bold text-[var(--text-primary)]">
                Começar Zerado
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                Workspace 100% em branco e organizado para você criar seus próprios espaços, notas e bancos de dados do zero.
              </p>
            </div>
            <div className="pt-2 text-[12px] font-semibold text-[var(--text-secondary)]">
              Iniciar em branco →
            </div>
          </button>
        </div>

        {/* Optional Tutoriais toggle */}
        <label
          className="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer select-none"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <input
            type="checkbox"
            checked={includeTutorials}
            disabled={busyMode !== null}
            onChange={(e) => setIncludeTutorials(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)] cursor-pointer"
          />
          <div className="space-y-0.5 text-[12px]">
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <BookOpen size={13.5} style={{ color: 'var(--accent)' }} />
              Incluir espaço Tutoriais (12 guias interativos)
            </div>
            <div className="text-[var(--text-secondary)]">
              Você pode excluir o espaço Tutoriais quando quiser pela barra lateral e restaurá-lo a qualquer momento em <strong>Configurações → Geral &amp; Dados</strong>.
            </div>
          </div>
        </label>
      </div>
    </div>
  );
};
