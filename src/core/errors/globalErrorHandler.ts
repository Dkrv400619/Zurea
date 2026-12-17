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
const DEDUPE_WINDOW_MS = 4000;
const errorLogBuffer: LoggedError[] = [];
const listeners = new Set<(failure: AppFailure) => void>();
const logListeners = new Set<() => void>();
let lastNotifiedKey = '';
let lastNotifiedAt = 0;

const IGNORED_NOISE_PATTERNS = [
  /ResizeObserver loop/i,
  /Script error\.?$/i,
];

function isIgnorableNoise(message: string): boolean {
  return IGNORED_NOISE_PATTERNS.some((rx) => rx.test(message));
}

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

  // Ignore benign browser layout warnings that should never alarm the user
  if (isIgnorableNoise(failure.technicalMessage)) {
    return failure;
  }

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
  logListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });

  if (import.meta.env.DEV) {
    console.warn(`[Zurea:${entry.code}]${context ? ` (${context})` : ''}`, entry.technicalMessage);
  }

  if (notifyUi) {
    const now = Date.now();
    const dedupeKey = `${failure.code}:${failure.userMessage}`;
    if (dedupeKey !== lastNotifiedKey || now - lastNotifiedAt > DEDUPE_WINDOW_MS) {
      lastNotifiedKey = dedupeKey;
      lastNotifiedAt = now;
      listeners.forEach((fn) => {
        try {
          fn(failure);
        } catch {
          // Avoid recursive error loops
        }
      });
    }
  }

  return failure;
}

export function subscribeGlobalFailures(listener: (failure: AppFailure) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeErrorLogs(listener: () => void): () => void {
  logListeners.add(listener);
  return () => {
    logListeners.delete(listener);
  };
}

export function getRecentErrorLogs(): readonly LoggedError[] {
  return errorLogBuffer;
}

export function clearErrorLogs(): void {
  errorLogBuffer.length = 0;
  logListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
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
