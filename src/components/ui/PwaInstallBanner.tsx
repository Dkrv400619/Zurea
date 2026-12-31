import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePwa } from '../../hooks/usePwa';

/**
 * Discreet, dismissible PWA install banner.
 * - Android / Chrome / Edge: triggers native `beforeinstallprompt`.
 * - iOS Safari: shows clear "Compartilhar > Adicionar à Tela de Início" instructions.
 */
export const PwaInstallBanner: React.FC = () => {
  const {
    canInstall,
    isIosSafari,
    isInstalled,
    installDismissed,
    dismissInstallPrompt,
    promptInstall,
  } = usePwa();
  const [installing, setInstalling] = useState(false);

  if (isInstalled || installDismissed || (!canInstall && !isIosSafari)) {
    return null;
  }

  const handleInstall = async () => {
    setInstalling(true);
    try {
      await promptInstall();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      aria-label="Instalar aplicativo"
      className="zurea-no-print rounded-[var(--ds-radius-card)] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span
          className="w-10 h-10 rounded-[var(--ds-radius-control)] flex items-center justify-center shrink-0"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          aria-hidden="true"
        >
          {isIosSafari ? <Share size={18} /> : <Download size={18} />}
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="text-[0.875rem] font-semibold text-[var(--text-primary)]">
            Instalar Zurea no dispositivo
          </div>
          {isIosSafari ? (
            <p className="text-[0.875rem] text-[var(--text-secondary)]">
              No Safari, toque em <strong>Compartilhar</strong> e depois em{' '}
              <strong>Adicionar à Tela de Início</strong>.
            </p>
          ) : (
            <p className="text-[0.875rem] text-[var(--text-secondary)]">
              Acesse em tela cheia e use 100% offline direto da tela inicial.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 justify-end">
        {canInstall && !isIosSafari && (
          <button
            type="button"
            disabled={installing}
            onClick={handleInstall}
            className="min-h-[48px] px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold cursor-pointer transition-colors disabled:opacity-60"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            {installing ? 'Instalando...' : 'Instalar app'}
          </button>
        )}
        <button
          type="button"
          onClick={dismissInstallPrompt}
          aria-label="Dispensar convite de instalação"
          title="Dispensar"
          className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <X size={18} />
        </button>
      </div>
    </aside>
  );
};
