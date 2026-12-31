import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePwa } from '../hooks/usePwa';
import { detectPlatformRuntime } from '../core/platform/runtime';

const DISMISS_KEY = 'zurea_pwa_install_dismissed_at';
const DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export const PwaInstallPrompt: React.FC = () => {
  const { canInstall, isInstalled, promptInstall } = usePwa();
  const [dismissed, setDismissed] = useState<boolean>(() => wasRecentlyDismissed());
  const [installing, setInstalling] = useState(false);
  const [iosGuide, setIosGuide] = useState(false);

  const isNative = detectPlatformRuntime() !== 'web-pwa';

  useEffect(() => {
    setIosGuide(isIosSafari() && !isInstalled && !isNative);
  }, [isInstalled, isNative]);

  if (dismissed || isInstalled || isNative) return null;
  if (!canInstall && !iosGuide) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'dismissed') {
        handleDismiss();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      role="region"
      aria-label="Instalar aplicativo Zurea"
      className="zurea-no-print zurea-toast-enter fixed bottom-[4.75rem] md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-[14px] border p-3 flex items-center gap-3"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        aria-hidden="true"
      >
        {canInstall ? <Download size={18} /> : <Share size={18} />}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[0.875rem] font-semibold text-[var(--text-primary)] leading-snug">
          Instalar o Zurea
        </div>
        <p className="text-[0.75rem] text-[var(--text-secondary)] leading-snug mt-0.5">
          {canInstall
            ? 'Acesse mais rápido e use offline direto da tela inicial.'
            : 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.'}
        </p>
      </div>

      {canInstall && (
        <button
          type="button"
          disabled={installing}
          onClick={handleInstall}
          className="min-h-[48px] px-3.5 rounded-lg text-[0.875rem] font-semibold shrink-0 cursor-pointer disabled:opacity-60"
          style={{
            background: 'var(--accent)',
            color: 'var(--accent-foreground, #ffffff)',
          }}
        >
          {installing ? 'Abrindo...' : 'Instalar'}
        </button>
      )}

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dispensar convite de instalação"
        className="min-w-[48px] min-h-[48px] -mr-1 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
      >
        <X size={18} />
      </button>
    </aside>
  );
};
