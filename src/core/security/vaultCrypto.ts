import {
  DocumentCover,
  DocumentItem,
  DocProperty,
  EncryptedVaultPayload,
  Space,
  VaultConfig,
} from '../../types/workspace';
import { isWebCryptoAvailable, INSECURE_CONTEXT_CRYPTO_MESSAGE } from './crypto';

export const VAULT_KDF_ITERATIONS = 310_000;
const VAULT_VERIFIER_PLAINTEXT = 'ZUREA_VAULT_VERIFIER_V1';
const BIOMETRIC_STORAGE_KEY = 'zurea-vault-biometric-v1';

export interface SealedDocumentFields {
  title: string;
  content: string;
  cover?: DocumentCover;
  coverUrl?: string;
  properties?: DocProperty[];
}

interface StoredBiometricRecord {
  credentialId: string; // base64url
  prfSalt: string; // base64 (32 bytes)
  wrappedKey: EncryptedVaultPayload;
  enrolledAt: string;
}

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

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return base64ToBytes(padded + '='.repeat(padLen));
}

function assertCrypto(): void {
  if (!isWebCryptoAvailable()) {
    throw new Error(INSECURE_CONTEXT_CRYPTO_MESSAGE);
  }
}

export async function deriveVaultKeyFromPin(
  pin: string,
  saltBase64: string,
  iterations = VAULT_KDF_ITERATIONS,
  extractable = false
): Promise<CryptoKey> {
  assertCrypto();
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const salt = base64ToBytes(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt']
  );
}

export async function encryptWithVaultKey(
  payload: unknown,
  key: CryptoKey
): Promise<EncryptedVaultPayload> {
  assertCrypto();
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const buf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(buf)),
  };
}

export async function decryptWithVaultKey<T = unknown>(
  encrypted: EncryptedVaultPayload,
  key: CryptoKey
): Promise<T> {
  assertCrypto();
  const iv = base64ToBytes(encrypted.iv);
  const ct = base64ToBytes(encrypted.ciphertext);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ct as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(plainBuf)) as T;
}

export async function createVaultConfig(
  pin: string,
  options?: { autoLockMinutes?: 0 | 5 | 15 | 30; lockOnHidden?: boolean }
): Promise<{ config: VaultConfig; key: CryptoKey }> {
  assertCrypto();
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const kdfSalt = bytesToBase64(saltBytes);
  const key = await deriveVaultKeyFromPin(pin, kdfSalt, VAULT_KDF_ITERATIONS, true);
  const verifier = await encryptWithVaultKey(VAULT_VERIFIER_PLAINTEXT, key);

  return {
    config: {
      enabled: true,
      kdfSalt,
      iterations: VAULT_KDF_ITERATIONS,
      verifier,
      autoLockMinutes: options?.autoLockMinutes ?? 5,
      lockOnHidden: options?.lockOnHidden ?? true,
    },
    key,
  };
}

export async function verifyAndDeriveVaultKey(
  pin: string,
  config: VaultConfig
): Promise<CryptoKey> {
  const key = await deriveVaultKeyFromPin(
    pin,
    config.kdfSalt,
    config.iterations || VAULT_KDF_ITERATIONS,
    true
  );
  try {
    const check = await decryptWithVaultKey<string>(config.verifier, key);
    if (check !== VAULT_VERIFIER_PLAINTEXT) {
      throw new Error('PIN ou senha incorreta.');
    }
    return key;
  } catch {
    throw new Error('PIN ou senha incorreta.');
  }
}

/**
 * Checks whether a space (or any of its ancestor spaces) is marked as locked.
 */
export function isSpaceProtected(
  spaceId: string | null | undefined,
  spaces: Space[]
): boolean {
  if (!spaceId) return false;
  let currentId: string | null | undefined = spaceId;
  const visited = new Set<string>();
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const sp = spaces.find((s) => s.id === currentId);
    if (!sp) return false;
    if (sp.isLocked) return true;
    currentId = sp.parentSpaceId;
  }
  return false;
}

/**
 * Checks whether a document is protected (either individually or via its space hierarchy).
 */
export function isDocumentProtected(
  doc: Pick<DocumentItem, 'isLocked' | 'spaceId' | 'encryptedPayload'> | null | undefined,
  spaces: Space[]
): boolean {
  if (!doc) return false;
  return Boolean(doc.isLocked || doc.encryptedPayload || isSpaceProtected(doc.spaceId, spaces));
}

/**
 * Central isolation helper: returns true whenever an item (Document or Space)
 * is protected by the Vault AND the Vault is currently locked/sealed.
 */
export function isItemLockedAndSealed(
  item:
    | Pick<DocumentItem, 'isLocked' | 'spaceId' | 'encryptedPayload'>
    | Pick<Space, 'id' | 'isLocked' | 'parentSpaceId'>
    | null
    | undefined,
  spaces: Space[],
  isVaultUnlocked: boolean
): boolean {
  if (!item || isVaultUnlocked) return false;
  if ('spaceId' in item) {
    return isDocumentProtected(item, spaces);
  }
  if ('id' in item) {
    return Boolean(item.isLocked || isSpaceProtected(item.parentSpaceId, spaces));
  }
  return false;
}

/**
 * Encrypts sensitive fields of a protected document into `encryptedPayload`
 * and strips plaintext fields for safe persistence in IndexedDB & server sync.
 */
export async function sealDocument(
  doc: DocumentItem,
  key: CryptoKey
): Promise<DocumentItem> {
  const sensitive: SealedDocumentFields = {
    title: doc.title,
    content: doc.content,
    cover: doc.cover,
    coverUrl: doc.coverUrl,
    properties: doc.properties,
  };
  const encryptedPayload = await encryptWithVaultKey(sensitive, key);
  return {
    ...doc,
    isLocked: true,
    title: '',
    content: '',
    cover: undefined,
    coverUrl: undefined,
    properties: undefined,
    encryptedPayload,
  };
}

/**
 * Strips plaintext fields from an already-encrypted document when locking the vault in RAM.
 */
export function stripPlaintextFromSealedDocument(doc: DocumentItem): DocumentItem {
  if (!doc.encryptedPayload) return doc;
  return {
    ...doc,
    title: '',
    content: '',
    cover: undefined,
    coverUrl: undefined,
    properties: undefined,
  };
}

/**
 * Decrypts `encryptedPayload` into memory while keeping `encryptedPayload` attached
 * so locking can immediately wipe plaintext without re-encrypting if untouched.
 */
export async function unsealDocument(
  doc: DocumentItem,
  key: CryptoKey
): Promise<DocumentItem> {
  if (!doc.encryptedPayload) return doc;
  const sensitive = await decryptWithVaultKey<SealedDocumentFields>(
    doc.encryptedPayload,
    key
  );
  return {
    ...doc,
    title: sensitive.title ?? '',
    content: sensitive.content ?? '',
    cover: sensitive.cover,
    coverUrl: sensitive.coverUrl,
    properties: sensitive.properties,
  };
}

/* ============================================================================
   Per-Device Biometric Unlock (WebAuthn + PRF Extension)
   Stored strictly in localStorage of this device — NEVER synced.
   ============================================================================ */

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasBiometricEnrollment(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(BIOMETRIC_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredBiometricRecord>;
    return Boolean(parsed.credentialId && parsed.prfSalt && parsed.wrappedKey?.ciphertext);
  } catch {
    return false;
  }
}

export function clearBiometricEnrollment(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(BIOMETRIC_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function deriveWrappingKeyFromPrf(prfOutput: ArrayBuffer): Promise<CryptoKey> {
  assertCrypto();
  const hash = await crypto.subtle.digest('SHA-256', prfOutput);
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function enrollBiometricUnlock(
  vaultKey: CryptoKey,
  userName = 'Usuário Zurea'
): Promise<void> {
  assertCrypto();
  const available = await isPlatformAuthenticatorAvailable();
  if (!available) {
    throw new Error('Este dispositivo ou navegador não possui autenticador biométrico disponível.');
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);
  const prfSalt = new Uint8Array(32);
  crypto.getRandomValues(prfSalt);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const createOptions: any = {
    publicKey: {
      challenge,
      rp: { name: 'Zurea Cofre' },
      user: {
        id: userId,
        name: userName,
        displayName: userName,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      extensions: {
        prf: {
          eval: {
            first: prfSalt,
          },
        },
      },
    },
  };

  const credential = (await navigator.credentials.create(
    createOptions
  )) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Cadastro biométrico cancelado.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extResults = (credential.getClientExtensionResults?.() ?? {}) as any;
  const prfFirst: ArrayBuffer | undefined = extResults?.prf?.results?.first;

  if (!prfFirst) {
    throw new Error(
      'Seu navegador/aparelho ainda não suporta a extensão WebAuthn PRF necessária para proteger a chave do cofre com biometria. O desbloqueio por PIN continua 100% ativo e seguro.'
    );
  }

  const wrappingKey = await deriveWrappingKeyFromPrf(prfFirst);
  const rawVaultKey = new Uint8Array(await crypto.subtle.exportKey('raw', vaultKey));
  const wrappedKey = await encryptWithVaultKey(bytesToBase64(rawVaultKey), wrappingKey);

  const record: StoredBiometricRecord = {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    prfSalt: bytesToBase64(prfSalt),
    wrappedKey,
    enrolledAt: new Date().toISOString(),
  };

  localStorage.setItem(BIOMETRIC_STORAGE_KEY, JSON.stringify(record));
}

export async function unlockVaultWithBiometrics(
  vaultConfig: VaultConfig
): Promise<CryptoKey> {
  assertCrypto();
  const raw = localStorage.getItem(BIOMETRIC_STORAGE_KEY);
  if (!raw) {
    throw new Error('Biometria não configurada neste dispositivo.');
  }
  const record = JSON.parse(raw) as StoredBiometricRecord;

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const prfSalt = base64ToBytes(record.prfSalt);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getOptions: any = {
    publicKey: {
      challenge,
      allowCredentials: [
        {
          type: 'public-key',
          id: base64UrlToBytes(record.credentialId),
        },
      ],
      userVerification: 'required',
      timeout: 60000,
      extensions: {
        prf: {
          eval: {
            first: prfSalt,
          },
        },
      },
    },
  };

  const assertion = (await navigator.credentials.get(getOptions)) as PublicKeyCredential | null;
  if (!assertion) {
    throw new Error('Autenticação biométrica cancelada.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extResults = (assertion.getClientExtensionResults?.() ?? {}) as any;
  const prfFirst: ArrayBuffer | undefined = extResults?.prf?.results?.first;
  if (!prfFirst) {
    throw new Error('Falha ao obter chave biométrica (WebAuthn PRF). Use seu PIN.');
  }

  const wrappingKey = await deriveWrappingKeyFromPrf(prfFirst);
  const rawVaultKeyB64 = await decryptWithVaultKey<string>(record.wrappedKey, wrappingKey);
  const rawVaultKeyBytes = base64ToBytes(rawVaultKeyB64);

  const vaultKey = await crypto.subtle.importKey(
    'raw',
    rawVaultKeyBytes as BufferSource,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  // Verify the unwrapped key against the current workspace verifier (detects PIN changed on another device)
  const check = await decryptWithVaultKey<string>(vaultConfig.verifier, vaultKey);
  if (check !== VAULT_VERIFIER_PLAINTEXT) {
    clearBiometricEnrollment();
    throw new Error('O PIN do cofre foi alterado em outro dispositivo. Desbloqueie com o novo PIN e reative a biometria.');
  }

  return vaultKey;
}
