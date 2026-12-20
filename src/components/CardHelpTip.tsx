import React, { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface CardHelpTipProps {
  text: React.ReactNode;
  label?: string;
}

/**
 * Compact "?" button placed in card headers across Settings.
 * Keeps cards clean and uncluttered while keeping full explanations 1 tap away.
 */
export const CardHelpTip: React.FC<CardHelpTipProps> = ({
  text,
  label = 'Ver detalhes',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-flex flex-col items-end">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={`w-6 h-6 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          open
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-active)]'
            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <HelpCircle size={13} />
      </button>

      {open && (
        <div
          role="note"
          className="mt-2 w-[min(280px,78vw)] sm:w-72 p-3 rounded-xl border shadow-lg text-[12px] leading-relaxed text-[var(--text-secondary)] z-20 absolute right-0 top-full text-left"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">{text}</div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar ajuda"
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
