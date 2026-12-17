export type FailureCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'AUTH_UNAUTHORIZED'
  | 'AUTH_FORBIDDEN'
  | 'AUTH_LOCKED'
  | 'STORAGE_ERROR'
  | 'CRYPTO_ERROR'
  | 'VALIDATION_ERROR'
  | 'CONFLICT_ERROR'
  | 'UNKNOWN_ERROR';

export class AppFailure extends Error {
  public readonly code: FailureCode;
  public readonly userMessage: string;
  public readonly technicalMessage: string;
  public readonly statusCode?: number;
  public readonly retryable: boolean;
  public readonly cause?: unknown;

  constructor(params: {
    code: FailureCode;
    userMessage: string;
    technicalMessage: string;
    statusCode?: number;
    retryable?: boolean;
    cause?: unknown;
  }) {
    super(params.technicalMessage);
    this.name = new.target.name;
    this.code = params.code;
    this.userMessage = params.userMessage;
    this.technicalMessage = params.technicalMessage;
    this.statusCode = params.statusCode;
    this.retryable = params.retryable ?? false;
    this.cause = params.cause;
  }
}

export class NetworkFailure extends AppFailure {
  constructor(
    technicalMessage: string,
    userMessage = 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    statusCode?: number,
    cause?: unknown
  ) {
    super({
      code: statusCode === 408 ? 'TIMEOUT' : 'NETWORK_ERROR',
      userMessage,
      technicalMessage,
      statusCode,
      retryable: true,
      cause,
    });
  }
}

export class AuthFailure extends AppFailure {
  constructor(
    technicalMessage: string,
    userMessage = 'Sua sessão expirou ou suas credenciais são inválidas.',
    statusCode = 401,
    code: 'AUTH_UNAUTHORIZED' | 'AUTH_FORBIDDEN' | 'AUTH_LOCKED' = 'AUTH_UNAUTHORIZED',
    cause?: unknown
  ) {
    super({
      code,
      userMessage,
      technicalMessage,
      statusCode,
      retryable: false,
      cause,
    });
  }
}

export class StorageFailure extends AppFailure {
  constructor(
    technicalMessage: string,
    userMessage = 'Erro ao acessar o armazenamento local. Tente novamente ou verifique o espaço do navegador.',
    cause?: unknown
  ) {
    super({
      code: 'STORAGE_ERROR',
      userMessage,
      technicalMessage,
      retryable: true,
      cause,
    });
  }
}

export class CryptoFailure extends AppFailure {
  constructor(
    technicalMessage: string,
    userMessage = 'Não foi possível criptografar ou descriptografar seus dados locais.',
    cause?: unknown
  ) {
    super({
      code: 'CRYPTO_ERROR',
      userMessage,
      technicalMessage,
      retryable: false,
      cause,
    });
  }
}

export class ValidationFailure extends AppFailure {
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    technicalMessage: string,
    userMessage = 'Verifique os campos preenchidos e tente novamente.',
    fieldErrors?: Record<string, string>,
    cause?: unknown
  ) {
    super({
      code: 'VALIDATION_ERROR',
      userMessage,
      technicalMessage,
      statusCode: 400,
      retryable: false,
      cause,
    });
    this.fieldErrors = fieldErrors;
  }
}

export class ConflictFailure extends AppFailure {
  constructor(
    technicalMessage: string,
    userMessage = 'Houve uma atualização simultânea em outro dispositivo. Mesclando alterações...',
    cause?: unknown
  ) {
    super({
      code: 'CONFLICT_ERROR',
      userMessage,
      technicalMessage,
      statusCode: 409,
      retryable: true,
      cause,
    });
  }
}

export function toAppFailure(error: unknown, fallbackUserMessage?: string): AppFailure {
  if (error instanceof AppFailure) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new NetworkFailure(
      'Request aborted/timeout (ERR_CONNECTION_TIMED_OUT)',
      'O servidor demorou muito para responder. Verifique sua conexão, o Tailscale/VPN ou tente novamente.',
      408,
      error
    );
  }
  if (error instanceof TypeError && /fetch|network|failed/i.test(error.message)) {
    return new NetworkFailure(
      error.message,
      'Não foi possível conectar ao servidor. O Zurea continua funcionando em modo offline com seus dados locais.',
      undefined,
      error
    );
  }
  const msg = error instanceof Error ? error.message : String(error ?? 'Erro desconhecido');
  return new AppFailure({
    code: 'UNKNOWN_ERROR',
    userMessage: fallbackUserMessage ?? 'Ocorreu um erro inesperado. Tente novamente.',
    technicalMessage: msg,
    retryable: true,
    cause: error,
  });
}
