export interface GeminiChatMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface WorkspaceSpaceLike {
  id: string;
  name?: string;
  icon?: string;
  deletedAt?: string | null;
  isLocked?: boolean;
  isPrivateVault?: boolean;
  vaultProtected?: boolean;
  aiDisabled?: boolean;
  aiBlocked?: boolean;
  excludeFromAi?: boolean;
}

export interface WorkspaceDocLike {
  id: string;
  title?: string;
  icon?: string;
  content?: string;
  spaceId?: string | null;
  parentId?: string | null;
  tags?: string[];
  deletedAt?: string | null;
  isTutorial?: boolean;
  isLocked?: boolean;
  isVault?: boolean;
  vaultSealed?: boolean;
  vaultProtected?: boolean;
  encryptedContent?: unknown;
  aiDisabled?: boolean;
  aiBlocked?: boolean;
  excludeFromAi?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkspaceFieldOptionLike {
  id: string;
  label: string;
  color?: string;
}

export interface WorkspaceFieldDefLike {
  id: string;
  name: string;
  type: string;
  options?: WorkspaceFieldOptionLike[];
}

export interface WorkspaceDatabaseLike {
  id: string;
  spaceId?: string;
  name: string;
  icon?: string;
  color?: string;
  fields?: WorkspaceFieldDefLike[];
  deletedAt?: string | null;
  createdAt?: string;
}

export interface WorkspaceEntityLike {
  id: string;
  databaseId: string;
  name: string;
  icon?: string;
  aiDisabled?: boolean;
  values?: Record<string, unknown>;
  content?: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  // Inline code first
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Markdown links [text](https://...)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  // Bold + italic
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  // Strikethrough
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  return out;
}

const CALLOUT_MAP: Record<string, { variant: string; icon: string; defaultTitle: string }> = {
  NOTE: { variant: 'info', icon: 'info', defaultTitle: 'Nota' },
  INFO: { variant: 'info', icon: 'info', defaultTitle: 'Informação' },
  TIP: { variant: 'tip', icon: 'tip', defaultTitle: 'Dica' },
  WARNING: { variant: 'warning', icon: 'warning', defaultTitle: 'Atenção' },
  IMPORTANT: { variant: 'important', icon: 'important', defaultTitle: 'Importante' },
  CAUTION: { variant: 'danger', icon: 'danger', defaultTitle: 'Crítico' },
  DANGER: { variant: 'danger', icon: 'danger', defaultTitle: 'Crítico' },
};

function parseTableRowCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = parseTableRowCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

/**
 * Converts Markdown (including Gemini responses with tables, callouts, toggles, checklists,
 * and Mermaid code blocks) into clean TipTap-native Zurea HTML.
 * Strictly escapes all raw HTML to prevent Stored XSS.
 */
export function markdownToZureaHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];

  let inCodeBlock = false;
  let codeLang = '';
  let codeLines: string[] = [];

  let listType: 'ul' | 'ol' | 'task' | null = null;
  let listItems: string[] = [];

  const flushList = () => {
    if (!listType || listItems.length === 0) {
      listType = null;
      listItems = [];
      return;
    }
    if (listType === 'task') {
      html.push(`<ul data-type="taskList">${listItems.join('')}</ul>`);
    } else if (listType === 'ol') {
      html.push(`<ol>${listItems.join('')}</ol>`);
    } else {
      html.push(`<ul>${listItems.join('')}</ul>`);
    }
    listType = null;
    listItems = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block (including ```mermaid)
    if (trimmed.startsWith('```')) {
      flushList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLang = trimmed.slice(3).trim().replace(/[^a-zA-Z0-9_-]/g, '');
        codeLines = [];
      } else {
        const cls = codeLang ? ` class="language-${codeLang}"` : '';
        html.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCodeBlock = false;
        codeLang = '';
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // Toggle block syntax: :::toggle Title ... :::
    const toggleStart = trimmed.match(/^:::toggle(?:\s+(.+))?$/i);
    if (toggleStart) {
      flushList();
      const summary = (toggleStart[1] || 'Seção recolhível').trim();
      const bodyLines: string[] = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== ':::') {
        bodyLines.push(lines[j]);
        j++;
      }
      const innerHtml = bodyLines.length > 0 ? markdownToZureaHtml(bodyLines.join('\n')) : '<p></p>';
      html.push(
        `<div data-type="toggleBlock" data-open="true"><div data-type="toggleSummary">${formatInlineMarkdown(summary)}</div><div data-type="toggleContent">${innerHtml}</div></div>`
      );
      i = j;
      continue;
    }

    // Markdown Table: header row + separator row (| --- | --- |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      flushList();
      const headers = parseTableRowCells(trimmed);
      const bodyRows: string[][] = [];
      let j = i + 2;
      while (j < lines.length) {
        const rowTrim = lines[j].trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        bodyRows.push(parseTableRowCells(rowTrim));
        j++;
      }
      const thHtml = headers
        .map((cell) => `<th><p>${formatInlineMarkdown(cell)}</p></th>`)
        .join('');
      const trHtml = bodyRows
        .map((row) => {
          const padded = headers.map((_, idx) => row[idx] ?? '');
          return `<tr>${padded.map((cell) => `<td><p>${formatInlineMarkdown(cell)}</p></td>`).join('')}</tr>`;
        })
        .join('');
      html.push(`<table><tbody><tr>${thHtml}</tr>${trHtml}</tbody></table>`);
      i = j - 1;
      continue;
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    if (/^([-*_]){3,}$/.test(trimmed)) {
      flushList();
      html.push('<hr />');
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      html.push(`<h${level}>${formatInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    // Typed Callouts: > [!TIP] Optional Title
    const calloutStart = trimmed.match(/^>\s*\[!(NOTE|INFO|TIP|WARNING|IMPORTANT|CAUTION|DANGER)\](?:\s+(.*))?$/i);
    if (calloutStart) {
      flushList();
      const kind = calloutStart[1].toUpperCase();
      const meta = CALLOUT_MAP[kind] || CALLOUT_MAP.INFO;
      const customTitle = (calloutStart[2] || '').trim() || meta.defaultTitle;
      const bodyLines: string[] = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextTrim = lines[j].trim();
        if (!nextTrim.startsWith('>')) break;
        bodyLines.push(nextTrim.replace(/^>\s?/, ''));
        j++;
      }
      const innerHtml = bodyLines.length > 0 ? markdownToZureaHtml(bodyLines.join('\n')) : '<p></p>';
      html.push(
        `<div data-type="callout" data-variant="${meta.variant}" data-icon="${meta.icon}" data-title="${escapeHtml(customTitle)}">${innerHtml}</div>`
      );
      i = j - 1;
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushList();
      html.push(`<blockquote><p>${formatInlineMarkdown(quoteMatch[1])}</p></blockquote>`);
      continue;
    }

    const taskMatch = trimmed.match(/^[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (taskMatch) {
      if (listType !== 'task') {
        flushList();
        listType = 'task';
      }
      const checked = taskMatch[1].toLowerCase() === 'x';
      listItems.push(
        `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div><p>${formatInlineMarkdown(taskMatch[2])}</p></div></li>`
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(`<li><p>${formatInlineMarkdown(ulMatch[1])}</p></li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(`<li><p>${formatInlineMarkdown(olMatch[1])}</p></li>`);
      continue;
    }

    flushList();
    html.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  if (inCodeBlock && codeLines.length > 0) {
    const cls = codeLang ? ` class="language-${codeLang}"` : '';
    html.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushList();

  return html.length > 0 ? html.join('') : '<p></p>';
}

/**
 * Formats an entire Gemini chat (or markdown content) into Zurea's native rich HTML format.
 */
export function buildGeminiChatDocumentHtml(opts: {
  messages?: GeminiChatMessage[];
  markdown?: string;
  sourceLabel?: string;
}): string {
  const dateStr = new Date().toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const source = escapeHtml(opts.sourceLabel || 'Gemini');
  const introCallout = `<div data-type="callout" data-variant="info" data-icon="✨" data-title="Conversa salva do ${source}"><p>Salvo automaticamente via Conector Gemini em <strong>${escapeHtml(dateStr)}</strong>.</p></div>`;

  if (Array.isArray(opts.messages) && opts.messages.length > 0) {
    const blocks: string[] = [introCallout];
    opts.messages.forEach((msg, idx) => {
      const isUser = msg.role === 'user';
      const content = String(msg.content || '').trim();
      if (!content) return;
      if (isUser) {
        blocks.push(`<h3>💬 Pergunta ${Math.floor(idx / 2) + 1}</h3>`);
        blocks.push(`<blockquote>${markdownToZureaHtml(content)}</blockquote>`);
      } else {
        blocks.push(`<h3>✨ Resposta do Gemini</h3>`);
        blocks.push(markdownToZureaHtml(content));
      }
    });
    return blocks.join('');
  }

  if (opts.markdown && opts.markdown.trim()) {
    return `${introCallout}${markdownToZureaHtml(opts.markdown)}`;
  }

  return `${introCallout}<p></p>`;
}

/**
 * Strips Zurea TipTap HTML to readable plain text for Gemini consumption.
 */
export function stripHtmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, '\n')
    .replace(/<li[^>]*data-checked="true"[^>]*>/gi, '- [x] ')
    .replace(/<li[^>]*data-checked="false"[^>]*>/gi, '- [ ] ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Strict server-side privacy filter: ensures restricted, locked, vault-sealed,
 * encrypted, deleted, or AI-blocked spaces/documents/entities are NEVER exposed to Gemini.
 */
export function isSpaceRestrictedForAi(space: WorkspaceSpaceLike | undefined): boolean {
  if (!space) return false;
  return Boolean(
    space.deletedAt ||
      space.isLocked ||
      space.isPrivateVault ||
      space.vaultProtected ||
      space.aiDisabled ||
      space.aiBlocked ||
      space.excludeFromAi
  );
}

export function isDocumentRestrictedForAi(
  doc: WorkspaceDocLike,
  spaceMap: Map<string, WorkspaceSpaceLike>
): boolean {
  if (!doc || doc.deletedAt) return true;
  if (
    doc.isLocked ||
    doc.isVault ||
    doc.vaultSealed ||
    doc.vaultProtected ||
    doc.encryptedContent ||
    doc.aiDisabled ||
    doc.aiBlocked ||
    doc.excludeFromAi
  ) {
    return true;
  }
  if (doc.spaceId) {
    const sp = spaceMap.get(doc.spaceId);
    if (isSpaceRestrictedForAi(sp)) return true;
  }
  const raw = String(doc.content || '');
  if (
    raw.startsWith('ZUREA_ENC:') ||
    raw.includes('"alg":"AES-GCM"') ||
    raw.includes('"cipher":"AES-GCM"')
  ) {
    return true;
  }
  return false;
}

export function isDatabaseRestrictedForAi(
  database: WorkspaceDatabaseLike | undefined,
  spaceMap: Map<string, WorkspaceSpaceLike>
): boolean {
  if (!database || database.deletedAt) return true;
  if (database.spaceId) {
    const sp = spaceMap.get(database.spaceId);
    if (isSpaceRestrictedForAi(sp)) return true;
  }
  return false;
}

export function isEntityRestrictedForAi(
  entity: WorkspaceEntityLike | undefined,
  dbMap: Map<string, WorkspaceDatabaseLike>,
  spaceMap: Map<string, WorkspaceSpaceLike>
): boolean {
  if (!entity || entity.deletedAt || entity.aiDisabled) return true;
  const parentDb = dbMap.get(entity.databaseId);
  if (isDatabaseRestrictedForAi(parentDb, spaceMap)) return true;
  const raw = String(entity.content || '');
  if (
    raw.startsWith('ZUREA_ENC:') ||
    raw.includes('"alg":"AES-GCM"') ||
    raw.includes('"cipher":"AES-GCM"')
  ) {
    return true;
  }
  return false;
}
