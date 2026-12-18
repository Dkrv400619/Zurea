import JSZip from 'jszip';
import { WorkspaceState } from '../types/workspace';
import {
  listAllAttachmentBlobs,
  restoreAttachmentBlob,
} from '../store/attachmentsDb';
import { sealWorkspaceForPersistence } from '../store/stores/useVaultStore';

export interface FullBackupManifest {
  format: 'zurea-full-backup-v1';
  exportedAt: string;
  workspaceName: string;
  counts: {
    spaces: number;
    databases: number;
    entities: number;
    views: number;
    documents: number;
    whiteboards: number;
    investigations: number;
    attachments: number;
  };
}

interface AttachmentIndexEntry {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface FullBackupExportResult {
  fileName: string;
  attachmentsCount: number;
  sizeBytes: number;
}

export interface FullBackupImportResult {
  state: WorkspaceState;
  attachmentsRestored: number;
}

function safeSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 32) || 'zurea'
  );
}

/**
 * Generates and downloads a 100% complete Zurea backup (.zip) containing:
 * - workspace.json (all spaces, docs, versions, databases, rollups, formulas, templates, entities, views, whiteboards, comments, investigations, settings)
 * - attachments/index.json + attachments/<id> (all local binary attachments: PDFs, images, audio, video, investigation evidence)
 * - preferences.json (local UI preferences such as Knowledge Graph settings)
 * - manifest.json (backup metadata and item counts)
 */
export async function exportFullAppBackupZip(
  state: WorkspaceState
): Promise<FullBackupExportResult> {
  const zip = new JSZip();
  const attachments = await listAllAttachmentBlobs();

  const manifest: FullBackupManifest = {
    format: 'zurea-full-backup-v1',
    exportedAt: new Date().toISOString(),
    workspaceName: state.workspaceName || 'Zurea',
    counts: {
      spaces: state.spaces.length,
      databases: state.databases.length,
      entities: state.entities.length,
      views: state.views.length,
      documents: state.documents.length,
      whiteboards: state.whiteboards.length,
      investigations: state.investigations?.length ?? 0,
      attachments: attachments.length,
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  // Always export protected Vault notes encrypted (never plaintext), even when unlocked
  const safeState = await sealWorkspaceForPersistence(state);
  zip.file('workspace.json', JSON.stringify(safeState, null, 2));

  // Optional local UI preferences
  try {
    const graphPrefsRaw = localStorage.getItem('zurea-graph-prefs-v1');
    if (graphPrefsRaw) {
      zip.file(
        'preferences.json',
        JSON.stringify({ graphPrefs: JSON.parse(graphPrefsRaw) }, null, 2)
      );
    }
  } catch {
    // ignore storage errors
  }

  // Binary attachments
  if (attachments.length > 0) {
    const attFolder = zip.folder('attachments')!;
    const index: AttachmentIndexEntry[] = [];
    for (const att of attachments) {
      if (!att?.id || !att.blob) continue;
      index.push({
        id: att.id,
        name: att.name,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        sha256: att.sha256,
        createdAt: att.createdAt,
      });
      attFolder.file(att.id, att.blob);
    }
    attFolder.file('index.json', JSON.stringify(index, null, 2));
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${safeSlug(state.workspaceName || 'zurea')}-backup-completo-${dateStamp}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    fileName,
    attachmentsCount: attachments.length,
    sizeBytes: blob.size,
  };
}

/**
 * Restores either a Full App Backup (.zip) or a legacy Workspace JSON (.json).
 */
export async function parseAndRestoreFullBackupFile(
  file: File
): Promise<FullBackupImportResult> {
  const lower = file.name.toLowerCase();

  // Legacy .json backup
  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as WorkspaceState;
    if (!Array.isArray(parsed.spaces) || !Array.isArray(parsed.databases)) {
      throw new Error('Arquivo JSON não corresponde a um backup válido do Zurea.');
    }
    return {
      state: {
        ...parsed,
        whiteboards: Array.isArray(parsed.whiteboards) ? parsed.whiteboards : [],
      },
      attachmentsRestored: 0,
    };
  }

  // Full .zip backup
  const zip = await JSZip.loadAsync(file);
  const wsFile = zip.file('workspace.json');
  if (!wsFile) {
    throw new Error(
      'Arquivo .zip inválido: "workspace.json" não encontrado. Para Vault do Obsidian, use "Importar Vault (.zip)".'
    );
  }

  const wsText = await wsFile.async('string');
  const parsed = JSON.parse(wsText) as WorkspaceState;
  if (!Array.isArray(parsed.spaces) || !Array.isArray(parsed.databases)) {
    throw new Error('Conteúdo de workspace.json inválido.');
  }

  // Restore optional local UI preferences
  const prefsFile = zip.file('preferences.json');
  if (prefsFile) {
    try {
      const prefs = JSON.parse(await prefsFile.async('string')) as {
        graphPrefs?: unknown;
      };
      if (prefs.graphPrefs) {
        localStorage.setItem('zurea-graph-prefs-v1', JSON.stringify(prefs.graphPrefs));
      }
    } catch {
      // ignore invalid prefs
    }
  }

  // Restore binary attachments into zurea-attachments-db
  let attachmentsRestored = 0;
  const indexFile = zip.file('attachments/index.json');
  if (indexFile) {
    try {
      const index = JSON.parse(await indexFile.async('string')) as AttachmentIndexEntry[];
      for (const meta of index) {
        const binEntry = zip.file(`attachments/${meta.id}`);
        if (!binEntry) continue;
        const ab = await binEntry.async('arraybuffer');
        const restoredBlob = new Blob([ab], {
          type: meta.mimeType || 'application/octet-stream',
        });
        await restoreAttachmentBlob({
          id: meta.id,
          name: meta.name,
          mimeType: meta.mimeType || 'application/octet-stream',
          sizeBytes: meta.sizeBytes || restoredBlob.size,
          sha256: meta.sha256 || '',
          blob: restoredBlob,
          createdAt: meta.createdAt || new Date().toISOString(),
        });
        attachmentsRestored += 1;
      }
    } catch {
      // keep workspace restoration even if an attachment entry fails
    }
  }

  return {
    state: {
      ...parsed,
      whiteboards: Array.isArray(parsed.whiteboards) ? parsed.whiteboards : [],
    },
    attachmentsRestored,
  };
}
