import { describe, expect, it } from 'vitest';
import {
  clearSessionEncryptionKey,
  decryptJson,
  deriveAndActivateSessionKey,
  encryptJson,
  generateSaltBase64,
} from './crypto';
import { clearUndoRedoHistory, useWorkspaceSyncStore } from '../../store/stores/useWorkspaceSyncStore';
import {
  createVaultConfig,
  isItemLockedAndSealed,
  sealDocument,
  unsealDocument,
  verifyAndDeriveVaultKey,
} from './vaultCrypto';
import { DocumentItem, Space } from '../../types/workspace';

describe('Session AES-256-GCM crypto.ts', () => {
  it('encrypts and decrypts JSON round-trip and rejects wrong passphrase or tampered ciphertext', async () => {
    const salt = generateSaltBase64();
    await deriveAndActivateSessionKey('SenhaForte#2026', salt);

    const secret = { title: 'Confidencial', items: [1, 2, 3] };
    const env = await encryptJson(secret);
    expect(env.__encrypted).toBe(true);
    expect(env.alg).toBe('AES-GCM-256');

    const recovered = await decryptJson<typeof secret>(env);
    expect(recovered).toEqual(secret);

    // Tampered ciphertext must fail authentication tag check
    const tampered = { ...env, ct: `AA${env.ct.slice(2)}` };
    await expect(decryptJson(tampered)).rejects.toThrow();

    // Wrong passphrase must fail
    await deriveAndActivateSessionKey('SenhaErrada#999', salt);
    await expect(decryptJson(env)).rejects.toThrow();

    clearSessionEncryptionKey();
  });
});

describe('Vault crypto & isolation (vaultCrypto.ts)', () => {
  it('clearUndoRedoHistory resets canUndo/canRedo flags in the sync store', () => {
    useWorkspaceSyncStore.setState({ canUndo: true, canRedo: true });
    clearUndoRedoHistory();
    const s = useWorkspaceSyncStore.getState();
    expect(s.canUndo).toBe(false);
    expect(s.canRedo).toBe(false);
  });

  it('derives PBKDF2-310k key, validates verifier, rejects wrong PIN and seals/unseals documents', async () => {
    const { config, key } = await createVaultConfig('987654');
    expect(config.enabled).toBe(true);
    expect(config.iterations).toBe(310_000);

    // Valid PIN verifies and derives working key
    const verifiedKey = await verifyAndDeriveVaultKey('987654', config);
    expect(verifiedKey).toBeDefined();

    // Wrong PIN is rejected
    await expect(verifyAndDeriveVaultKey('000000', config)).rejects.toThrow();

    const plainDoc: DocumentItem = {
      id: 'doc-secret',
      spaceId: 'sp-secret',
      title: 'Senhas Bancárias',
      icon: '🔐',
      content: '<p>Conta 12345-6</p>',
      isPrivate: false,
      isLocked: true,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T10:00:00.000Z',
    };

    const sealed = await sealDocument(plainDoc, key);
    // Plaintext stripped while structural sync metadata preserved
    expect(sealed.title).toBe('');
    expect(sealed.content).toBe('');
    expect(sealed.id).toBe('doc-secret');
    expect(sealed.spaceId).toBe('sp-secret');
    expect(sealed.isLocked).toBe(true);
    expect(sealed.updatedAt).toBe(plainDoc.updatedAt);
    expect(sealed.encryptedPayload?.ciphertext).toBeTruthy();
    expect(sealed.encryptedPayload?.ciphertext).not.toContain('Senhas Bancárias');

    const unsealed = await unsealDocument(sealed, verifiedKey);
    expect(unsealed.title).toBe('Senhas Bancárias');
    expect(unsealed.content).toBe('<p>Conta 12345-6</p>');
  });

  it('correctly evaluates isItemLockedAndSealed for locked spaces, nested docs and unlocked vault', () => {
    const spaces: Space[] = [
      { id: 'sp-open', name: 'Aberto', icon: '📁', color: '#000', createdAt: '2026-01-01T00:00:00.000Z' },
      {
        id: 'sp-locked',
        name: 'Cofre',
        icon: '🔐',
        color: '#000',
        isLocked: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const docInLockedSpace = { id: 'd1', spaceId: 'sp-locked', isLocked: false };
    const docIndividuallyLocked = { id: 'd2', spaceId: 'sp-open', isLocked: true };
    const docNormal = { id: 'd3', spaceId: 'sp-open', isLocked: false };

    // When vault is LOCKED
    expect(isItemLockedAndSealed(spaces[1], spaces, false)).toBe(true);
    expect(isItemLockedAndSealed(docInLockedSpace, spaces, false)).toBe(true);
    expect(isItemLockedAndSealed(docIndividuallyLocked, spaces, false)).toBe(true);
    expect(isItemLockedAndSealed(docNormal, spaces, false)).toBe(false);

    // When vault is UNLOCKED
    expect(isItemLockedAndSealed(spaces[1], spaces, true)).toBe(false);
    expect(isItemLockedAndSealed(docInLockedSpace, spaces, true)).toBe(false);
    expect(isItemLockedAndSealed(docIndividuallyLocked, spaces, true)).toBe(false);
  });
});
