export type DiffSegmentType = 'equal' | 'added' | 'removed';

export interface DiffSegment {
  type: DiffSegmentType;
  value: string;
}

export type EditLogChangeType =
  | 'added'
  | 'removed'
  | 'modified'
  | 'title_changed'
  | 'restored';

export interface TextDiffResult {
  segments: DiffSegment[];
  changeType: EditLogChangeType;
  removedExcerpt: string;
  addedExcerpt: string;
  charsAdded: number;
  charsRemoved: number;
}

const MAX_EXCERPT_LEN = 180;
const CONTEXT_CHARS = 28;
const MAX_LCS_BLOCKS = 240;
const MAX_LCS_WORDS = 320;

/**
 * Fast deterministic 64-bit hex hash (dual FNV-1a) for title + content.
 * Used to skip redundant snapshots/logs when nothing actually changed.
 */
export function computeContentHash(title: string, content: string): string {
  const input = `${title}\u0000${content}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function extractFromProseMirrorNode(node: unknown, out: string[]): void {
  if (!node || typeof node !== 'object') return;
  const n = node as { type?: string; text?: string; content?: unknown[]; attrs?: Record<string, unknown> };
  if (typeof n.text === 'string') {
    out.push(n.text);
    return;
  }
  if (n.type === 'hardBreak') {
    out.push('\n');
    return;
  }
  if (n.type === 'wikiLink') {
    const label = String(n.attrs?.alias || n.attrs?.label || n.attrs?.fallbackLabel || '').trim();
    if (label) out.push(`[[${label}]]`);
    return;
  }
  if (n.type === 'pageCard') {
    const title = String(n.attrs?.fallbackTitle || '').trim();
    if (title) out.push(title);
    return;
  }
  if (Array.isArray(n.content)) {
    const isBlock =
      n.type === 'paragraph' ||
      n.type === 'heading' ||
      n.type === 'listItem' ||
      n.type === 'taskItem' ||
      n.type === 'blockquote' ||
      n.type === 'codeBlock' ||
      n.type === 'toggleSummary' ||
      n.type === 'tableRow';
    for (const child of n.content) {
      extractFromProseMirrorNode(child, out);
    }
    if (isBlock) {
      out.push('\n');
    }
  }
}

/**
 * Extracts clean plain-text blocks/lines from TipTap HTML or ProseMirror JSON,
 * preserving line breaks between paragraphs, list items, headings and callouts.
 */
export function extractPlainBlocks(content: unknown): string {
  if (content === null || content === undefined) return '';

  if (typeof content === 'object') {
    const chunks: string[] = [];
    extractFromProseMirrorNode(content, chunks);
    return chunks
      .join('')
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }

  const raw = String(content);
  if (!raw.trim()) return '';

  // Support serialized ProseMirror JSON strings if ever passed
  if (raw.trim().startsWith('{') && raw.includes('"type"')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.type === 'doc') {
        return extractPlainBlocks(parsed);
      }
    } catch {
      // fall through to HTML extraction
    }
  }

  const withBreaks = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr|summary|section|article)>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withBreaks)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function countPlainWords(plainText: string): number {
  const trimmed = plainText.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function lcsDiffTokens(a: string[], b: string[]): Array<{ type: DiffSegmentType; value: string }> {
  const m = a.length;
  const n = b.length;

  // Fast trim of common prefix & suffix
  let start = 0;
  while (start < m && start < n && a[start] === b[start]) start++;
  let endA = m - 1;
  let endB = n - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const prefix: DiffSegment[] = a.slice(0, start).map((v) => ({ type: 'equal', value: v }));
  const suffix: DiffSegment[] = a.slice(endA + 1).map((v) => ({ type: 'equal', value: v }));

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  if (midA.length === 0 && midB.length === 0) return prefix.concat(suffix);
  if (midA.length === 0) {
    return prefix.concat(midB.map((v) => ({ type: 'added' as const, value: v }))).concat(suffix);
  }
  if (midB.length === 0) {
    return prefix.concat(midA.map((v) => ({ type: 'removed' as const, value: v }))).concat(suffix);
  }

  // Fallback for very large diffs to keep typing/UI completely jank-free
  if (midA.length * midB.length > MAX_LCS_WORDS * MAX_LCS_WORDS) {
    return prefix
      .concat(midA.map((v) => ({ type: 'removed' as const, value: v })))
      .concat(midB.map((v) => ({ type: 'added' as const, value: v })))
      .concat(suffix);
  }

  const ma = midA.length;
  const mb = midB.length;
  const dp: Uint16Array[] = Array.from({ length: ma + 1 }, () => new Uint16Array(mb + 1));

  for (let i = ma - 1; i >= 0; i--) {
    for (let j = mb - 1; j >= 0; j--) {
      dp[i][j] =
        midA[i] === midB[j]
          ? dp[i + 1][j + 1] + 1
          : dp[i + 1][j] >= dp[i][j + 1]
            ? dp[i + 1][j]
            : dp[i][j + 1];
    }
  }

  const middle: Array<{ type: DiffSegmentType; value: string }> = [];
  let i = 0;
  let j = 0;
  while (i < ma && j < mb) {
    if (midA[i] === midB[j]) {
      middle.push({ type: 'equal', value: midA[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      middle.push({ type: 'removed', value: midA[i] });
      i++;
    } else {
      middle.push({ type: 'added', value: midB[j] });
      j++;
    }
  }
  while (i < ma) middle.push({ type: 'removed', value: midA[i++] });
  while (j < mb) middle.push({ type: 'added', value: midB[j++] });

  return prefix.concat(middle).concat(suffix);
}

function mergeAdjacentSegments(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.value) continue;
    const last = merged[merged.length - 1];
    if (last && last.type === seg.type) {
      last.value += seg.value;
    } else {
      merged.push({ type: seg.type, value: seg.value });
    }
  }
  return merged;
}

function truncateExcerpt(text: string, maxLen = MAX_EXCERPT_LEN): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function buildExcerptWithContext(
  segments: DiffSegment[],
  targetType: 'added' | 'removed'
): string {
  const firstIdx = segments.findIndex((s) => s.type === targetType && s.value.trim().length > 0);
  if (firstIdx === -1) return '';

  const beforeSeg = segments
    .slice(0, firstIdx)
    .reverse()
    .find((s) => s.type === 'equal' && s.value.trim().length > 0);
  const afterSeg = segments
    .slice(firstIdx + 1)
    .find((s) => s.type === 'equal' && s.value.trim().length > 0);

  const changedParts = segments
    .filter((s) => s.type === targetType)
    .map((s) => s.value.replace(/\n+/g, ' ').trim())
    .filter(Boolean);

  const core = changedParts.join(' · ');
  if (!core) return '';

  const beforeClean = beforeSeg ? beforeSeg.value.replace(/\n+/g, ' ').trim() : '';
  const afterClean = afterSeg ? afterSeg.value.replace(/\n+/g, ' ').trim() : '';

  const prefix =
    beforeClean.length > 0
      ? `${beforeClean.length > CONTEXT_CHARS ? '…' : ''}${beforeClean.slice(-CONTEXT_CHARS)} `
      : '';
  const suffix =
    afterClean.length > 0
      ? ` ${afterClean.slice(0, CONTEXT_CHARS)}${afterClean.length > CONTEXT_CHARS ? '…' : ''}`
      : '';

  return truncateExcerpt(`${prefix}${core}${suffix}`, MAX_EXCERPT_LEN);
}

/**
 * Paragraph-level LCS diff with word-level refinement for modified paragraphs.
 * Returns visual diff segments plus compact excerpts & character counters for the edit log.
 */
export function computeTextDiff(
  oldText: string,
  newText: string,
  options?: { titleChanged?: boolean }
): TextDiffResult {
  const oldLines = oldText ? oldText.split('\n') : [];
  const newLines = newText ? newText.split('\n') : [];

  const blockDiff = lcsDiffTokens(
    oldLines.slice(0, MAX_LCS_BLOCKS),
    newLines.slice(0, MAX_LCS_BLOCKS)
  );

  const rawSegments: DiffSegment[] = [];
  let idx = 0;
  while (idx < blockDiff.length) {
    const cur = blockDiff[idx];
    if (cur.type === 'equal') {
      rawSegments.push({ type: 'equal', value: `${cur.value}\n` });
      idx++;
      continue;
    }

    // Collect contiguous removed + added blocks to refine word-by-word when paired
    const removedRun: string[] = [];
    const addedRun: string[] = [];
    while (idx < blockDiff.length && blockDiff[idx].type !== 'equal') {
      if (blockDiff[idx].type === 'removed') removedRun.push(blockDiff[idx].value);
      else addedRun.push(blockDiff[idx].value);
      idx++;
    }

    const pairCount = Math.min(removedRun.length, addedRun.length);
    for (let p = 0; p < pairCount; p++) {
      const oldWords = removedRun[p].split(/(\s+)/).filter(Boolean);
      const newWords = addedRun[p].split(/(\s+)/).filter(Boolean);
      const wordDiff = lcsDiffTokens(oldWords, newWords);
      for (const w of wordDiff) {
        rawSegments.push(w);
      }
      rawSegments.push({ type: 'equal', value: '\n' });
    }
    for (let p = pairCount; p < removedRun.length; p++) {
      rawSegments.push({ type: 'removed', value: `${removedRun[p]}\n` });
    }
    for (let p = pairCount; p < addedRun.length; p++) {
      rawSegments.push({ type: 'added', value: `${addedRun[p]}\n` });
    }
  }

  const segments = mergeAdjacentSegments(rawSegments);

  let charsAdded = 0;
  let charsRemoved = 0;
  for (const seg of segments) {
    const len = seg.value.replace(/\n/g, '').trim().length;
    if (seg.type === 'added') charsAdded += len;
    if (seg.type === 'removed') charsRemoved += len;
  }

  const removedExcerpt = buildExcerptWithContext(segments, 'removed');
  const addedExcerpt = buildExcerptWithContext(segments, 'added');

  let changeType: EditLogChangeType = 'modified';
  if (options?.titleChanged && charsAdded === 0 && charsRemoved === 0) {
    changeType = 'title_changed';
  } else if (charsAdded > 0 && charsRemoved === 0) {
    changeType = 'added';
  } else if (charsRemoved > 0 && charsAdded === 0) {
    changeType = 'removed';
  } else {
    changeType = 'modified';
  }

  return {
    segments,
    changeType,
    removedExcerpt,
    addedExcerpt,
    charsAdded,
    charsRemoved,
  };
}
