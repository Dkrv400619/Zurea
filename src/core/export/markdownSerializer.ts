import {
  Database,
  DocumentItem,
  Entity,
  FieldValue,
  Space,
} from '../../types/workspace';

export interface MarkdownSerializeContext {
  spaces: Space[];
  documents: DocumentItem[];
  entities: Entity[];
  favorites?: Array<{ kind: string; id: string }>;
  /** Optional map of attachmentId -> relative path (e.g. "attachments/abc.png") for ZIP exports */
  attachmentPathMap?: Map<string, string>;
}

export interface MarkdownSerializeOptions {
  includeFrontmatter?: boolean;
  /** Optional callback notified whenever an attachmentId is encountered during serialization */
  onAttachmentRef?: (attachmentId: string) => void;
}

export function sanitizeFileName(raw: string, fallback = 'sem-titulo'): string {
  const cleaned = (raw || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '');
  return cleaned || fallback;
}

function escapeYamlScalar(value: string): string {
  if (
    value === '' ||
    /[:#\[\]{},&*!|>'"%@`\n\r]/.test(value) ||
    /^\s|\s$/.test(value) ||
    /^(true|false|null|~|\d+(\.\d+)?)$/i.test(value)
  ) {
    return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
  }
  return value;
}

function buildYamlFrontmatter(fields: Record<string, unknown>): string {
  const lines: string[] = ['---'];
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined || val === null || val === '') continue;
    if (Array.isArray(val)) {
      if (val.length === 0) continue;
      lines.push(`${key}:`);
      for (const item of val) {
        lines.push(`  - ${escapeYamlScalar(String(item))}`);
      }
    } else if (typeof val === 'boolean' || typeof val === 'number') {
      lines.push(`${key}: ${String(val)}`);
    } else {
      lines.push(`${key}: ${escapeYamlScalar(String(val))}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

function resolveLiveTitle(
  targetId: string | null,
  targetType: 'document' | 'entity',
  fallback: string,
  ctx: MarkdownSerializeContext
): string {
  if (targetId) {
    if (targetType === 'entity') {
      const ent = ctx.entities.find((e) => e.id === targetId && !e.deletedAt);
      if (ent?.name) return ent.name;
    } else {
      const doc = ctx.documents.find((d) => d.id === targetId && !d.deletedAt);
      if (doc?.title) return doc.title;
    }
  }
  return fallback || 'Sem título';
}

function serializeInlineChildren(
  el: Node,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions
): string {
  let out = '';
  el.childNodes.forEach((child) => {
    out += serializeInlineNode(child, ctx, opts);
  });
  return out;
}

function serializeInlineNode(
  node: Node,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions
): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // WikiLinkNode -> [[Current Title]] or [[Current Title|Alias]]
  if (el.hasAttribute('data-wiki-link')) {
    const targetId = el.getAttribute('data-target-id');
    const targetType = el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document';
    const fallback =
      el.getAttribute('data-fallback-label') ||
      el.getAttribute('data-label') ||
      (el.textContent || '').replace(/^\[\[|\]\]$/g, '').split('|')[0].trim();
    const alias = el.getAttribute('data-alias');
    const liveTitle = resolveLiveTitle(targetId, targetType, fallback, ctx);
    return alias ? `[[${liveTitle}|${alias}]]` : `[[${liveTitle}]]`;
  }

  if (tag === 'br') return '  \n';
  if (tag === 'strong' || tag === 'b') {
    const inner = serializeInlineChildren(el, ctx, opts);
    return inner.trim() ? `**${inner}**` : '';
  }
  if (tag === 'em' || tag === 'i') {
    const inner = serializeInlineChildren(el, ctx, opts);
    return inner.trim() ? `*${inner}*` : '';
  }
  if (tag === 's' || tag === 'del' || tag === 'strike') {
    const inner = serializeInlineChildren(el, ctx, opts);
    return inner.trim() ? `~~${inner}~~` : '';
  }
  if (tag === 'u') {
    const inner = serializeInlineChildren(el, ctx, opts);
    return inner.trim() ? `<u>${inner}</u>` : '';
  }
  if (tag === 'code') {
    const text = el.textContent || '';
    return `\`${text.replace(/`/g, '\\`')}\``;
  }
  if (tag === 'mark') {
    const inner = serializeInlineChildren(el, ctx, opts);
    return inner.trim() ? `==${inner}==` : '';
  }
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    const inner = serializeInlineChildren(el, ctx, opts) || href;
    return href ? `[${inner}](${href})` : inner;
  }
  if (tag === 'img') {
    const attachId = el.getAttribute('data-attachment-id');
    const alt = el.getAttribute('alt') || 'imagem';
    if (attachId) {
      opts.onAttachmentRef?.(attachId);
      const rel = ctx.attachmentPathMap?.get(attachId);
      if (rel) return `![${alt}](${rel})`;
    }
    const src = el.getAttribute('src') || '';
    return src ? `![${alt}](${src})` : '';
  }

  return serializeInlineChildren(el, ctx, opts);
}

function serializeTable(
  table: HTMLElement,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions
): string {
  const rows = Array.from(table.querySelectorAll('tr'));
  if (rows.length === 0) return '';

  const matrix = rows.map((tr) =>
    Array.from(tr.children).map((cell) =>
      serializeInlineChildren(cell, ctx, opts)
        .replace(/\n+/g, ' ')
        .replace(/\|/g, '\\|')
        .trim()
    )
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const padRow = (r: string[]) => {
    const copy = [...r];
    while (copy.length < colCount) copy.push('');
    return `| ${copy.join(' | ')} |`;
  };

  const header = padRow(matrix[0]);
  const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
  const body = matrix.slice(1).map(padRow);
  return [header, sep, ...body].join('\n');
}

function serializeList(
  listEl: HTMLElement,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions,
  indent = 0
): string {
  const isTaskList = listEl.getAttribute('data-type') === 'taskList';
  const isOrdered = listEl.tagName.toLowerCase() === 'ol';
  const pad = '  '.repeat(indent);
  const lines: string[] = [];

  const items = Array.from(listEl.children).filter((c) => c.tagName.toLowerCase() === 'li');
  items.forEach((li, idx) => {
    const el = li as HTMLElement;
    let prefix = isOrdered ? `${idx + 1}. ` : '- ';
    if (isTaskList || el.getAttribute('data-type') === 'taskItem') {
      const checked = el.getAttribute('data-checked') === 'true';
      prefix = checked ? '- [x] ' : '- [ ] ';
    }

    const textParts: string[] = [];
    const nestedLists: string[] = [];

    const walkItemChildren = (container: HTMLElement) => {
      Array.from(container.childNodes).forEach((ch) => {
        if (ch.nodeType === Node.TEXT_NODE) {
          const t = (ch.textContent || '').trim();
          if (t) textParts.push(t);
          return;
        }
        if (ch.nodeType !== Node.ELEMENT_NODE) return;
        const cEl = ch as HTMLElement;
        const cTag = cEl.tagName.toLowerCase();
        if (cTag === 'label') return; // skip taskItem checkbox label
        if (cTag === 'ul' || cTag === 'ol') {
          nestedLists.push(serializeList(cEl, ctx, opts, indent + 1));
        } else if (cTag === 'div') {
          walkItemChildren(cEl);
        } else if (cTag === 'p') {
          const txt = serializeInlineChildren(cEl, ctx, opts).trim();
          if (txt) textParts.push(txt);
        } else {
          const txt = serializeInlineNode(cEl, ctx, opts).trim();
          if (txt) textParts.push(txt);
        }
      });
    };

    walkItemChildren(el);
    lines.push(`${pad}${prefix}${textParts.join(' ')}`);
    for (const nested of nestedLists) {
      if (nested) lines.push(nested);
    }
  });

  return lines.join('\n');
}

function serializeBlocks(
  container: Node,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions
): string {
  const blocks: string[] = [];

  container.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').trim();
      if (t) blocks.push(t);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    // 1. PageCardNode -> > 📄 [[Current Title]]
    if (el.hasAttribute('data-page-card')) {
      const targetId = el.getAttribute('data-target-id');
      const targetType = el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document';
      const fallback = el.getAttribute('data-fallback-title') || el.textContent?.trim() || 'Subpágina';
      const liveTitle = resolveLiveTitle(targetId, targetType, fallback, ctx);
      blocks.push(`> 📄 [[${liveTitle}]]`);
      return;
    }

    // 2. CalloutNode -> Obsidian > [!variant] Title
    if (el.hasAttribute('data-callout')) {
      const variant = (el.getAttribute('data-variant') || 'info').toLowerCase();
      const title = (el.getAttribute('data-title') || '').trim();
      const innerMd = serializeBlocks(el, ctx, opts);
      const header = title ? `> [!${variant}] ${title}` : `> [!${variant}]`;
      const quotedLines = innerMd
        .split('\n')
        .map((line) => (line.trim() ? `> ${line}` : '>'))
        .join('\n');
      blocks.push(quotedLines ? `${header}\n${quotedLines}` : header);
      return;
    }

    // 3. ToggleBlockNode -> <details><summary>...</summary>...</details>
    if (el.hasAttribute('data-toggle-block')) {
      const summaryEl = el.querySelector(':scope > div[data-toggle-summary]');
      const contentEl = el.querySelector(':scope > div[data-toggle-content]');
      const summary =
        (summaryEl ? serializeInlineChildren(summaryEl, ctx, opts).trim() : '') ||
        el.getAttribute('data-title') ||
        'Detalhes';
      const bodyMd = contentEl
        ? serializeBlocks(contentEl, ctx, opts)
        : serializeBlocks(el, ctx, opts);
      blocks.push(`<details>\n<summary>${summary}</summary>\n\n${bodyMd}\n\n</details>`);
      return;
    }

    // 4. AttachmentNode -> ![name](attachments/...) or [name](attachments/...)
    if (el.hasAttribute('data-attachment')) {
      const attachId = el.getAttribute('data-attachment-id') || '';
      const name = el.getAttribute('data-name') || 'anexo';
      const mime = el.getAttribute('data-mime') || '';
      if (attachId) opts.onAttachmentRef?.(attachId);
      const rel = (attachId && ctx.attachmentPathMap?.get(attachId)) || `attachments/${sanitizeFileName(name)}`;
      blocks.push(mime.startsWith('image/') ? `![${name}](${rel})` : `[📎 ${name}](${rel})`);
      return;
    }

    // 5. Headings
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag.charAt(1));
      const text = serializeInlineChildren(el, ctx, opts).trim();
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`);
      return;
    }

    // 6. Code block
    if (tag === 'pre') {
      const codeEl = el.querySelector('code');
      const cls = codeEl?.className || '';
      const langMatch = cls.match(/language-([a-zA-Z0-9_-]+)/);
      const lang = langMatch?.[1] || '';
      const code = (codeEl?.textContent ?? el.textContent ?? '').replace(/\n$/, '');
      blocks.push(`\`\`\`${lang}\n${code}\n\`\`\``);
      return;
    }

    // 7. Blockquote
    if (tag === 'blockquote') {
      const inner = serializeBlocks(el, ctx, opts);
      const quoted = inner
        .split('\n')
        .map((line) => (line.trim() ? `> ${line}` : '>'))
        .join('\n');
      if (quoted) blocks.push(quoted);
      return;
    }

    // 8. Lists
    if (tag === 'ul' || tag === 'ol') {
      const listMd = serializeList(el, ctx, opts, 0);
      if (listMd) blocks.push(listMd);
      return;
    }

    // 9. Table
    if (tag === 'table') {
      const tableMd = serializeTable(el, ctx, opts);
      if (tableMd) blocks.push(tableMd);
      return;
    }

    // 10. Horizontal rule
    if (tag === 'hr') {
      blocks.push('---');
      return;
    }

    // 11. Paragraph
    if (tag === 'p') {
      const text = serializeInlineChildren(el, ctx, opts).trim();
      if (text) blocks.push(text);
      return;
    }

    // 12. Standalone image
    if (tag === 'img') {
      const md = serializeInlineNode(el, ctx, opts).trim();
      if (md) blocks.push(md);
      return;
    }

    // Fallback container (e.g. columns / generic div)
    const nested = serializeBlocks(el, ctx, opts);
    if (nested) blocks.push(nested);
  });

  return blocks.join('\n\n').trim();
}

export function htmlToPortableMarkdown(
  html: string,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions = {}
): string {
  if (!html || !html.trim()) return '';
  if (typeof DOMParser === 'undefined') return html;
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild ?? doc.body;
  return serializeBlocks(root, ctx, opts);
}

export function serializeDocumentToMarkdown(
  doc: DocumentItem,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions = {}
): string {
  const spaceName = doc.spaceId
    ? ctx.spaces.find((s) => s.id === doc.spaceId)?.name ?? 'Espaço'
    : 'Privado';
  const isPinned = Boolean(
    ctx.favorites?.some((f) => f.kind === 'document' && f.id === doc.id)
  );

  // Extract tags from document properties if any multi-select / select named Tag(s)
  const tags: string[] = [];
  for (const prop of doc.properties ?? []) {
    if (/tag|etiqueta/i.test(prop.name)) {
      if (Array.isArray(prop.value)) {
        tags.push(...prop.value.map(String));
      } else if (prop.value) {
        tags.push(String(prop.value));
      }
    }
  }

  const frontmatter =
    opts.includeFrontmatter !== false
      ? buildYamlFrontmatter({
          id: doc.id,
          title: doc.title || 'Sem título',
          space: spaceName,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
          tags: tags.length > 0 ? tags : undefined,
          dailyDate: doc.dailyDate,
          isPinned: isPinned ? true : undefined,
        })
      : '';

  const body = htmlToPortableMarkdown(doc.content, ctx, opts);
  return `${frontmatter}# ${doc.title || 'Sem título'}\n\n${body}\n`;
}

function formatFieldValueForYaml(val: FieldValue): unknown {
  if (val === null || val === undefined || val === '') return undefined;
  if (Array.isArray(val)) return val.length > 0 ? val : undefined;
  return val;
}

export function serializeEntityToMarkdown(
  entity: Entity,
  db: Database,
  ctx: MarkdownSerializeContext,
  opts: MarkdownSerializeOptions = {}
): string {
  const spaceName = ctx.spaces.find((s) => s.id === db.spaceId)?.name ?? 'Espaço';
  const fm: Record<string, unknown> = {
    id: entity.id,
    title: entity.name || 'Sem nome',
    database: db.name,
    space: spaceName,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };

  for (const field of db.fields) {
    if (field.type === 'formula' || field.type === 'rollup') continue;
    const raw = entity.values[field.id];
    const formatted = formatFieldValueForYaml(raw);
    if (formatted !== undefined) {
      fm[sanitizeFileName(field.name, field.id).replace(/\s+/g, '_')] = formatted;
    }
  }

  const frontmatter = opts.includeFrontmatter !== false ? buildYamlFrontmatter(fm) : '';
  const body = htmlToPortableMarkdown(entity.content, ctx, opts);
  return `${frontmatter}# ${entity.name || 'Sem nome'}\n\n${body}\n`;
}

/**
 * Builds clean inline-styled HTML suitable for ClipboardItem (`text/html`)
 * when pasting into Google Docs, Word, or Email clients.
 */
export function buildRichHtmlForClipboard(
  doc: DocumentItem,
  ctx: MarkdownSerializeContext
): string {
  if (typeof DOMParser === 'undefined') return `<h1>${doc.title}</h1>${doc.content}`;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${doc.content}</div>`, 'text/html');
  const root = parsed.body.firstElementChild ?? parsed.body;

  // Resolve wikiLinks & pageCards to clean readable text
  root.querySelectorAll('span[data-wiki-link]').forEach((el) => {
    const targetId = el.getAttribute('data-target-id');
    const targetType = el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document';
    const fallback = el.getAttribute('data-fallback-label') || el.getAttribute('data-label') || '';
    const alias = el.getAttribute('data-alias');
    const liveTitle = resolveLiveTitle(targetId, targetType, fallback, ctx);
    const span = parsed.createElement('span');
    span.textContent = alias || liveTitle;
    span.setAttribute('style', 'color:#4F46E5;font-weight:500;text-decoration:underline;');
    el.replaceWith(span);
  });

  root.querySelectorAll('div[data-page-card]').forEach((el) => {
    const targetId = el.getAttribute('data-target-id');
    const targetType = el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document';
    const fallback = el.getAttribute('data-fallback-title') || el.textContent?.trim() || 'Subpágina';
    const liveTitle = resolveLiveTitle(targetId, targetType, fallback, ctx);
    const p = parsed.createElement('p');
    p.setAttribute('style', 'padding:8px 12px;border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb;');
    p.textContent = `📄 ${liveTitle}`;
    el.replaceWith(p);
  });

  const safeDocTitle = (doc.title || 'Sem título')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  return `<article style="font-family:Inter,Arial,sans-serif;color:#141619;line-height:1.6;"><h1>${safeDocTitle}</h1>${root.innerHTML}</article>`;
}
