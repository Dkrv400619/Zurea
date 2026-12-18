import JSZip from 'jszip';
import { DocumentItem, Space, Whiteboard, WorkspaceState } from '../types/workspace';
import { htmlToMarkdown, markdownToHtml } from './backlinks';
import { evaluateFormula } from './formulas';
import { evaluateRollup } from '../core/database/rollupEngine';
import { uid } from './id';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useVaultStore } from '../store/stores/useVaultStore';

function safeFileName(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'Untitled'
  );
}

function yamlEscape(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '\\"');
  return `"${s}"`;
}

/**
 * Exports the entire Zurea workspace as a complete, ready-to-open Obsidian Vault (.zip):
 * - Organized by Space folders + Private / Daily Notes
 * - YAML frontmatter on every Document & Entity
 * - Database Relations exported as Obsidian [[Wiki-links]] so Obsidian Graph View works immediately
 * - Whiteboards exported as official JSON Canvas (.canvas) files!
 */
export async function exportObsidianVaultZip(state: WorkspaceState): Promise<void> {
  const zip = new JSZip();
  const rootName = safeFileName(state.workspaceName || 'Zurea-Vault');
  const root = zip.folder(rootName)!;

  // Root README index
  const isVaultUnlocked = useVaultStore.getState().isUnlocked;
  const activeDocs = state.documents.filter(
    (d) => !d.deletedAt && !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)
  );
  const activeEntities = state.entities.filter((e) => !e.deletedAt);
  const docTitleById = new Map(activeDocs.map((d) => [d.id, d.title || 'Untitled']));
  const entNameById = new Map(activeEntities.map((e) => [e.id, e.name || 'Untitled']));
  const resolveLiveTitle = (
    targetId: string,
    targetType: 'document' | 'entity',
    fallbackLabel: string
  ) =>
    targetType === 'entity'
      ? entNameById.get(targetId) ?? fallbackLabel
      : docTitleById.get(targetId) ?? fallbackLabel;

  const readmeLines = [
    `# ${state.workspaceName} — Obsidian Vault`,
    '',
    `Exportado do **Zurea** em ${new Date().toLocaleString('pt-BR')}.`,
    '',
    '## Conteúdo do Vault',
    `- **Spaces**: ${state.spaces.length}`,
    `- **Databases**: ${state.databases.length}`,
    `- **Documentos**: ${activeDocs.length}`,
    `- **Registros (Entities)**: ${activeEntities.length}`,
    `- **Whiteboards (.canvas)**: ${state.whiteboards.length}`,
    '',
    '## Spaces',
    ...state.spaces.map((s) => `- **${s.icon} ${s.name}**`),
    '',
  ];
  root.file('README.md', readmeLines.join('\n'));

  // 1. Export Documents
  for (const doc of activeDocs) {
    const space = doc.spaceId ? state.spaces.find((s) => s.id === doc.spaceId) : null;
    const folderPath = doc.isDailyNote
      ? 'Daily Notes'
      : doc.isPrivate
        ? 'Private'
        : safeFileName(space?.name ?? 'General');

    const frontmatter = [
      '---',
      `title: ${yamlEscape(doc.title || 'Untitled')}`,
      `type: document`,
      `space: ${yamlEscape(space?.name ?? (doc.isPrivate ? 'Private' : 'General'))}`,
      `created: ${yamlEscape(doc.createdAt)}`,
      `updated: ${yamlEscape(doc.updatedAt)}`,
      '---',
      '',
    ].join('\n');

    let body = htmlToMarkdown(doc.title || 'Untitled', doc.content, resolveLiveTitle);
    if (doc.mermaidCode?.trim()) {
      body += `\n\n## Diagrama Mermaid\n\n\`\`\`mermaid\n${doc.mermaidCode.trim()}\n\`\`\`\n`;
    }

    root.folder(folderPath)!.file(`${safeFileName(doc.title || doc.id)}.md`, frontmatter + body);
  }

  // 2. Export Database Entities with YAML properties & [[Wiki-links]] for Relations
  for (const db of state.databases) {
    const space = state.spaces.find((s) => s.id === db.spaceId);
    const dbFolder = root.folder(safeFileName(space?.name ?? 'Workspace'))!.folder(safeFileName(db.name))!;
    const dbEntities = activeEntities.filter((e) => e.databaseId === db.id);

    for (const ent of dbEntities) {
      const fmLines: string[] = [
        '---',
        `title: ${yamlEscape(ent.name)}`,
        `type: ${yamlEscape(db.name)}`,
        `space: ${yamlEscape(space?.name ?? 'Workspace')}`,
        `created: ${yamlEscape(ent.createdAt)}`,
        `updated: ${yamlEscape(ent.updatedAt)}`,
      ];

      const relationSections: string[] = [];

      for (const f of db.fields) {
        const key = f.name.toLowerCase().replace(/[^a-z0-9_]/g, '_') || f.id;
        if (f.type === 'formula') {
          fmLines.push(
            `${key}: ${yamlEscape(
              evaluateFormula(f.formulaExpression, ent, db, {
                allDatabases: state.databases,
                allEntities: state.entities,
              })
            )}`
          );
          continue;
        }
        if (f.type === 'rollup') {
          const r = evaluateRollup(ent, f, db, state.databases, state.entities);
          fmLines.push(`${key}: ${yamlEscape(r.formatted)}`);
          continue;
        }
        const v = ent.values[f.id];
        if (v === undefined || v === null || v === '') continue;

        if (f.type === 'select' && typeof v === 'string') {
          const label = f.options?.find((o) => o.id === v)?.label ?? v;
          fmLines.push(`${key}: ${yamlEscape(label)}`);
        } else if (f.type === 'multi-select' && Array.isArray(v)) {
          const labels = v.map((id) => f.options?.find((o) => o.id === id)?.label ?? id);
          fmLines.push(`${key}: [${labels.map(yamlEscape).join(', ')}]`);
        } else if (f.type === 'relation' && Array.isArray(v)) {
          const linkedNames = v
            .map((tid) => activeEntities.find((x) => x.id === tid)?.name)
            .filter(Boolean) as string[];
          if (linkedNames.length > 0) {
            fmLines.push(`${key}: [${linkedNames.map((n) => yamlEscape(`[[${n}]]`)).join(', ')}]`);
            relationSections.push(
              `### ${f.name}\n${linkedNames.map((n) => `- [[${n}]]`).join('\n')}`
            );
          }
        } else if (f.type === 'checkbox') {
          fmLines.push(`${key}: ${Boolean(v)}`);
        } else if (f.type === 'number') {
          fmLines.push(`${key}: ${v}`);
        } else {
          fmLines.push(`${key}: ${yamlEscape(v)}`);
        }
      }

      fmLines.push('---', '');

      let body = htmlToMarkdown(ent.name, ent.content, resolveLiveTitle);
      if (relationSections.length > 0) {
        body += `\n\n## Relações\n\n${relationSections.join('\n\n')}\n`;
      }

      dbFolder.file(`${safeFileName(ent.name || ent.id)}.md`, fmLines.join('\n') + body);
    }
  }

  // 3. Export Whiteboards as official Obsidian JSON Canvas (.canvas) files
  for (const wb of state.whiteboards) {
    const space = state.spaces.find((s) => s.id === wb.spaceId);
    const canvasData = {
      nodes: wb.nodes.map((n) => {
        if (n.type === 'entity' && n.entityId) {
          const ent = activeEntities.find((e) => e.id === n.entityId);
          return {
            id: n.id,
            type: 'text',
            x: n.x,
            y: n.y,
            width: n.width,
            height: n.height,
            text: ent ? `[[${ent.name}]]` : n.text,
          };
        }
        return {
          id: n.id,
          type: 'text',
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          text: n.text,
        };
      }),
      edges: wb.edges.map((e) => ({
        id: e.id,
        fromNode: e.fromNodeId,
        toNode: e.toNodeId,
        label: e.label ?? '',
      })),
    };

    root
      .folder(safeFileName(space?.name ?? 'Whiteboards'))!
      .file(`${safeFileName(wb.name)}.canvas`, JSON.stringify(canvasData, null, 2));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rootName}-obsidian-vault.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface ImportedVaultPayload {
  spaces: Space[];
  documents: DocumentItem[];
  whiteboards: Whiteboard[];
}

interface RawVaultEntry {
  relativePath: string;
  content: string;
}

const SPACE_COLORS = ['#C86D20', '#3B82F6', '#10B981', '#8B5CF6', '#EC4899', '#F59E0B'];

function parseFrontmatterAndBody(md: string): {
  meta: Record<string, string>;
  body: string;
  mermaidCode?: string;
} {
  const normalized = md.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const meta: Record<string, string> = {};
  let body = normalized;

  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    body = normalized.slice(fmMatch[0].length);
    for (const line of fmMatch[1].split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        if (key && val) meta[key] = val;
      }
    }
  }

  // Extract first ```mermaid block if present
  let mermaidCode: string | undefined;
  const mmdMatch = body.match(/```mermaid\s*\n([\s\S]*?)```/i);
  if (mmdMatch) {
    mermaidCode = mmdMatch[1].trim();
    body = body.replace(mmdMatch[0], '').trim();
  }

  return { meta, body, mermaidCode };
}

function buildVaultImport(entries: RawVaultEntry[], existingSpaces: Space[]): ImportedVaultPayload {
  const now = new Date().toISOString();
  const spaceByName = new Map<string, Space>();
  for (const sp of existingSpaces) {
    spaceByName.set(sp.name.toLowerCase(), sp);
  }

  const newSpaces: Space[] = [];
  const newDocs: DocumentItem[] = [];
  const newWhiteboards: Whiteboard[] = [];

  const getOrCreateSpace = (folderName: string): Space => {
    const clean = folderName.trim() || 'Obsidian Import';
    const key = clean.toLowerCase();
    const existing = spaceByName.get(key);
    if (existing) return existing;
    const created: Space = {
      id: uid('space'),
      name: clean,
      icon: '🟣',
      color: SPACE_COLORS[(existingSpaces.length + newSpaces.length) % SPACE_COLORS.length],
      createdAt: now,
    };
    spaceByName.set(key, created);
    newSpaces.push(created);
    return created;
  };

  // Strip common top-level wrapper folder if all entries share one (typical for .zip vaults)
  const paths = entries.map((e) => e.relativePath.replace(/\\/g, '/').replace(/^\/+/, ''));
  const firstSegments = new Set(paths.map((p) => p.split('/')[0]));
  const stripRoot = firstSegments.size === 1 && paths.every((p) => p.includes('/'));

  const pendingMdDocs: Array<{
    id: string;
    spaceId: string | null;
    title: string;
    icon: string;
    cleanedBody: string;
    mermaidCode?: string;
    isPrivate: boolean;
    isDailyNote: boolean;
    dailyDate?: string;
    createdAt: string;
    updatedAt: string;
  }> = [];
  const docByNormTitle = new Map<string, { id: string; title: string }>();

  const normalizeKey = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  entries.forEach((entry, idx) => {
    let rel = paths[idx];
    if (stripRoot) {
      rel = rel.slice(rel.indexOf('/') + 1);
    }
    if (!rel || rel.startsWith('.obsidian/') || rel.includes('/.obsidian/') || rel.startsWith('__MACOSX/')) {
      return;
    }

    const parts = rel.split('/').filter(Boolean);
    const fileName = parts[parts.length - 1] ?? '';
    const topFolder = parts.length > 1 ? parts[0] : 'Obsidian Vault';
    const lowerFile = fileName.toLowerCase();

    if (lowerFile.endsWith('.md')) {
      const { meta, body, mermaidCode } = parseFrontmatterAndBody(entry.content);
      const baseTitle = meta.title || fileName.replace(/\.md$/i, '') || 'Untitled';
      const isPrivate =
        topFolder.toLowerCase() === 'private' || topFolder.toLowerCase() === 'daily notes';
      const isDaily = topFolder.toLowerCase() === 'daily notes';
      const space = isPrivate ? null : getOrCreateSpace(meta.space || topFolder);

      // Remove duplicate leading H1 if it matches title
      const cleanedBody = body.replace(
        new RegExp(`^#\\s+${baseTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n+`, 'i'),
        ''
      );

      const id = uid('doc');
      pendingMdDocs.push({
        id,
        spaceId: space ? space.id : null,
        title: baseTitle,
        icon: isDaily ? '📅' : '📝',
        cleanedBody,
        mermaidCode,
        isPrivate,
        isDailyNote: isDaily,
        dailyDate: isDaily ? baseTitle.match(/\d{4}-\d{2}-\d{2}/)?.[0] : undefined,
        createdAt: meta.created || now,
        updatedAt: meta.updated || now,
      });

      const normTitle = normalizeKey(baseTitle);
      if (normTitle && !docByNormTitle.has(normTitle)) {
        docByNormTitle.set(normTitle, { id, title: baseTitle });
      }
      const normFile = normalizeKey(fileName.replace(/\.md$/i, ''));
      if (normFile && !docByNormTitle.has(normFile)) {
        docByNormTitle.set(normFile, { id, title: baseTitle });
      }
    } else if (lowerFile.endsWith('.canvas')) {
      try {
        const parsed = JSON.parse(entry.content) as {
          nodes?: Array<{ id?: string; x?: number; y?: number; width?: number; height?: number; text?: string; file?: string }>;
          edges?: Array<{ id?: string; fromNode?: string; toNode?: string; label?: string }>;
        };
        const space = getOrCreateSpace(topFolder);
        const wbNodes = (parsed.nodes ?? []).map((n, nIdx) => ({
          id: n.id || uid('wn'),
          type: 'sticky' as const,
          x: typeof n.x === 'number' ? Math.max(20, Math.round(n.x + 200)) : 80 + nIdx * 40,
          y: typeof n.y === 'number' ? Math.max(20, Math.round(n.y + 150)) : 80 + nIdx * 30,
          width: typeof n.width === 'number' ? Math.max(160, Math.round(n.width)) : 220,
          height: typeof n.height === 'number' ? Math.max(90, Math.round(n.height)) : 120,
          text: n.text || (n.file ? `[[${n.file.replace(/\.md$/i, '')}]]` : 'Canvas Node'),
          color: '#FEF3C7',
        }));
        const wbEdges = (parsed.edges ?? [])
          .filter((e) => e.fromNode && e.toNode)
          .map((e) => ({
            id: e.id || uid('we'),
            fromNodeId: e.fromNode!,
            toNodeId: e.toNode!,
            label: e.label,
          }));
        newWhiteboards.push({
          id: uid('wb'),
          spaceId: space.id,
          name: fileName.replace(/\.canvas$/i, '') || 'Obsidian Canvas',
          icon: '🎨',
          nodes: wbNodes,
          edges: wbEdges,
          createdAt: now,
          updatedAt: now,
        });
      } catch {
        // Ignore malformed canvas file
      }
    }
  });

  // Pass 2: convert Markdown -> HTML resolving [[Wiki-links]] to WikiLinkNode targetIds
  const resolveImportedWikiTarget = (rawTarget: string) => {
    const match = docByNormTitle.get(normalizeKey(rawTarget));
    if (!match) return null;
    return { id: match.id, type: 'document' as const, title: match.title };
  };

  for (const item of pendingMdDocs) {
    newDocs.push({
      id: item.id,
      spaceId: item.spaceId,
      title: item.title,
      icon: item.icon,
      content: markdownToHtml(item.cleanedBody, resolveImportedWikiTarget),
      mermaidCode: item.mermaidCode,
      isPrivate: item.isPrivate,
      isDailyNote: item.isDailyNote,
      dailyDate: item.dailyDate,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { spaces: newSpaces, documents: newDocs, whiteboards: newWhiteboards };
}

export async function parseObsidianVaultZip(
  file: File,
  existingSpaces: Space[]
): Promise<ImportedVaultPayload> {
  const zip = await JSZip.loadAsync(file);
  const entries: RawVaultEntry[] = [];

  const filePromises: Promise<void>[] = [];
  zip.forEach((relativePath, zipEntry) => {
    if (zipEntry.dir) return;
    const lower = relativePath.toLowerCase();
    if (!lower.endsWith('.md') && !lower.endsWith('.canvas')) return;
    filePromises.push(
      zipEntry.async('string').then((content) => {
        entries.push({ relativePath, content });
      })
    );
  });
  await Promise.all(filePromises);
  return buildVaultImport(entries, existingSpaces);
}

export async function parseObsidianVaultFolder(
  files: FileList | File[],
  existingSpaces: Space[]
): Promise<ImportedVaultPayload> {
  const list = Array.from(files).filter((f) => {
    const lower = f.name.toLowerCase();
    return lower.endsWith('.md') || lower.endsWith('.canvas');
  });
  const entries: RawVaultEntry[] = await Promise.all(
    list.map(async (f) => ({
      relativePath: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      content: await f.text(),
    }))
  );
  return buildVaultImport(entries, existingSpaces);
}
