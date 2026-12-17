import JSZip from 'jszip';
import { WorkspaceState } from '../../types/workspace';
import { isTutorialDocument, isTutorialSpace } from '../tutorials/tutorialSeed';
import { isItemLockedAndSealed } from '../security/vaultCrypto';
import { useVaultStore } from '../../store/stores/useVaultStore';
import { listAllAttachmentBlobs, StoredAttachmentBlob } from '../../store/attachmentsDb';
import {
  MarkdownSerializeContext,
  sanitizeFileName,
  serializeDocumentToMarkdown,
  serializeEntityToMarkdown,
} from './markdownSerializer';

export interface WorkspaceMarkdownExportOptions {
  scope: 'workspace' | 'space';
  spaceId?: string;
  includeAttachments: boolean;
  includeDatabases: boolean;
  includeTutorials: boolean;
  onProgress?: (percent: number, message: string) => void;
}

export interface WorkspaceMarkdownExportResult {
  fileName: string;
  documentsCount: number;
  entitiesCount: number;
  attachmentsCount: number;
  sizeBytes: number;
}

function escapeCsvCell(val: unknown): string {
  const str = Array.isArray(val) ? val.join('; ') : val == null ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function uniquePath(used: Set<string>, folder: string, baseName: string, ext: string): string {
  const safeBase = sanitizeFileName(baseName);
  let candidate = folder ? `${folder}/${safeBase}${ext}` : `${safeBase}${ext}`;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = folder ? `${folder}/${safeBase} (${n})${ext}` : `${safeBase} (${n})${ext}`;
    n += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function guessExtension(mimeType: string, originalName: string): string {
  const m = originalName.match(/(\.[a-zA-Z0-9]{1,8})$/);
  if (m) return m[1].toLowerCase();
  const map: Record<string, string> = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'application/pdf': '.pdf',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
    'video/mp4': '.mp4',
    'text/plain': '.txt',
    'text/csv': '.csv',
    'application/json': '.json',
  };
  return map[mimeType] || '';
}

export async function exportWorkspaceToMarkdownZip(
  state: WorkspaceState,
  options: WorkspaceMarkdownExportOptions
): Promise<WorkspaceMarkdownExportResult> {
  const zip = new JSZip();
  const usedPaths = new Set<string>();
  const report = (pct: number, msg: string) => options.onProgress?.(pct, msg);

  report(5, 'Preparando espaços e anexos...');

  // Collect allowed spaces (including descendant spaces if exporting a single space)
  let allowedSpaceIds: Set<string> | null = null;
  if (options.scope === 'space' && options.spaceId) {
    allowedSpaceIds = new Set([options.spaceId]);
    let added = true;
    while (added) {
      added = false;
      for (const sp of state.spaces) {
        if (sp.parentSpaceId && allowedSpaceIds.has(sp.parentSpaceId) && !allowedSpaceIds.has(sp.id)) {
          allowedSpaceIds.add(sp.id);
          added = true;
        }
      }
    }
  }

  const spacesToExport = state.spaces.filter((sp) => {
    if (!options.includeTutorials && isTutorialSpace(sp)) return false;
    if (allowedSpaceIds && !allowedSpaceIds.has(sp.id)) return false;
    return true;
  });
  const exportedSpaceIdSet = new Set(spacesToExport.map((s) => s.id));

  const isVaultUnlocked = useVaultStore.getState().isUnlocked;
  const docsToExport = state.documents.filter((d) => {
    if (d.deletedAt) return false;
    if (!options.includeTutorials && isTutorialDocument(d)) return false;
    if (isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)) return false;
    if (allowedSpaceIds) {
      return Boolean(d.spaceId && exportedSpaceIdSet.has(d.spaceId));
    }
    return true;
  });

  // Load attachments map from IndexedDB
  const allBlobs: StoredAttachmentBlob[] = options.includeAttachments
    ? await listAllAttachmentBlobs()
    : [];
  const blobById = new Map<string, StoredAttachmentBlob>();
  const attachmentPathMap = new Map<string, string>();
  const referencedAttachmentIds = new Set<string>();

  for (const rec of allBlobs) {
    blobById.set(rec.id, rec);
    const ext = guessExtension(rec.mimeType, rec.name || rec.id);
    const safeName = sanitizeFileName((rec.name || rec.id).replace(/\.[^.]+$/, ''), rec.id);
    const shortHash = (rec.sha256 || rec.id).slice(0, 8);
    const relPath = `attachments/${safeName}-${shortHash}${ext}`;
    attachmentPathMap.set(rec.id, relPath);
  }

  const ctx: MarkdownSerializeContext = {
    spaces: state.spaces,
    documents: state.documents,
    entities: state.entities,
    favorites: state.favorites,
    attachmentPathMap,
  };

  // 1. Export Documents
  report(20, `Exportando ${docsToExport.length} notas em Markdown...`);
  for (let i = 0; i < docsToExport.length; i++) {
    const doc = docsToExport[i];
    const space = doc.spaceId ? state.spaces.find((s) => s.id === doc.spaceId) : null;
    const folder = space ? sanitizeFileName(space.name, 'Espaco') : 'Privado';
    const md = serializeDocumentToMarkdown(doc, ctx, {
      includeFrontmatter: true,
      onAttachmentRef: (id) => referencedAttachmentIds.add(id),
    });
    const filePath = uniquePath(usedPaths, folder, doc.title || 'Sem titulo', '.md');
    zip.file(filePath, md);
  }

  // 2. Export Databases (.md per entity + _tabela.csv)
  let entitiesCount = 0;
  if (options.includeDatabases) {
    const dbsToExport = state.databases.filter((db) =>
      allowedSpaceIds ? exportedSpaceIdSet.has(db.spaceId) : true
    );
    report(50, `Exportando ${dbsToExport.length} bases de dados...`);

    for (const db of dbsToExport) {
      const dbFolder = `Bases/${sanitizeFileName(db.name, 'Base')}`;
      const dbEntities = state.entities.filter((e) => !e.deletedAt && e.databaseId === db.id);

      // Entity .md files
      for (const ent of dbEntities) {
        const md = serializeEntityToMarkdown(ent, db, ctx, {
          includeFrontmatter: true,
          onAttachmentRef: (id) => referencedAttachmentIds.add(id),
        });
        const filePath = uniquePath(usedPaths, dbFolder, ent.name || 'Entidade', '.md');
        zip.file(filePath, md);
        entitiesCount += 1;
      }

      // _tabela.csv summary
      const headers = ['ID', 'Nome', ...db.fields.map((f) => f.name), 'Criado em', 'Atualizado em'];
      const csvLines = [headers.map(escapeCsvCell).join(',')];
      for (const ent of dbEntities) {
        const row = [
          ent.id,
          ent.name,
          ...db.fields.map((f) => ent.values[f.id]),
          ent.createdAt,
          ent.updatedAt,
        ];
        csvLines.push(row.map(escapeCsvCell).join(','));
      }
      zip.file(`${dbFolder}/_tabela.csv`, `\uFEFF${csvLines.join('\n')}`);
    }
  }

  // 3. Bundle binary attachments
  let attachmentsCount = 0;
  if (options.includeAttachments && allBlobs.length > 0) {
    report(70, 'Empacotando anexos binários...');
    const toInclude =
      options.scope === 'workspace'
        ? allBlobs
        : allBlobs.filter((b) => referencedAttachmentIds.has(b.id));
    for (const rec of toInclude) {
      const relPath = attachmentPathMap.get(rec.id);
      if (relPath && rec.blob) {
        zip.file(relPath, rec.blob);
        attachmentsCount += 1;
      }
    }
  }

  // 4. README-export.txt
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const readme = [
    `Zurea — Exportação em Markdown`,
    `Data: ${now.toLocaleString('pt-BR')}`,
    `Workspace: ${state.workspaceName}`,
    `Escopo: ${options.scope === 'space' ? spacesToExport[0]?.name ?? 'Espaço' : 'Workspace completo'}`,
    `---`,
    `Notas (.md): ${docsToExport.length}`,
    `Entidades de Bases (.md): ${entitiesCount}`,
    `Anexos binários: ${attachmentsCount}`,
    ``,
    `Compatível com Obsidian, Notion e reimportação direta no Zurea.`,
  ].join('\n');
  zip.file('README-export.txt', readme);

  report(85, 'Compactando arquivo .zip...');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const fileName = `zurea-markdown-${dateStr}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  report(100, 'Exportação concluída!');
  return {
    fileName,
    documentsCount: docsToExport.length,
    entitiesCount,
    attachmentsCount,
    sizeBytes: blob.size,
  };
}
