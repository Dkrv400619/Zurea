import { AppRoute, DocumentItem, Entity, WorkspaceState } from '../types/workspace';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useVaultStore } from '../store/stores/useVaultStore';

export interface BacklinkRef {
  sourceKind: 'document' | 'entity';
  sourceId: string;
  sourceTitle: string;
  sourceIcon: string;
  snippet: string;
  route: AppRoute;
}

export interface ExtractedWikiLink {
  targetId: string | null;
  targetType: 'document' | 'entity';
  label: string;
  alias?: string | null;
}

export type WikiTargetResolver = (
  rawTarget: string
) => { id: string; type: 'document' | 'entity'; title: string } | null;

function decodeHtmlAttr(val: string): string {
  return val
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getAttrFromTag(tagAttrs: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = tagAttrs.match(re);
  if (!m) return null;
  return decodeHtmlAttr(m[1] ?? m[2] ?? '');
}

/**
 * Extracts structured wiki-links prioritizing `<span data-wiki-link ...>` nodes
 * (preserving targetId, targetType, label, alias) with automatic fallback to legacy `[[...]]` text.
 */
export function extractStructuredWikiLinks(html: string): ExtractedWikiLink[] {
  if (!html) return [];
  const results: ExtractedWikiLink[] = [];
  const seenKeys = new Set<string>();

  // 1. Priority: parse <span ... data-wiki-link ...>...</span> nodes
  const spanRegex = /<span\b([^>]*\bdata-wiki-link\b[^>]*)>([\s\S]*?)<\/span>/gi;
  let remainingHtml = html.replace(spanRegex, (_, rawAttrs: string, innerHtml: string) => {
    const targetId = getAttrFromTag(rawAttrs, 'data-target-id') || null;
    const rawType = getAttrFromTag(rawAttrs, 'data-target-type');
    const targetType: 'document' | 'entity' = rawType === 'entity' ? 'entity' : 'document';
    const alias = getAttrFromTag(rawAttrs, 'data-alias') || null;
    const rawLabel =
      getAttrFromTag(rawAttrs, 'data-fallback-label') ||
      getAttrFromTag(rawAttrs, 'data-label') ||
      stripHtml(innerHtml).replace(/^\[\[|\]\]$/g, '').split('|')[0].split('#')[0].trim();

    if (targetId || rawLabel) {
      const dedupeKey = targetId
        ? `id:${targetType}:${targetId}`
        : `lbl:${rawLabel.toLowerCase()}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        results.push({
          targetId,
          targetType,
          label: rawLabel,
          alias,
        });
      }
    }
    return ' ';
  });

  // 1b. Parse <div ... data-page-card ...>...</div> Craft-style subpage cards
  const pageCardRegex = /<div\b([^>]*\bdata-page-card\b[^>]*)>([\s\S]*?)<\/div>/gi;
  remainingHtml = remainingHtml.replace(pageCardRegex, (_, rawAttrs: string, innerHtml: string) => {
    const targetId = getAttrFromTag(rawAttrs, 'data-target-id') || null;
    const rawType = getAttrFromTag(rawAttrs, 'data-target-type');
    const targetType: 'document' | 'entity' = rawType === 'entity' ? 'entity' : 'document';
    const rawLabel =
      getAttrFromTag(rawAttrs, 'data-fallback-title') || stripHtml(innerHtml).trim();

    if (targetId || rawLabel) {
      const dedupeKey = targetId
        ? `id:${targetType}:${targetId}`
        : `lbl:${rawLabel.toLowerCase()}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        results.push({
          targetId,
          targetType,
          label: rawLabel,
          alias: null,
        });
      }
    }
    return ' ';
  });

  // 2. Fallback: legacy [[Title]] / [[Title|Alias]] / [[Title#Heading]] in remaining text
  const text = stripHtml(remainingHtml);
  const legacyRegex = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = legacyRegex.exec(text)) !== null) {
    const [targetPart, aliasPart] = m[1].split('|');
    const raw = (targetPart || '').split('#')[0].trim();
    if (!raw) continue;
    const dedupeKey = `lbl:${raw.toLowerCase()}`;
    if (!seenKeys.has(dedupeKey)) {
      seenKeys.add(dedupeKey);
      results.push({
        targetId: null,
        targetType: 'document',
        label: raw,
        alias: aliasPart?.trim() || null,
      });
    }
  }

  return results;
}

/**
 * Extracts all [[Title]] wiki-link labels (normalized lowercase) from HTML or plain text.
 */
export function extractWikiLinks(html: string): string[] {
  const structured = extractStructuredWikiLinks(html);
  const set = new Set<string>();
  for (const item of structured) {
    const norm = item.label.trim().toLowerCase();
    if (norm) set.add(norm);
  }
  return Array.from(set);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

interface InvertedBacklinksIndex {
  byId: Map<string, BacklinkRef[]>;
  byTitle: Map<string, BacklinkRef[]>;
}

// Memoized inverted index: documentsRef -> entitiesRef -> { byId, byTitle }
const backlinksCache = new WeakMap<
  DocumentItem[],
  WeakMap<Entity[], InvertedBacklinksIndex>
>();

function getInvertedBacklinksMap(
  documents: DocumentItem[],
  entities: Entity[]
): InvertedBacklinksIndex {
  let entityLevel = backlinksCache.get(documents);
  if (entityLevel) {
    const cached = entityLevel.get(entities);
    if (cached) return cached;
  } else {
    entityLevel = new WeakMap();
    backlinksCache.set(documents, entityLevel);
  }

  const byId = new Map<string, BacklinkRef[]>();
  const byTitle = new Map<string, BacklinkRef[]>();

  const pushTo = (map: Map<string, BacklinkRef[]>, key: string, ref: BacklinkRef) => {
    const list = map.get(key);
    if (list) {
      list.push(ref);
    } else {
      map.set(key, [ref]);
    }
  };

  for (const doc of documents) {
    if (doc.deletedAt || !doc.content) continue;
    const links = extractStructuredWikiLinks(doc.content);
    if (links.length === 0) continue;
    const plain = stripHtml(doc.content);
    const ref: BacklinkRef = {
      sourceKind: 'document',
      sourceId: doc.id,
      sourceTitle: doc.title || 'Untitled',
      sourceIcon: doc.icon || '📄',
      snippet: plain.slice(0, 140),
      route: { page: 'document', id: doc.id },
    };
    for (const link of links) {
      if (link.targetId) {
        pushTo(byId, link.targetId, ref);
      } else {
        const norm = link.label.trim().toLowerCase();
        if (norm) pushTo(byTitle, norm, ref);
      }
    }
  }

  for (const ent of entities) {
    if (ent.deletedAt || !ent.content) continue;
    const links = extractStructuredWikiLinks(ent.content);
    if (links.length === 0) continue;
    const plain = stripHtml(ent.content);
    const ref: BacklinkRef = {
      sourceKind: 'entity',
      sourceId: ent.id,
      sourceTitle: ent.name,
      sourceIcon: '🔷',
      snippet: plain.slice(0, 140),
      route: { page: 'entity', id: ent.id },
    };
    for (const link of links) {
      if (link.targetId) {
        pushTo(byId, link.targetId, ref);
      } else {
        const norm = link.label.trim().toLowerCase();
        if (norm) pushTo(byTitle, norm, ref);
      }
    }
  }

  const index: InvertedBacklinksIndex = { byId, byTitle };
  entityLevel.set(entities, index);
  return index;
}

/**
 * Computes all bi-directional backlinks pointing to a given Document or Entity,
 * resolving ID-bound WikiLinkNodes first (survives renames) with legacy [[title]] fallback.
 */
export function getBacklinksForTitle(
  targetTitle: string,
  excludeId: string,
  state: WorkspaceState
): BacklinkRef[] {
  const normalized = targetTitle.trim().toLowerCase();
  const { byId, byTitle } = getInvertedBacklinksMap(state.documents, state.entities);

  const seenSources = new Set<string>();
  const combined: BacklinkRef[] = [];
  const isVaultUnlocked = useVaultStore.getState().isUnlocked;
  const docById = new Map((state.documents ?? []).map((d) => [d.id, d]));

  const collect = (list: BacklinkRef[] | undefined) => {
    if (!list) return;
    for (const ref of list) {
      if (ref.sourceId === excludeId || seenSources.has(ref.sourceId)) continue;
      if (ref.sourceKind === 'document') {
        const srcDoc = docById.get(ref.sourceId);
        if (srcDoc && isItemLockedAndSealed(srcDoc, state.spaces ?? [], isVaultUnlocked)) {
          continue;
        }
      }
      seenSources.add(ref.sourceId);
      combined.push(ref);
    }
  };

  if (excludeId) collect(byId.get(excludeId));
  if (normalized) collect(byTitle.get(normalized));
  return combined;
}

/**
 * Simple HTML -> Markdown converter for Obsidian/Notion interoperability.
 * Converts `<span data-wiki-link ...>` back to standard Obsidian `[[Title]]` / `[[Title|Alias]]`.
 */
export function htmlToMarkdown(
  title: string,
  html: string,
  resolveTitle?: (targetId: string, targetType: 'document' | 'entity', fallbackLabel: string) => string
): string {
  const withWikiMd = html.replace(
    /<span\b([^>]*\bdata-wiki-link\b[^>]*)>([\s\S]*?)<\/span>/gi,
    (_, rawAttrs: string, innerHtml: string) => {
      const targetId = getAttrFromTag(rawAttrs, 'data-target-id') || null;
      const targetType: 'document' | 'entity' =
        getAttrFromTag(rawAttrs, 'data-target-type') === 'entity' ? 'entity' : 'document';
      const alias = getAttrFromTag(rawAttrs, 'data-alias') || null;
      const fallbackLabel =
        getAttrFromTag(rawAttrs, 'data-label') ||
        stripHtml(innerHtml).replace(/^\[\[|\]\]$/g, '').split('|')[0].trim() ||
        'Untitled';
      const finalTitle =
        targetId && resolveTitle
          ? resolveTitle(targetId, targetType, fallbackLabel)
          : fallbackLabel;
      return alias ? `[[${finalTitle}|${alias}]]` : `[[${finalTitle}]]`;
    }
  );

  let md = withWikiMd
    .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>(.*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>(.*?)<\/i>/gi, '*$1*')
    .replace(/<code[^>]*>(.*?)<\/code>/gi, '`$1`')
    .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gis, (_, inner) => `> ${stripHtml(inner)}\n\n`)
    .replace(/<li[^>]*data-checked="true"[^>]*>(.*?)<\/li>/gis, (_, inner) => `- [x] ${stripHtml(inner)}\n`)
    .replace(/<li[^>]*data-checked="false"[^>]*>(.*?)<\/li>/gis, (_, inner) => `- [ ] ${stripHtml(inner)}\n`)
    .replace(/<li[^>]*>(.*?)<\/li>/gis, (_, inner) => `- ${stripHtml(inner)}\n`)
    .replace(/<hr\s*\/?>/gi, '\n---\n\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gis, '$1\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return `# ${title}\n\n${md}\n`;
}

/**
 * Rich Obsidian/Notion Markdown -> TipTap-compatible HTML converter.
 * Handles fenced code blocks, Obsidian callouts (> [!note]), grouped bullet/ordered/task lists,
 * headings (H1-H6), blockquotes, tables, horizontal rules, ==highlights==, ~~strikethrough~~,
 * **bold**, *italic*, `code`, [links](url), and [[Wiki-links]].
 */
export function markdownToHtml(md: string, resolveWikiTarget?: WikiTargetResolver): string {
  const renderInline = (raw: string) => inlineMd(raw, resolveWikiTarget);
  const lines = md.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Skip blank lines
    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block ```
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(escapeHtml(lines[i]));
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      out.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
      continue;
    }

    // 2. Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />');
      i++;
      continue;
    }

    // 3. Headings (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length);
      out.push(`<h${level}>${renderInline(headingMatch[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // 4. Blockquotes & Obsidian Callouts (> [!type] Title)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const first = quoteLines[0] ?? '';
      const calloutMatch = first.match(/^\[!([a-zA-Z0-9_-]+)\][+-]?\s*(.*)$/);
      if (calloutMatch) {
        const type = calloutMatch[1].toUpperCase();
        const title = calloutMatch[2]?.trim() || type;
        const icon =
          type === 'TIP'
            ? '💡'
            : type === 'WARNING' || type === 'CAUTION' || type === 'DANGER'
              ? '⚠️'
              : type === 'IMPORTANT'
                ? '❗'
                : type === 'SUCCESS' || type === 'CHECK'
                  ? '✅'
                  : '📌';
        const rest = quoteLines
          .slice(1)
          .filter((l) => l.trim() !== '')
          .map((l) => `<p>${renderInline(l)}</p>`)
          .join('');
        out.push(`<blockquote><p><strong>${icon} ${escapeHtml(title)}</strong></p>${rest}</blockquote>`);
      } else {
        const inner = quoteLines
          .filter((l) => l.trim() !== '')
          .map((l) => `<p>${renderInline(l)}</p>`)
          .join('');
        out.push(`<blockquote>${inner || '<p></p>'}</blockquote>`);
      }
      continue;
    }

    // 5. Task List (- [ ] or - [x] or * [ ])
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+\[([ xX])\]\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/)!;
        const checked = m[1].toLowerCase() === 'x';
        items.push(
          `<li data-type="taskItem" data-checked="${checked}"><label><input type="checkbox"${
            checked ? ' checked' : ''
          }><span></span></label><div><p>${renderInline(m[2])}</p></div></li>`
        );
        i++;
      }
      out.push(`<ul data-type="taskList">${items.join('')}</ul>`);
      continue;
    }

    // 6. Unordered Bullet List (- / * / +)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (
        i < lines.length &&
        /^[-*+]\s+/.test(lines[i].trim()) &&
        !/^[-*+]\s+\[([ xX])\]\s+/.test(lines[i].trim())
      ) {
        const text = lines[i].trim().replace(/^[-*+]\s+/, '');
        items.push(`<li><p>${renderInline(text)}</p></li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // 7. Ordered List (1. / 2.)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const text = lines[i].trim().replace(/^\d+[.)]\s+/, '');
        items.push(`<li><p>${renderInline(text)}</p></li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // 8. Markdown Table (| col | col |) -> clean formatted bullet summary for TipTap
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
      const headers = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      i += 2; // skip header + separator
      const tableItems: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        const cols = lines[i]
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        const pairs = cols
          .map((val, idx) => (headers[idx] ? `<strong>${escapeHtml(headers[idx])}:</strong> ${renderInline(val)}` : renderInline(val)))
          .join(' · ');
        tableItems.push(`<li><p>${pairs}</p></li>`);
        i++;
      }
      if (tableItems.length > 0) {
        out.push(`<ul>${tableItems.join('')}</ul>`);
      }
      continue;
    }

    // 9. Standard paragraph (join consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('```') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
  }

  return out.join('\n') || '<p></p>';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inlineMd(raw: string, resolveWikiTarget?: WikiTargetResolver): string {
  // Protect inline code spans first
  const codePlaceholders: string[] = [];
  let text = escapeHtml(raw).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Obsidian embeds ![[file]] -> clean badge
  text = text.replace(/!\[\[([^\]]+)\]\]/g, (_, target) => `<code>📎 ${target}</code>`);

  // Obsidian [[Wiki-links]] -> convert directly to WikiLinkNode HTML span (with targetId when resolved)
  text = text.replace(/\[\[([^\]]+)\]\]/g, (_, rawInner: string) => {
    const [targetPart, aliasPart] = rawInner.split('|');
    const cleanTarget = (targetPart || '').split('#')[0].trim();
    const alias = aliasPart?.trim() || null;
    if (!cleanTarget) return '';
    const resolved = resolveWikiTarget ? resolveWikiTarget(cleanTarget) : null;
    const label = resolved?.title || cleanTarget;
    const targetType = resolved?.type || 'document';
    const idAttr = resolved?.id ? ` data-target-id="${escapeAttr(resolved.id)}"` : '';
    const aliasAttr = alias ? ` data-alias="${escapeAttr(alias)}"` : '';
    const visible = alias ? `[[${escapeHtml(label)}|${escapeHtml(alias)}]]` : `[[${escapeHtml(label)}]]`;
    return `<span data-wiki-link=""${idAttr} data-target-type="${targetType}" data-label="${escapeAttr(label)}"${aliasAttr} class="zurea-wiki-link">${visible}</span>`;
  });

  // Markdown links [label](url)
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>'
  );

  // Highlight ==text== (Obsidian)
  text = text.replace(/==(.+?)==/g, '<mark>$1</mark>');

  // Strikethrough ~~text~~
  text = text.replace(/~~(.+?)~~/g, '<s>$1</s>');

  // Bold + Italic ***text***
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');

  // Bold **text** or __text__
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__(.+?)__/g, '<strong>$1</strong>');

  // Italic *text*
  text = text.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');

  // Restore protected code spans
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codePlaceholders[Number(idx)] ?? '');

  return text;
}
