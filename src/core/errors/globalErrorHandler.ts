import { AppFailure, toAppFailure } from './AppFailure';

export interface LoggedError {
  id: string;
  timestamp: string;
  code: string;
  technicalMessage: string;
  userMessage: string;
  context?: string;
}

const MAX_LOG_ENTRIES = 50;
const errorLogBuffer: LoggedError[] = [];
const listeners = new Set<(failure: AppFailure) => void>();

const SENSITIVE_PATTERNS = [
  /(password|senha|token|secret|authorization|cookie|jwt|key)\s*[:=]\s*[^\s,;}"']+/gi,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
];

export function sanitizeForLog(input: string): string {
  let out = input;
  for (const rx of SENSITIVE_PATTERNS) {
    out = out.replace(rx, '[REDACTED]');
  }
  return out;
}

export function reportFailure(error: unknown, context?: string, notifyUi = false): AppFailure {
  const failure = toAppFailure(error);
  const entry: LoggedError = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    code: failure.code,
    technicalMessage: sanitizeForLog(failure.technicalMessage),
    userMessage: failure.userMessage,
    context,
  };

  errorLogBuffer.unshift(entry);
  if (errorLogBuffer.length > MAX_LOG_ENTRIES) {
    errorLogBuffer.length = MAX_LOG_ENTRIES;
  }

  if (import.meta.env.DEV) {
    console.warn(`[Zurea:${entry.code}]${context ? ` (${context})` : ''}`, entry.technicalMessage);
  }

  if (notifyUi) {
    listeners.forEach((fn) => {
      try {
        fn(failure);
      } catch {
        // Avoid recursive error loops
      }
    });
  }

  return failure;
}

export function subscribeGlobalFailures(listener: (failure: AppFailure) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRecentErrorLogs(): readonly LoggedError[] {
  return errorLogBuffer;
}

let installed = false;

export function installGlobalErrorHandlers(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    const err = event.error ?? new Error(event.message || 'Erro de script não capturado');
    reportFailure(err, 'window.error', true);
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportFailure(event.reason, 'unhandledrejection', true);
  });
}
