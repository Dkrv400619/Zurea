import { AppRoute, DocumentItem, Entity, WorkspaceState } from '../types/workspace';

export interface BacklinkRef {
  sourceKind: 'document' | 'entity';
  sourceId: string;
  sourceTitle: string;
  sourceIcon: string;
  snippet: string;
  route: AppRoute;
}

/**
 * Extracts all [[Title]] wiki-links from HTML or plain text.
 */
export function extractWikiLinks(html: string): string[] {
  if (!html) return [];
  const text = stripHtml(html);
  const matches = new Set<string>();
  const regex = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    // Support Obsidian [[Target|Alias]] and [[Target#Heading]]
    const raw = m[1].split('|')[0].split('#')[0].trim();
    if (raw) matches.add(raw.toLowerCase());
  }
  return Array.from(matches);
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

// Memoized inverted index: documentsRef -> entitiesRef -> Map<normalizedTargetTitle, BacklinkRef[]>
const backlinksCache = new WeakMap<
  DocumentItem[],
  WeakMap<Entity[], Map<string, BacklinkRef[]>>
>();

function getInvertedBacklinksMap(
  documents: DocumentItem[],
  entities: Entity[]
): Map<string, BacklinkRef[]> {
  let entityLevel = backlinksCache.get(documents);
  if (entityLevel) {
    const cached = entityLevel.get(entities);
    if (cached) return cached;
  } else {
    entityLevel = new WeakMap();
    backlinksCache.set(documents, entityLevel);
  }

  const inverted = new Map<string, BacklinkRef[]>();
  const addRef = (targetNorm: string, ref: BacklinkRef) => {
    const list = inverted.get(targetNorm);
    if (list) {
      list.push(ref);
    } else {
      inverted.set(targetNorm, [ref]);
    }
  };

  for (const doc of documents) {
    if (doc.deletedAt || !doc.content) continue;
    const links = extractWikiLinks(doc.content);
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
    for (const targetNorm of links) {
      addRef(targetNorm, ref);
    }
  }

  for (const ent of entities) {
    if (ent.deletedAt || !ent.content) continue;
    const links = extractWikiLinks(ent.content);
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
    for (const targetNorm of links) {
      addRef(targetNorm, ref);
    }
  }

  entityLevel.set(entities, inverted);
  return inverted;
}

/**
 * Computes all bi-directional backlinks pointing to a given title (Document or Entity),
 * combining Obsidian [[wiki-links]] and Fibery's "Referenced X times".
 * Uses a WeakMap-memoized inverted index keyed by (state.documents, state.entities) references.
 */
export function getBacklinksForTitle(
  targetTitle: string,
  excludeId: string,
  state: WorkspaceState
): BacklinkRef[] {
  const normalized = targetTitle.trim().toLowerCase();
  if (!normalized) return [];

  const inverted = getInvertedBacklinksMap(state.documents, state.entities);
  const matches = inverted.get(normalized);
  if (!matches || matches.length === 0) return [];
  return matches.filter((ref) => ref.sourceId !== excludeId);
}

/**
 * Simple HTML -> Markdown converter for Obsidian/Notion interoperability.
 */
export function htmlToMarkdown(title: string, html: string): string {
  let md = html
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
export function markdownToHtml(md: string): string {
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
      out.push(`<h${level}>${inlineMd(headingMatch[2].trim())}</h${level}>`);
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
          .map((l) => `<p>${inlineMd(l)}</p>`)
          .join('');
        out.push(`<blockquote><p><strong>${icon} ${escapeHtml(title)}</strong></p>${rest}</blockquote>`);
      } else {
        const inner = quoteLines
          .filter((l) => l.trim() !== '')
          .map((l) => `<p>${inlineMd(l)}</p>`)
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
          }><span></span></label><div><p>${inlineMd(m[2])}</p></div></li>`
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
        items.push(`<li><p>${inlineMd(text)}</p></li>`);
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
        items.push(`<li><p>${inlineMd(text)}</p></li>`);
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
          .map((val, idx) => (headers[idx] ? `<strong>${escapeHtml(headers[idx])}:</strong> ${inlineMd(val)}` : inlineMd(val)))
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
    out.push(`<p>${inlineMd(paraLines.join(' '))}</p>`);
  }

  return out.join('\n') || '<p></p>';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inlineMd(raw: string): string {
  // Protect inline code spans first
  const codePlaceholders: string[] = [];
  let text = escapeHtml(raw).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Obsidian embeds ![[file]] -> clean badge
  text = text.replace(/!\[\[([^\]]+)\]\]/g, (_, target) => `<code>📎 ${target}</code>`);

  // Obsidian [[Wiki-links]] -> preserve cleanly as code pill so backlinks & graph connect
  text = text.replace(/\[\[([^\]]+)\]\]/g, (_, target) => `<code>[[${target}]]</code>`);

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
