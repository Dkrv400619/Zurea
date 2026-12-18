import { create } from 'zustand';
import { DocumentItem, VaultConfig, WorkspaceState } from '../../types/workspace';
import {
  clearBiometricEnrollment,
  createVaultConfig,
  enrollBiometricUnlock,
  hasBiometricEnrollment,
  isDocumentProtected,
  sealDocument,
  stripPlaintextFromSealedDocument,
  unlockVaultWithBiometrics,
  unsealDocument,
  verifyAndDeriveVaultKey,
} from '../../core/security/vaultCrypto';
import { useKnowledgeStore } from './useKnowledgeStore';
import { useWorkspaceSyncStore, clearUndoRedoHistory } from './useWorkspaceSyncStore';
import { commitWorkspaceMutation } from './syncBridge';

// Strictly RAM-only CryptoKey (never written to localStorage, IndexedDB, or server)
let activeVaultKey: CryptoKey | null = null;

export function getActiveVaultKey(): CryptoKey | null {
  return activeVaultKey;
}

/**
 * Seals all protected documents in a WorkspaceState before persisting to IndexedDB
 * or sending over PUT /api/workspace/sync.
 */
export async function sealWorkspaceForPersistence(
  ws: WorkspaceState
): Promise<WorkspaceState> {
  const vaultEnabled = Boolean(ws.settings?.vaultConfig?.enabled);
  if (!vaultEnabled) return ws;

  const spaces = ws.spaces ?? [];
  const docs = ws.documents ?? [];
  const key = activeVaultKey;

  let changed = false;
  const sealedDocs: DocumentItem[] = [];

  for (const doc of docs) {
    if (!isDocumentProtected(doc, spaces)) {
      sealedDocs.push(doc);
      continue;
    }

    if (key) {
      // Vault is unlocked -> encrypt current plaintext into encryptedPayload & strip plaintext
      const sealed = await sealDocument(doc, key);
      sealedDocs.push(sealed);
      changed = true;
    } else if (doc.encryptedPayload) {
      // Vault is locked -> ensure no plaintext ever leaks out
      sealedDocs.push(stripPlaintextFromSealedDocument(doc));
      changed = true;
    } else {
      sealedDocs.push(doc);
    }
  }

  return changed ? { ...ws, documents: sealedDocs } : ws;
}

/**
 * Unseals encrypted documents in a loaded/remote workspace if the vault is currently unlocked,
 * or ensures sealed documents stay stripped of plaintext if locked.
 */
export async function applyVaultStateToWorkspace(
  ws: WorkspaceState
): Promise<WorkspaceState> {
  const key = activeVaultKey;
  const docs = ws.documents ?? [];
  let changed = false;
  const nextDocs: DocumentItem[] = [];

  for (const doc of docs) {
    if (!doc.encryptedPayload) {
      nextDocs.push(doc);
      continue;
    }
    if (key) {
      try {
        const unsealed = await unsealDocument(doc, key);
        nextDocs.push(unsealed);
        changed = true;
      } catch {
        nextDocs.push(stripPlaintextFromSealedDocument(doc));
        changed = true;
      }
    } else {
      nextDocs.push(stripPlaintextFromSealedDocument(doc));
      changed = true;
    }
  }

  return changed ? { ...ws, documents: nextDocs } : ws;
}

interface VaultStoreState {
  isUnlocked: boolean;
  unlockModalOpen: boolean;
  unlockPromptReason: string | null;
  failedAttempts: number;
  lockoutUntil: number;
  biometricEnrolled: boolean;
  lastActivityAt: number;
  onUnlockCallback: (() => void) | null;

  openUnlockModal: (reason?: string, onUnlocked?: () => void) => void;
  closeUnlockModal: () => void;
  touchActivity: () => void;
  refreshBiometricFlag: () => void;

  activateVault: (
    pin: string,
    options?: { autoLockMinutes?: 0 | 5 | 15 | 30; lockOnHidden?: boolean }
  ) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<void>;
  unlockWithBiometric: () => Promise<void>;
  lockVault: () => Promise<void>;
  changeVaultPin: (currentPin: string, newPin: string) => Promise<void>;
  disableVault: (currentPin: string) => Promise<void>;
  enableBiometricOnDevice: (userName?: string) => Promise<void>;
  disableBiometricOnDevice: () => void;
  updateVaultPolicy: (patch: Partial<Pick<VaultConfig, 'autoLockMinutes' | 'lockOnHidden'>>) => void;
  toggleSpaceLocked: (spaceId: string, locked: boolean) => Promise<boolean>;
  toggleDocumentLocked: (docId: string, locked: boolean) => Promise<boolean>;
}

async function unsealAllInMemory(key: CryptoKey): Promise<void> {
  const docs = useKnowledgeStore.getState().documents;
  let changed = false;
  const nextDocs: DocumentItem[] = [];
  for (const d of docs) {
    if (d.encryptedPayload) {
      try {
        nextDocs.push(await unsealDocument(d, key));
        changed = true;
      } catch {
        nextDocs.push(d);
      }
    } else {
      nextDocs.push(d);
    }
  }
  if (changed) {
    useKnowledgeStore.setState({ documents: nextDocs });
  }
}

export const useVaultStore = create<VaultStoreState>((set, get) => ({
  isUnlocked: false,
  unlockModalOpen: false,
  unlockPromptReason: null,
  failedAttempts: 0,
  lockoutUntil: 0,
  biometricEnrolled: hasBiometricEnrollment(),
  lastActivityAt: Date.now(),
  onUnlockCallback: null,

  openUnlockModal: (reason, onUnlocked) =>
    set({
      unlockModalOpen: true,
      unlockPromptReason: reason ?? null,
      onUnlockCallback: onUnlocked ?? null,
      biometricEnrolled: hasBiometricEnrollment(),
    }),

  closeUnlockModal: () =>
    set({
      unlockModalOpen: false,
      unlockPromptReason: null,
      onUnlockCallback: null,
    }),

  touchActivity: () => {
    if (get().isUnlocked) {
      set({ lastActivityAt: Date.now() });
    }
  },

  refreshBiometricFlag: () => set({ biometricEnrolled: hasBiometricEnrollment() }),

  activateVault: async (pin, options) => {
    if (pin.length < 6) {
      throw new Error('O PIN/senha do cofre deve ter pelo menos 6 caracteres.');
    }
    const { config, key } = await createVaultConfig(pin, options);
    activeVaultKey = key;
    useWorkspaceSyncStore.getState().updateSettings({ vaultConfig: config });
    set({
      isUnlocked: true,
      failedAttempts: 0,
      lockoutUntil: 0,
      lastActivityAt: Date.now(),
    });
  },

  unlockWithPin: async (pin) => {
    const now = Date.now();
    const { lockoutUntil, failedAttempts, onUnlockCallback } = get();
    if (now < lockoutUntil) {
      const secs = Math.ceil((lockoutUntil - now) / 1000);
      throw new Error(`Muitas tentativas. Aguarde ${secs}s para tentar novamente.`);
    }

    const vaultConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (!vaultConfig?.enabled) {
      throw new Error('O cofre não está ativado neste workspace.');
    }

    try {
      const key = await verifyAndDeriveVaultKey(pin, vaultConfig);
      activeVaultKey = key;
      await unsealAllInMemory(key);
      set({
        isUnlocked: true,
        unlockModalOpen: false,
        unlockPromptReason: null,
        failedAttempts: 0,
        lockoutUntil: 0,
        lastActivityAt: Date.now(),
        onUnlockCallback: null,
      });
      onUnlockCallback?.();
    } catch (err) {
      const nextFailed = failedAttempts + 1;
      const delayMs = nextFailed >= 5 ? Math.min(60_000, (nextFailed - 4) * 5_000) : 0;
      set({
        failedAttempts: nextFailed,
        lockoutUntil: delayMs > 0 ? Date.now() + delayMs : 0,
      });
      throw err;
    }
  },

  unlockWithBiometric: async () => {
    const vaultConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (!vaultConfig?.enabled) {
      throw new Error('O cofre não está ativado neste workspace.');
    }
    const { onUnlockCallback } = get();
    const key = await unlockVaultWithBiometrics(vaultConfig);
    activeVaultKey = key;
    await unsealAllInMemory(key);
    set({
      isUnlocked: true,
      unlockModalOpen: false,
      unlockPromptReason: null,
      failedAttempts: 0,
      lockoutUntil: 0,
      lastActivityAt: Date.now(),
      onUnlockCallback: null,
    });
    onUnlockCallback?.();
  },

  lockVault: async () => {
    const key = activeVaultKey;
    const knowledge = useKnowledgeStore.getState();
    const spaces = knowledge.spaces;
    const docs = knowledge.documents;

    // Seal any modified protected documents before zeroing the key from RAM
    const sealedDocs: DocumentItem[] = [];
    let changed = false;
    for (const d of docs) {
      if (isDocumentProtected(d, spaces)) {
        if (key) {
          sealedDocs.push(await sealDocument(d, key));
        } else {
          sealedDocs.push(stripPlaintextFromSealedDocument(d));
        }
        changed = true;
      } else {
        sealedDocs.push(d);
      }
    }

    // Zero key from RAM immediately
    activeVaultKey = null;
    // Wipe undo/redo snapshots so Ctrl+Z can never restore plaintext of protected notes
    clearUndoRedoHistory();

    if (changed) {
      useKnowledgeStore.setState({ documents: sealedDocs });
    }
    set({ isUnlocked: false });
  },

  changeVaultPin: async (currentPin, newPin) => {
    if (newPin.length < 6) {
      throw new Error('O novo PIN/senha deve ter pelo menos 6 caracteres.');
    }
    const currentConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (!currentConfig?.enabled) {
      throw new Error('O cofre não está ativado.');
    }

    // Verify current PIN first
    const oldKey = await verifyAndDeriveVaultKey(currentPin, currentConfig);
    // Unseal everything with oldKey first
    await unsealAllInMemory(oldKey);

    // Derive new config + key
    const { config: nextConfig, key: newKey } = await createVaultConfig(newPin, {
      autoLockMinutes: currentConfig.autoLockMinutes,
      lockOnHidden: currentConfig.lockOnHidden,
    });

    // Re-encrypt all protected documents atomically with newKey
    const { spaces, documents } = useKnowledgeStore.getState();
    const reEncryptedDocs: DocumentItem[] = [];
    for (const d of documents) {
      if (isDocumentProtected(d, spaces)) {
        const sealed = await sealDocument(d, newKey);
        // Keep plaintext in RAM since vault stays unlocked, with updated encryptedPayload
        reEncryptedDocs.push({ ...d, isLocked: true, encryptedPayload: sealed.encryptedPayload });
      } else {
        reEncryptedDocs.push(d);
      }
    }

    activeVaultKey = newKey;
    clearBiometricEnrollment();
    useKnowledgeStore.setState({ documents: reEncryptedDocs });
    useWorkspaceSyncStore.getState().updateSettings({ vaultConfig: nextConfig });
    set({
      isUnlocked: true,
      biometricEnrolled: false,
      lastActivityAt: Date.now(),
    });
  },

  disableVault: async (currentPin) => {
    const currentConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (!currentConfig?.enabled) return;

    const oldKey = await verifyAndDeriveVaultKey(currentPin, currentConfig);
    const { spaces, documents } = useKnowledgeStore.getState();

    // Decrypt all protected documents and clear isLocked + encryptedPayload
    const decryptedDocs: DocumentItem[] = [];
    for (const d of documents) {
      if (d.encryptedPayload) {
        const unsealed = await unsealDocument(d, oldKey);
        decryptedDocs.push({
          ...unsealed,
          isLocked: false,
          encryptedPayload: undefined,
          updatedAt: new Date().toISOString(),
        });
      } else if (d.isLocked) {
        decryptedDocs.push({ ...d, isLocked: false, updatedAt: new Date().toISOString() });
      } else {
        decryptedDocs.push(d);
      }
    }

    const unlockedSpaces = spaces.map((s) => (s.isLocked ? { ...s, isLocked: false } : s));

    activeVaultKey = null;
    clearUndoRedoHistory();
    clearBiometricEnrollment();
    useKnowledgeStore.setState({ spaces: unlockedSpaces, documents: decryptedDocs });
    useWorkspaceSyncStore.getState().updateSettings({
      vaultConfig: {
        ...currentConfig,
        enabled: false,
      },
    });
    set({ isUnlocked: false, biometricEnrolled: false });
  },

  enableBiometricOnDevice: async (userName) => {
    if (!activeVaultKey) {
      throw new Error('Desbloqueie o cofre com seu PIN antes de ativar a biometria.');
    }
    await enrollBiometricUnlock(activeVaultKey, userName);
    set({ biometricEnrolled: true });
  },

  disableBiometricOnDevice: () => {
    clearBiometricEnrollment();
    set({ biometricEnrolled: false });
  },

  updateVaultPolicy: (patch) => {
    const current = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (!current) return;
    useWorkspaceSyncStore.getState().updateSettings({
      vaultConfig: { ...current, ...patch },
    });
  },

  toggleSpaceLocked: async (spaceId, locked) => {
    const vaultConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (locked && !vaultConfig?.enabled) {
      throw new Error('Ative o Cofre em Configurações → Segurança & Backups antes de proteger um espaço.');
    }
    if (!activeVaultKey) {
      get().openUnlockModal(
        locked
          ? 'Digite seu PIN para proteger este espaço no Cofre.'
          : 'Desbloqueie o cofre para remover a proteção deste espaço.',
        () => {
          void get().toggleSpaceLocked(spaceId, locked);
        }
      );
      return false;
    }

    const key = activeVaultKey;
    const now = new Date().toISOString();
    const { spaces, documents } = useKnowledgeStore.getState();

    // Collect spaceId and all nested descendant space IDs
    const affectedSpaceIds = new Set<string>([spaceId]);
    let added = true;
    while (added) {
      added = false;
      for (const s of spaces) {
        if (s.parentSpaceId && affectedSpaceIds.has(s.parentSpaceId) && !affectedSpaceIds.has(s.id)) {
          affectedSpaceIds.add(s.id);
          added = true;
        }
      }
    }

    const nextSpaces = spaces.map((s) => (s.id === spaceId ? { ...s, isLocked: locked } : s));

    const nextDocs: DocumentItem[] = [];
    for (const d of documents) {
      if (d.spaceId && affectedSpaceIds.has(d.spaceId)) {
        if (locked) {
          const sealed = await sealDocument(d, key);
          nextDocs.push({
            ...sealed,
            updatedAt: now,
          });
        } else {
          nextDocs.push({
            ...d,
            isLocked: false,
            encryptedPayload: undefined,
            updatedAt: now,
          });
        }
      } else {
        nextDocs.push(d);
      }
    }

    commitWorkspaceMutation(() => {
      useKnowledgeStore.setState({ spaces: nextSpaces, documents: nextDocs });
    });

    // Immediately seal & lock the vault when protecting a space so it locks on the very first click
    // and never leaves other previously-locked spaces unlocked!
    if (locked) {
      await get().lockVault();
    }
    return true;
  },

  toggleDocumentLocked: async (docId, locked) => {
    const vaultConfig = useWorkspaceSyncStore.getState().settings?.vaultConfig;
    if (locked && !vaultConfig?.enabled) {
      throw new Error('Ative o Cofre em Configurações → Segurança & Backups antes de proteger uma nota.');
    }
    if (!activeVaultKey) {
      get().openUnlockModal(
        locked
          ? 'Digite seu PIN para proteger esta nota no Cofre.'
          : 'Desbloqueie o cofre para remover a proteção desta nota.',
        () => {
          void get().toggleDocumentLocked(docId, locked);
        }
      );
      return false;
    }

    const key = activeVaultKey;
    const now = new Date().toISOString();
    const doc = useKnowledgeStore.getState().documents.find((d) => d.id === docId);
    if (!doc) return false;

    if (locked) {
      const sealed = await sealDocument(doc, key);
      commitWorkspaceMutation(() => {
        useKnowledgeStore.setState((s) => ({
          documents: s.documents.map((d) =>
            d.id === docId ? { ...sealed, updatedAt: now } : d
          ),
        }));
      });
      await get().lockVault();
    } else {
      commitWorkspaceMutation(() => {
        useKnowledgeStore.setState((s) => ({
          documents: s.documents.map((d) =>
            d.id === docId
              ? { ...d, isLocked: false, encryptedPayload: undefined, updatedAt: now }
              : d
          ),
        }));
      });
    }
    return true;
  },
}));
