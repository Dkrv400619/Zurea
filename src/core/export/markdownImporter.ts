import JSZip from 'jszip';
import { DocumentItem, Space } from '../../types/workspace';
import { saveAttachmentBlob } from '../../store/attachmentsDb';
import { useKnowledgeStore } from '../../store/stores/useKnowledgeStore';
import {
  assembleWorkspaceSnapshot,
  useWorkspaceSyncStore,
} from '../../store/stores/useWorkspaceSyncStore';
import { saveWorkspaceState } from '../../store/db';
import { pickDefaultIcon } from '../../utils/iconLibrary';
import { uid } from '../../utils/id';

export interface ParsedImportDoc {
  relativePath: string;
  folderName: string | null;
  fileName: string;
  rawContent: string;
}

export interface ParsedImportAttachment {
  relativePath: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
}

export interface MarkdownImportPreview {
  sourceLabel: string;
  detectedFolders: string[];
  documents: ParsedImportDoc[];
  attachments: ParsedImportAttachment[];
}

export interface MarkdownImportOptions {
  mode: 'preserve-folders' | 'single-space';
  targetSpaceId: string | null;
  conflictPolicy: 'copy' | 'update';
}

export interface MarkdownImportResult {
  spacesCreated: number;
  documentsCreated: number;
  documentsUpdated: number;
  attachmentsSaved: number;
}

const BINARY_EXT_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function guessMimeFromName(name: string): string | null {
  const m = name.toLowerCase().match(/(\.[a-z0-9]+)$/);
  return m ? BINARY_EXT_MIME[m[1]] ?? null : null;
}

function normalizeLookup(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseFrontmatterResilient(raw: string): {
  meta: Record<string, string>;
  body: string;
} {
  const meta: Record<string, string> = {};
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta, body: raw };

  const yamlBlock = match[1];
  const body = raw.slice(match[0].length);
  for (const line of yamlBlock.split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    let val = kv[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (val) meta[key] = val;
  }
  return { meta, body };
}

/**
 * Stage 1: Inspect `.md` files or a `.zip` archive in memory without mutating stores.
 */
export async function inspectMarkdownImport(files: File[]): Promise<MarkdownImportPreview> {
  const documents: ParsedImportDoc[] = [];
  const attachments: ParsedImportAttachment[] = [];
  const foldersSet = new Set<string>();

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.zip')) {
      const zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files);
      for (const entry of entries) {
        if (entry.dir) continue;
        const cleanPath = entry.name.replace(/^\/+/, '');
        if (
          cleanPath.startsWith('__MACOSX/') ||
          cleanPath.includes('/.DS_Store') ||
          cleanPath.toLowerCase() === 'readme-export.txt'
        ) {
          continue;
        }
        const parts = cleanPath.split('/');
        const fileName = parts[parts.length - 1];
        const lowerName = fileName.toLowerCase();

        if (lowerName.endsWith('.md')) {
          const text = await entry.async('string');
          const topFolder = parts.length > 1 ? parts[0] : null;
          if (topFolder && topFolder.toLowerCase() !== 'attachments' && topFolder.toLowerCase() !== 'privado') {
            foldersSet.add(topFolder);
          }
          documents.push({
            relativePath: cleanPath,
            folderName: topFolder,
            fileName,
            rawContent: text,
          });
        } else {
          const mime = guessMimeFromName(fileName);
          if (mime) {
            const rawBlob = await entry.async('blob');
            attachments.push({
              relativePath: cleanPath,
              fileName,
              mimeType: mime,
              blob: new Blob([rawBlob], { type: mime }),
            });
          }
        }
      }
    } else if (lower.endsWith('.md') || lower.endsWith('.txt')) {
      const text = await file.text();
      documents.push({
        relativePath: file.name,
        folderName: null,
        fileName: file.name,
        rawContent: text,
      });
    } else {
      const mime = guessMimeFromName(file.name);
      if (mime) {
        attachments.push({
          relativePath: file.name,
          fileName: file.name,
          mimeType: mime,
          blob: file,
        });
      }
    }
  }

  return {
    sourceLabel: files.length === 1 ? files[0].name : `${files.length} arquivos`,
    detectedFolders: Array.from(foldersSet),
    documents,
    attachments,
  };
}

interface AttachmentRefMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

function convertInlineMarkdownToHtml(
  rawText: string,
  titleToDocId: Map<string, { id: string; title: string }>,
  attachMap: Map<string, AttachmentRefMeta>
): string {
  // 1. Protect inline code
  const codeSpans: string[] = [];
  let text = rawText.replace(/`([^`]+)`/g, (_, c: string) => {
    const idx = codeSpans.push(`<code>${escapeHtml(c)}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });

  // Escape raw HTML
  text = escapeHtml(text);

  // 2. Obsidian embedded attachment ![[file.ext]]
  text = text.replace(/!\[\[([^\]]+)\]\]/g, (_, rawRef: string) => {
    const clean = rawRef.split('|')[0].trim();
    const att = attachMap.get(clean.toLowerCase()) ?? attachMap.get(clean.split('/').pop()?.toLowerCase() || '');
    if (att) {
      return `<div data-attachment="true" data-attachment-id="${escapeHtml(att.id)}" data-name="${escapeHtml(att.name)}" data-mime="${escapeHtml(att.mimeType)}" data-size="${att.sizeBytes}" data-sha256="${escapeHtml(att.sha256)}">${escapeHtml(att.name)}</div>`;
    }
    return `![[${clean}]]`;
  });

  // 3. Markdown image ![alt](src)
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt: string, src: string) => {
    const decoded = decodeURIComponent(src.trim());
    const att =
      attachMap.get(decoded.toLowerCase()) ??
      attachMap.get(decoded.split('/').pop()?.toLowerCase() || '');
    if (att) {
      return `<div data-attachment="true" data-attachment-id="${escapeHtml(att.id)}" data-name="${escapeHtml(att.name)}" data-mime="${escapeHtml(att.mimeType)}" data-size="${att.sizeBytes}" data-sha256="${escapeHtml(att.sha256)}">${escapeHtml(alt || att.name)}</div>`;
    }
    return `<img src="${escapeHtml(src.trim())}" alt="${escapeHtml(alt)}" />`;
  });

  // 4. WikiLinks [[Target]] or [[Target|Alias]] -> native TipTap WikiLinkNode
  text = text.replace(/\[\[([^\]]+)\]\]/g, (_, inner: string) => {
    const [targetPart, aliasPart] = inner.split('|');
    const cleanTarget = (targetPart || '').split('#')[0].trim();
    const alias = aliasPart?.trim() || null;
    const resolved = titleToDocId.get(normalizeLookup(cleanTarget));
    const targetIdAttr = resolved ? ` data-target-id="${escapeHtml(resolved.id)}"` : '';
    const label = resolved?.title || cleanTarget;
    const aliasAttr = alias ? ` data-alias="${escapeHtml(alias)}"` : '';
    const display = alias ? `[[${escapeHtml(label)}|${escapeHtml(alias)}]]` : `[[${escapeHtml(label)}]]`;
    return `<span data-wiki-link=""${targetIdAttr} data-target-type="document" data-label="${escapeHtml(label)}" data-fallback-label="${escapeHtml(label)}"${aliasAttr} class="zurea-wiki-link">${display}</span>`;
  });

  // 5. Highlight ==text== -> calibrated TipTap Highlight
  text = text.replace(
    /==([^=]+)==/g,
    '<mark data-color="var(--hl-yellow)" style="background-color: var(--hl-yellow); color: inherit">$1</mark>'
  );

  // 6. Standard inline formatting
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Restore inline code
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => codeSpans[Number(idx)] ?? '');
  return text;
}

export function convertMarkdownBodyToTipTapHtml(
  md: string,
  titleToDocId: Map<string, { id: string; title: string }>,
  attachMap: Map<string, AttachmentRefMeta>
): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const htmlBlocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 1. Fenced code block
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing ```
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      htmlBlocks.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // 2. <details><summary>...</summary>...</details> -> ToggleBlockNode
    if (/^<details\b[^>]*>/i.test(line.trim())) {
      const detailLines: string[] = [line];
      i += 1;
      while (i < lines.length && !/<\/details>/i.test(lines[i])) {
        detailLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        detailLines.push(lines[i]);
        i += 1;
      }
      const rawDetails = detailLines.join('\n');
      const sumMatch = rawDetails.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);
      const summaryText = sumMatch ? sumMatch[1].trim() : 'Detalhes';
      const innerMd = rawDetails
        .replace(/^<details\b[^>]*>/i, '')
        .replace(/<\/details>\s*$/i, '')
        .replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, '')
        .trim();
      const innerHtml =
        convertMarkdownBodyToTipTapHtml(innerMd, titleToDocId, attachMap) || '<p></p>';
      htmlBlocks.push(
        `<div data-toggle-block="true" data-open="false" class="zurea-toggle-block"><div data-toggle-summary="true" class="zurea-toggle-summary">${convertInlineMarkdownToHtml(summaryText, titleToDocId, attachMap)}</div><div data-toggle-content="true" class="zurea-toggle-content">${innerHtml}</div></div>`
      );
      continue;
    }

    // 3. Obsidian Callout: > [!variant] Optional Title
    const calloutMatch = line.match(/^>\s*\[!([a-zA-Z]+)\]\s*(.*)$/);
    if (calloutMatch) {
      const rawVar = calloutMatch[1].toLowerCase();
      const variant = ['info', 'tip', 'warning', 'danger', 'note', 'law'].includes(rawVar)
        ? rawVar
        : rawVar === 'caution' || rawVar === 'error'
          ? 'danger'
          : rawVar === 'abstract' || rawVar === 'summary'
            ? 'note'
            : 'info';
      const title = calloutMatch[2].trim();
      const bodyLines: string[] = [];
      i += 1;
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        bodyLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      const bodyHtml =
        convertMarkdownBodyToTipTapHtml(bodyLines.join('\n'), titleToDocId, attachMap) || '<p></p>';
      const titleAttr = title ? ` data-title="${escapeHtml(title)}"` : '';
      htmlBlocks.push(
        `<div data-callout="true" data-variant="${variant}" data-icon="${variant}"${titleAttr} class="zurea-callout zurea-callout-${variant}">${bodyHtml}</div>`
      );
      continue;
    }

    // 4. PageCard shorthand exported by Zurea: > 📄 [[Title]]
    const cardMatch = line.match(/^>\s*📄\s*\[\[([^\]]+)\]\]\s*$/);
    if (cardMatch) {
      const cleanTitle = cardMatch[1].split('|')[0].trim();
      const resolved = titleToDocId.get(normalizeLookup(cleanTitle));
      const targetIdAttr = resolved ? ` data-target-id="${escapeHtml(resolved.id)}"` : '';
      const displayTitle = resolved?.title || cleanTitle;
      htmlBlocks.push(
        `<div data-page-card="true"${targetIdAttr} data-target-type="document" data-fallback-title="${escapeHtml(displayTitle)}" data-card-style="compact" class="zurea-page-card-static">${escapeHtml(displayTitle)}</div>`
      );
      i += 1;
      continue;
    }

    // 5. Blockquote
    if (/^>\s?/.test(line)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      const inner = convertMarkdownBodyToTipTapHtml(qLines.join('\n'), titleToDocId, attachMap);
      htmlBlocks.push(`<blockquote>${inner}</blockquote>`);
      continue;
    }

    // 6. Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      htmlBlocks.push(
        `<h${level}>${convertInlineMarkdownToHtml(hMatch[2].trim(), titleToDocId, attachMap)}</h${level}>`
      );
      i += 1;
      continue;
    }

    // 7. Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      htmlBlocks.push('<hr />');
      i += 1;
      continue;
    }

    // 8. Task list (- [ ] / - [x])
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        const tm = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/)!;
        const checked = tm[1].toLowerCase() === 'x';
        items.push(
          `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div><p>${convertInlineMarkdownToHtml(tm[2], titleToDocId, attachMap)}</p></div></li>`
        );
        i += 1;
      }
      htmlBlocks.push(`<ul data-type="taskList">${items.join('')}</ul>`);
      continue;
    }

    // 9. Bullet list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i]) && !/^\s*[-*]\s+\[[ xX]\]/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*+]\s+/, '');
        items.push(`<li><p>${convertInlineMarkdownToHtml(text, titleToDocId, attachMap)}</p></li>`);
        i += 1;
      }
      htmlBlocks.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // 10. Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li><p>${convertInlineMarkdownToHtml(text, titleToDocId, attachMap)}</p></li>`);
        i += 1;
      }
      htmlBlocks.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // 11. Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|>\s?|\s*[-*+]\s|\s*\d+\.\s|<details\b|---$|\*\*\*$)/i.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    const paraText = paraLines.join(' ').trim();
    if (paraText) {
      htmlBlocks.push(`<p>${convertInlineMarkdownToHtml(paraText, titleToDocId, attachMap)}</p>`);
    }
  }

  return htmlBlocks.join('') || '<p></p>';
}

/**
 * Stage 2: 2-pass import preserving [[WikiLink]] targetIds and deduplicated SHA-256 attachments,
 * committing all items in a single batch + single controlled sync.
 */
export async function executeMarkdownImport(
  preview: MarkdownImportPreview,
  options: MarkdownImportOptions
): Promise<MarkdownImportResult> {
  const now = new Date().toISOString();

  // Pass 1a: Save attachments into zurea-attachments-db (deduplicated by SHA-256)
  const attachMap = new Map<string, AttachmentRefMeta>();
  let attachmentsSaved = 0;
  for (const att of preview.attachments) {
    try {
      const attId = uid('att');
      const file = new File([att.blob], att.fileName, { type: att.mimeType });
      const saved = await saveAttachmentBlob(attId, file);
      const meta: AttachmentRefMeta = {
        id: attId,
        name: att.fileName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        sha256: saved.sha256,
      };
      attachMap.set(att.relativePath.toLowerCase(), meta);
      attachMap.set(att.fileName.toLowerCase(), meta);
      attachmentsSaved += 1;
    } catch {
      // skip unreadable attachment
    }
  }

  const knowledge = useKnowledgeStore.getState();
  const nextSpaces: Space[] = [...knowledge.spaces];
  const nextDocuments: DocumentItem[] = [...knowledge.documents];

  const spaceByNormName = new Map<string, Space>();
  for (const sp of nextSpaces) {
    spaceByNormName.set(normalizeLookup(sp.name), sp);
  }

  let spacesCreated = 0;
  const ensureSpace = (folderName: string | null): string | null => {
    if (options.mode === 'single-space') return options.targetSpaceId;
    if (!folderName || folderName.toLowerCase() === 'privado') return null;
    const key = normalizeLookup(folderName);
    const existing = spaceByNormName.get(key);
    if (existing) return existing.id;
    const created: Space = {
      id: uid('space'),
      parentSpaceId: null,
      name: folderName,
      icon: pickDefaultIcon('space', folderName),
      color: '#4F46E5',
      createdAt: now,
    };
    nextSpaces.push(created);
    spaceByNormName.set(key, created);
    spacesCreated += 1;
    return created.id;
  };

  // Pass 1b: Parse frontmatter & build title -> documentId index (existing + imported)
  const titleToDocId = new Map<string, { id: string; title: string }>();
  for (const existing of nextDocuments) {
    if (!existing.deletedAt && existing.title) {
      titleToDocId.set(normalizeLookup(existing.title), {
        id: existing.id,
        title: existing.title,
      });
    }
  }

  interface PendingDoc {
    docId: string;
    isUpdate: boolean;
    spaceId: string | null;
    title: string;
    bodyMd: string;
    dailyDate?: string;
    createdAt: string;
  }

  const pendingDocs: PendingDoc[] = [];

  for (const rawDoc of preview.documents) {
    const { meta, body } = parseFrontmatterResilient(rawDoc.rawContent);
    const fallbackTitle = rawDoc.fileName.replace(/\.md$/i, '').trim() || 'Nota importada';
    let cleanBody = body.trim();
    let title = meta.title || fallbackTitle;

    // Strip leading H1 if it matches the title
    const leadingH1 = cleanBody.match(/^#\s+(.+?)\r?\n+/);
    if (leadingH1) {
      if (!meta.title) title = leadingH1[1].trim();
      cleanBody = cleanBody.slice(leadingH1[0].length);
    }

    const spaceId = ensureSpace(meta.space || rawDoc.folderName);
    const normTitle = normalizeLookup(title);

    const existingMatch = nextDocuments.find(
      (d) =>
        !d.deletedAt &&
        d.spaceId === spaceId &&
        (normalizeLookup(d.title) === normTitle || (meta.id && d.id === meta.id))
    );

    if (existingMatch && options.conflictPolicy === 'update') {
      pendingDocs.push({
        docId: existingMatch.id,
        isUpdate: true,
        spaceId,
        title,
        bodyMd: cleanBody,
        dailyDate: meta.dailyDate,
        createdAt: existingMatch.createdAt,
      });
      titleToDocId.set(normTitle, { id: existingMatch.id, title });
    } else {
      const newId = uid('doc');
      const finalTitle =
        existingMatch && options.conflictPolicy === 'copy' ? `${title} (importado)` : title;
      pendingDocs.push({
        docId: newId,
        isUpdate: false,
        spaceId,
        title: finalTitle,
        bodyMd: cleanBody,
        dailyDate: meta.dailyDate,
        createdAt: meta.createdAt || now,
      });
      titleToDocId.set(normalizeLookup(finalTitle), { id: newId, title: finalTitle });
      if (!titleToDocId.has(normTitle)) {
        titleToDocId.set(normTitle, { id: newId, title: finalTitle });
      }
    }
  }

  // Pass 2: Convert Markdown bodies to native TipTap HTML with resolved WikiLink targetIds
  let documentsCreated = 0;
  let documentsUpdated = 0;

  for (const p of pendingDocs) {
    const html = convertMarkdownBodyToTipTapHtml(p.bodyMd, titleToDocId, attachMap);
    if (p.isUpdate) {
      const idx = nextDocuments.findIndex((d) => d.id === p.docId);
      if (idx >= 0) {
        nextDocuments[idx] = {
          ...nextDocuments[idx],
          title: p.title,
          content: html,
          updatedAt: now,
        };
        documentsUpdated += 1;
      }
    } else {
      nextDocuments.push({
        id: p.docId,
        spaceId: p.spaceId,
        parentId: null,
        title: p.title,
        icon: pickDefaultIcon('document', p.title),
        content: html,
        isPrivate: p.spaceId === null,
        isDailyNote: Boolean(p.dailyDate),
        dailyDate: p.dailyDate,
        createdAt: p.createdAt,
        updatedAt: now,
      });
      documentsCreated += 1;
    }
  }

  // Single batch state update + single IndexedDB persist + single controlled sync
  useKnowledgeStore.setState({
    spaces: nextSpaces,
    documents: nextDocuments,
  });

  const snap = assembleWorkspaceSnapshot();
  if (snap) {
    await saveWorkspaceState(snap, { forceFullRewrite: true });
    useWorkspaceSyncStore.getState().syncNow().catch(() => {});
  }

  return {
    spacesCreated,
    documentsCreated,
    documentsUpdated,
    attachmentsSaved,
  };
}
