import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/print.css';
import App from './App';
import { installGlobalErrorHandlers } from './core/errors/globalErrorHandler';
import { initNativeShellIntegrations } from './core/platform/runtime';
import { installFlushOnExitListeners, registerPendingFlush } from './core/storage/flushOnExit';
import { flushAllPendingCaptures } from './core/history/historyTracker';

installGlobalErrorHandlers();
initNativeShellIntegrations();
installFlushOnExitListeners();
registerPendingFlush(() => flushAllPendingCaptures());

// Automatically mark <html> during native Ctrl+P so Toggles expand cleanly for print
if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', () => {
    document.documentElement.setAttribute('data-printing', 'true');
  });
  window.addEventListener('afterprint', () => {
    document.documentElement.removeAttribute('data-printing');
    document.documentElement.removeAttribute('data-print-hide-cover');
    document.documentElement.removeAttribute('data-print-hide-meta');
    document.documentElement.removeAttribute('data-print-expand-toggles');
    document.documentElement.removeAttribute('data-print-margin');
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
