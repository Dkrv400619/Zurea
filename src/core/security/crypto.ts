import { CryptoFailure } from '../errors/AppFailure';
import { reportFailure } from '../errors/globalErrorHandler';

export const INSECURE_CONTEXT_CRYPTO_MESSAGE =
  'A criptografia local (Web Crypto API) exige contexto seguro (HTTPS ou localhost). Acesse via HTTPS para ativar a proteção de dados locais.';

export function isWebCryptoAvailable(): boolean {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return false;
  }
  return typeof crypto !== 'undefined' && Boolean(crypto.subtle);
}

function assertSecureWebCrypto(context: string): void {
  if (isWebCryptoAvailable()) return;
  const isInsecure = typeof window !== 'undefined' && !window.isSecureContext;
  const techMsg = isInsecure
    ? `Web Crypto blocked: insecure context (${window.location.origin})`
    : 'Web Crypto API unavailable in this browser context.';
  const failure = new CryptoFailure(techMsg, INSECURE_CONTEXT_CRYPTO_MESSAGE);
  reportFailure(failure, context, true);
  throw failure;
}

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedEnvelope {
  __encrypted: true;
  alg: 'AES-GCM-256';
  iv: string; // base64
  ct: string; // base64
}

// Key is kept STRICTLY in JS memory (non-extractable CryptoKey). Never written to localStorage/sessionStorage.
let sessionCryptoKey: CryptoKey | null = null;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).__encrypted === true &&
    typeof (value as Record<string, unknown>).iv === 'string' &&
    typeof (value as Record<string, unknown>).ct === 'string'
  );
}

export function hasActiveEncryptionKey(): boolean {
  return sessionCryptoKey !== null;
}

export function clearSessionEncryptionKey(): void {
  sessionCryptoKey = null;
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function deriveAndActivateSessionKey(
  passphrase: string,
  saltBase64: string
): Promise<void> {
  assertSecureWebCrypto('crypto.deriveAndActivateSessionKey');
  try {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    const salt = base64ToBytes(saltBase64);
    sessionCryptoKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable
      ['encrypt', 'decrypt']
    );
  } catch (err) {
    throw new CryptoFailure('Failed to derive AES-256-GCM key', undefined, err);
  }
}

export async function encryptJson(data: unknown): Promise<EncryptedEnvelope> {
  assertSecureWebCrypto('crypto.encryptJson');
  if (!sessionCryptoKey) {
    throw new CryptoFailure('No active session encryption key');
  }
  try {
    const iv = new Uint8Array(IV_BYTES);
    crypto.getRandomValues(iv);
    const plaintext = new TextEncoder().encode(JSON.stringify(data));
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      sessionCryptoKey,
      plaintext
    );
    return {
      __encrypted: true,
      alg: 'AES-GCM-256',
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuffer)),
    };
  } catch (err) {
    throw new CryptoFailure('AES-GCM encryption failed', undefined, err);
  }
}

export async function decryptJson<T>(envelope: EncryptedEnvelope): Promise<T> {
  assertSecureWebCrypto('crypto.decryptJson');
  if (!sessionCryptoKey) {
    throw new CryptoFailure('No active session encryption key for decryption');
  }
  try {
    const iv = base64ToBytes(envelope.iv);
    const ct = base64ToBytes(envelope.ct);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      sessionCryptoKey,
      ct as BufferSource
    );
    const json = new TextDecoder().decode(plainBuffer);
    return JSON.parse(json) as T;
  } catch (err) {
    throw new CryptoFailure(
      'AES-GCM decryption failed (wrong key or corrupted record)',
      'Não foi possível desbloquear os dados criptografados localmente.',
      err
    );
  }
}
