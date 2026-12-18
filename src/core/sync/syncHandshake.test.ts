import { describe, expect, it, vi } from 'vitest';
import type { DocumentItem, Space, WorkspaceState } from '../../types/workspace';
import {
  evaluateSyncHandshake,
  executeSyncResolution,
  inspectWorkspaceContent,
  mergeWorkspacesWithConflictCopies,
} from './syncHandshake';

function makeBaseWorkspace(overrides: Partial<WorkspaceState> = {}): WorkspaceState {
  return {
    workspaceName: 'Zurea',
    theme: 'graphite',
    spaces: [],
    databases: [],
    entities: [],
    views: [],
    documents: [],
    whiteboards: [],
    comments: {},
    customTemplates: [],
    favorites: [],
    inbox: [],
    ...overrides,
  };
}

function makeSpace(id: string, name: string, isTutorial = false): Space {
  return {
    id,
    name,
    icon: '📁',
    color: '#4f46e5',
    createdAt: '2026-12-01T00:00:00.000Z',
    isTutorial,
  };
}

function makeDoc(
  id: string,
  title: string,
  content: string,
  updatedAt: string,
  extra: Partial<DocumentItem> = {}
): DocumentItem {
  return {
    id,
    spaceId: 'sp-1',
    title,
    icon: '📝',
    content,
    isPrivate: false,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt,
    ...extra,
  };
}

describe('syncHandshake', () => {
  it('chooses upload-local automatically when local has data and server is empty', () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Estudos')],
      documents: [makeDoc('doc-1', 'Nota Local', '<p>Texto</p>', '2026-12-18T09:00:00.000Z')],
    });

    const decision = evaluateSyncHandshake({
      localState,
      serverState: null,
      serverVersion: 0,
      authenticatedUserId: 'user-a',
      lastSyncedUserId: null,
    });

    expect(decision.action).toBe('upload-local');
    expect(decision.localSummary.documentsCount).toBe(1);
    expect(decision.serverSummary.hasRealData).toBe(false);
  });

  it('ignores tutorial sandbox items and chooses download-server when local has only tutorials', () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('space-tutoriais', 'Tutoriais', true)],
      documents: [
        makeDoc('doc-tutorial-01', 'Bem-vindo', '<p>Tutorial</p>', '2026-12-10T00:00:00.000Z', {
          spaceId: 'space-tutoriais',
          isTutorial: true,
        }),
      ],
    });

    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-srv', 'Trabalho')],
      documents: [makeDoc('doc-srv', 'Projeto X', '<p>Remoto</p>', '2026-12-18T08:00:00.000Z')],
    });

    expect(inspectWorkspaceContent(localState).hasRealData).toBe(false);

    const decision = evaluateSyncHandshake({
      localState,
      serverState,
      serverVersion: 4,
      authenticatedUserId: 'user-a',
      lastSyncedUserId: null,
    });

    expect(decision.action).toBe('download-server');
    expect(decision.serverSummary.documentsCount).toBe(1);
  });

  it('returns prompt-conflict with accurate counts when both local and server have real data on first association', () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Local')],
      documents: [
        makeDoc('doc-1', 'Local 1', '<p>A</p>', '2026-12-18T09:00:00.000Z'),
        makeDoc('doc-2', 'Local 2', '<p>B</p>', '2026-12-18T09:05:00.000Z'),
      ],
    });
    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-2', 'Servidor')],
      documents: [makeDoc('doc-3', 'Remoto 1', '<p>C</p>', '2026-12-18T08:00:00.000Z')],
    });

    const decision = evaluateSyncHandshake({
      localState,
      serverState,
      serverVersion: 3,
      authenticatedUserId: 'user-a',
      lastSyncedUserId: null,
      localAttachmentsCount: 2,
    });

    expect(decision.action).toBe('prompt-conflict');
    expect(decision.localSummary.documentsCount).toBe(2);
    expect(decision.localSummary.attachmentsCount).toBe(2);
    expect(decision.serverSummary.documentsCount).toBe(1);
    expect(decision.vaultConflict).toBe(false);
  });

  it('blocks automatic mixing and returns prompt-account-switch when lastSyncedUserId differs', () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-old', 'Conta Antiga')],
      documents: [makeDoc('doc-old', 'Privado A', '<p>A</p>', '2026-12-18T07:00:00.000Z')],
    });
    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-new', 'Conta Nova')],
      documents: [makeDoc('doc-new', 'Privado B', '<p>B</p>', '2026-12-18T08:00:00.000Z')],
    });

    const decision = evaluateSyncHandshake({
      localState,
      serverState,
      serverVersion: 2,
      authenticatedUserId: 'user-b',
      lastSyncedUserId: 'user-a',
    });

    expect(decision.action).toBe('prompt-account-switch');
    expect(decision.accountSwitchDetected).toBe(true);
  });

  it('flags vaultConflict when local and server have different vaultConfig.kdfSalt', () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Local')],
      settings: {
        accentColor: '#4f46e5',
        editorFontSize: 'md',
        defaultWideDocs: false,
        vaultConfig: {
          enabled: true,
          kdfSalt: 'salt-local-111',
          iterations: 310000,
          verifier: { iv: 'iv1', ciphertext: 'ct1' },
          autoLockMinutes: 5,
          lockOnHidden: true,
        },
      },
    });
    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-2', 'Servidor')],
      settings: {
        accentColor: '#4f46e5',
        editorFontSize: 'md',
        defaultWideDocs: false,
        vaultConfig: {
          enabled: true,
          kdfSalt: 'salt-server-222',
          iterations: 310000,
          verifier: { iv: 'iv2', ciphertext: 'ct2' },
          autoLockMinutes: 5,
          lockOnHidden: true,
        },
      },
    });

    const decision = evaluateSyncHandshake({
      localState,
      serverState,
      serverVersion: 5,
      authenticatedUserId: 'user-a',
      lastSyncedUserId: 'user-a',
    });

    expect(decision.action).toBe('prompt-conflict');
    expect(decision.vaultConflict).toBe(true);
  });

  it('preserves both texts via automatic conflict copy when same documentId diverges', () => {
    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Estudos')],
      documents: [
        makeDoc('doc-shared', 'Resumo Penal', '<p>Versão servidor mais recente</p>', '2026-12-18T10:00:00.000Z'),
      ],
    });
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Estudos')],
      documents: [
        makeDoc('doc-shared', 'Resumo Penal', '<p>Edição offline no celular</p>', '2026-12-18T09:00:00.000Z'),
      ],
    });

    const { mergedState, conflictCopiesCreated } = mergeWorkspacesWithConflictCopies(
      serverState,
      localState
    );

    expect(conflictCopiesCreated).toBe(1);
    expect(mergedState.documents).toHaveLength(2);
    const original = mergedState.documents.find((d) => d.id === 'doc-shared');
    const copy = mergedState.documents.find((d) => d.id !== 'doc-shared');
    expect(original?.content).toContain('Versão servidor mais recente');
    expect(copy?.title).toContain('Cópia local - conflito');
    expect(copy?.content).toContain('Edição offline no celular');
  });

  it('always creates a safety backup before executing keep-server or keep-local', async () => {
    const localState = makeBaseWorkspace({
      spaces: [makeSpace('sp-1', 'Local')],
    });
    const serverState = makeBaseWorkspace({
      spaces: [makeSpace('sp-2', 'Servidor')],
    });

    const saveBackupMock = vi.fn().mockResolvedValue({ id: 'sb_1' });

    const keepServerRes = await executeSyncResolution('keep-server', {
      localState,
      serverState,
      saveSafetyBackup: saveBackupMock,
    });
    expect(keepServerRes.safetyBackupCreated).toBe(true);
    expect(keepServerRes.forceReplace).toBe(false);
    expect(keepServerRes.nextState).toBe(serverState);
    expect(saveBackupMock).toHaveBeenCalledWith(expect.any(String), localState, 'keep-server');

    saveBackupMock.mockClear();

    const keepLocalRes = await executeSyncResolution('keep-local', {
      localState,
      serverState,
      saveSafetyBackup: saveBackupMock,
    });
    expect(keepLocalRes.safetyBackupCreated).toBe(true);
    expect(keepLocalRes.forceReplace).toBe(true);
    expect(keepLocalRes.nextState).toBe(localState);
    expect(saveBackupMock).toHaveBeenCalledWith(expect.any(String), serverState, 'keep-local');
  });
});
