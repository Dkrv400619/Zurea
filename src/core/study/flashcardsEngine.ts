import { DocumentItem, Space } from '../../types/workspace';
import { isItemLockedAndSealed } from '../security/vaultCrypto';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export interface FlashcardSchedule {
  cardId: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string; // YYYY-MM-DD (local date) or ISO string
  lastReviewedAt: string; // ISO string
  lapses: number;
  updatedAt: number; // epoch ms for LWW sync
  /** Anki-style: suspended cards are excluded from daily review until unsuspended */
  suspended?: boolean;
  /** Anki-style: buried until YYYY-MM-DD (skipped for the rest of that day) */
  buriedUntil?: string;
}

export interface FlashcardStudyStats {
  dailyReviewed: Record<string, number>; // YYYY-MM-DD -> count
  dailyGoal?: number;
  updatedAt?: number;
}

export type FlashcardMaturity = 'new' | 'learning' | 'mature' | 'suspended';

export interface ExtractedFlashcard {
  id: string;
  documentId: string;
  documentTitle: string;
  spaceId: string | null;
  spaceName: string;
  front: string;
  back: string;
  sourceKind: 'inline' | 'cloze' | 'toggle';
  schedule: FlashcardSchedule | null;
  status: 'new' | 'due' | 'learned';
  maturity?: FlashcardMaturity;
  isLeech?: boolean;
  isSuspended?: boolean;
  isBuriedToday?: boolean;
}

export interface ExtractFlashcardsOptions {
  includeAllToggles?: boolean;
  includeTutorials?: boolean;
  isVaultUnlocked?: boolean;
  schedules?: Record<string, FlashcardSchedule>;
  todayKey?: string;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return getLocalDateKey(dt);
}

function fnv1aHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildCardId(documentId: string, sourceKind: string, frontNormalized: string): string {
  const norm = frontNormalized
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `fc:${documentId}:${sourceKind}:${fnv1aHash(norm)}`;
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

function stripTagsToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitHtmlBlocks(html: string): string[] {
  const text = decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  );
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function extractTogglePairsFromHtml(html: string): Array<{ front: string; back: string }> {
  const results: Array<{ front: string; back: string }> = [];
  if (!html || (!html.includes('data-toggle-block') && !html.includes('<details'))) {
    return results;
  }

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
      const blocks = doc.querySelectorAll('[data-toggle-block], details');
      blocks.forEach((el) => {
        const summaryEl = el.querySelector('[data-toggle-summary], summary');
        const contentEl = el.querySelector('[data-toggle-content]');
        const front = (summaryEl?.textContent || '').replace(/\s+/g, ' ').trim();
        let back = '';
        if (contentEl) {
          back = stripTagsToText(contentEl.innerHTML);
        } else if (el.tagName.toLowerCase() === 'details') {
          const clone = el.cloneNode(true) as HTMLElement;
          clone.querySelector('summary')?.remove();
          back = stripTagsToText(clone.innerHTML);
        }
        if (front.length >= 2 && back.length >= 1) {
          results.push({ front, back });
        }
      });
      return results;
    } catch {
      // Fallback to regex below
    }
  }

  // Regex fallback for non-DOM environments (Node / Vitest)
  const toggleRe =
    /<div[^>]*data-toggle-block[^>]*>[\s\S]*?<div[^>]*data-toggle-summary[^>]*>([\s\S]*?)<\/div>[\s\S]*?<div[^>]*data-toggle-content[^>]*>([\s\S]*?)<\/div>[\s\S]*?<\/div>/gi;
  let m: RegExpExecArray | null;
  while ((m = toggleRe.exec(html)) !== null) {
    const front = stripTagsToText(m[1]).replace(/\s+/g, ' ').trim();
    const back = stripTagsToText(m[2]);
    if (front.length >= 2 && back.length >= 1) {
      results.push({ front, back });
    }
  }

  return results;
}

function hasFlashcardMarker(doc: DocumentItem): boolean {
  const hay = `${doc.title || ''} ${doc.content || ''}`.toLowerCase();
  return (
    hay.includes('#flashcard') ||
    hay.includes('#flashcards') ||
    hay.includes('#revisao') ||
    hay.includes('#revisão') ||
    hay.includes('#estudo') ||
    hay.includes('#anki')
  );
}

/**
 * Extracts flashcards from all unlocked, non-deleted documents using 3 natural syntaxes:
 * 1. Inline Q&A: `Pergunta :: Resposta`
 * 2. Cloze deletions: `Texto com {{lacuna}} oculta`
 * 3. Toggle blocks (always if note has #flashcard/#revisao/#estudo, or when includeAllToggles=true)
 */
export function extractFlashcardsFromWorkspace(
  documents: DocumentItem[],
  spaces: Space[],
  options: ExtractFlashcardsOptions = {}
): ExtractedFlashcard[] {
  const {
    includeAllToggles = false,
    includeTutorials = false,
    isVaultUnlocked = false,
    schedules = {},
    todayKey = getLocalDateKey(),
  } = options;

  const spaceMap = new Map<string, Space>();
  for (const sp of spaces) spaceMap.set(sp.id, sp);

  const cards: ExtractedFlashcard[] = [];
  const seenIds = new Set<string>();

  for (const doc of documents) {
    if (!doc || doc.deletedAt) continue;
    if (!includeTutorials && doc.isTutorial) continue;
    if (isItemLockedAndSealed(doc, spaces, isVaultUnlocked)) continue;

    const spaceName = doc.spaceId ? spaceMap.get(doc.spaceId)?.name || 'Espaço' : 'Sem espaço';
    const docTitle = doc.title || 'Sem título';
    const content = doc.content || '';
    if (!content.trim()) continue;

    const pushCard = (front: string, back: string, sourceKind: ExtractedFlashcard['sourceKind']) => {
      const cleanFront = front.trim();
      const cleanBack = back.trim();
      if (cleanFront.length < 2 || cleanBack.length < 1) return;
      const id = buildCardId(doc.id, sourceKind, cleanFront);
      if (seenIds.has(id)) return;
      seenIds.add(id);

      const schedule = schedules[id] ?? null;
      const isSuspended = Boolean(schedule?.suspended);
      const isBuriedToday = Boolean(schedule?.buriedUntil && schedule.buriedUntil >= todayKey);
      const isLeech = (schedule?.lapses ?? 0) >= 4;

      let status: ExtractedFlashcard['status'] = 'new';
      let maturity: FlashcardMaturity = 'new';
      if (isSuspended) {
        status = 'learned';
        maturity = 'suspended';
      } else if (schedule) {
        const dueKey = schedule.nextReviewAt.slice(0, 10);
        status = isBuriedToday ? 'learned' : dueKey <= todayKey ? 'due' : 'learned';
        maturity = schedule.intervalDays >= 21 ? 'mature' : 'learning';
      }

      cards.push({
        id,
        documentId: doc.id,
        documentTitle: docTitle,
        spaceId: doc.spaceId,
        spaceName,
        front: cleanFront,
        back: cleanBack,
        sourceKind,
        schedule,
        status,
        maturity,
        isLeech,
        isSuspended,
        isBuriedToday,
      });
    };

    // 1. Toggle blocks
    if (includeAllToggles || hasFlashcardMarker(doc)) {
      const toggles = extractTogglePairsFromHtml(content);
      for (const pair of toggles) {
        pushCard(pair.front, pair.back, 'toggle');
      }
    }

    // 2. Inline lines (`Pergunta :: Resposta` and `{{cloze}}`)
    const lines = splitHtmlBlocks(content);
    for (const line of lines) {
      // Skip code-like URLs (http://, https://) or CSS-like double colons
      const qaIdx = line.indexOf(' :: ');
      if (qaIdx > 1) {
        const front = line.slice(0, qaIdx).replace(/^[-*•]\s+/, '').trim();
        const back = line.slice(qaIdx + 4).trim();
        if (front && back && !front.startsWith(':::')) {
          pushCard(front, back, 'inline');
          continue;
        }
      }

      // Cloze deletions: `A capital do Brasil é {{Brasília}}.`
      const clozeMatches = Array.from(line.matchAll(/\{\{([^{}]{1,180})\}\}/g));
      if (clozeMatches.length > 0) {
        const front = line.replace(/\{\{([^{}]{1,180})\}\}/g, '[...]');
        const back = line.replace(/\{\{([^{}]{1,180})\}\}/g, '$1');
        pushCard(front, back, 'cloze');
      }
    }
  }

  return cards;
}

/**
 * Pure SM-2 spaced repetition scheduler.
 */
export function computeNextFlashcardSchedule(
  cardId: string,
  prev: FlashcardSchedule | null,
  rating: FlashcardRating,
  now = new Date()
): FlashcardSchedule {
  const todayKey = getLocalDateKey(now);
  const nowIso = now.toISOString();
  const nowMs = now.getTime();

  const prevReps = prev?.repetitions ?? 0;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevEf = prev?.easeFactor ?? 2.5;
  const prevLapses = prev?.lapses ?? 0;

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let easeFactor = prevEf;
  let lapses = prevLapses;

  switch (rating) {
    case 'again': {
      repetitions = 0;
      intervalDays = 0;
      lapses = prevLapses + 1;
      easeFactor = Math.max(1.3, Number((prevEf - 0.2).toFixed(2)));
      break;
    }
    case 'hard': {
      repetitions = Math.max(1, prevReps);
      intervalDays = prevInterval <= 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
      easeFactor = Math.max(1.3, Number((prevEf - 0.15).toFixed(2)));
      break;
    }
    case 'good': {
      repetitions = prevReps + 1;
      if (repetitions === 1) intervalDays = 1;
      else if (repetitions === 2) intervalDays = 6;
      else intervalDays = Math.max(1, Math.round(prevInterval * prevEf));
      easeFactor = Number(prevEf.toFixed(2));
      break;
    }
    case 'easy': {
      repetitions = prevReps + 1;
      if (repetitions === 1) intervalDays = 4;
      else if (repetitions === 2) intervalDays = 10;
      else intervalDays = Math.max(2, Math.round(prevInterval * prevEf * 1.3));
      easeFactor = Math.min(3.2, Number((prevEf + 0.15).toFixed(2)));
      break;
    }
  }

  const nextReviewAt = intervalDays === 0 ? todayKey : addDaysToDateKey(todayKey, intervalDays);

  return {
    cardId,
    repetitions,
    intervalDays,
    easeFactor,
    nextReviewAt,
    lastReviewedAt: nowIso,
    lapses,
    updatedAt: nowMs,
  };
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays <= 0) return 'Hoje';
  if (intervalDays === 1) return '1 dia';
  if (intervalDays < 30) return `${intervalDays} dias`;
  const months = Math.round(intervalDays / 30);
  if (months === 1) return '1 mês';
  if (months < 12) return `${months} meses`;
  const years = (intervalDays / 365).toFixed(1).replace(/\.0$/, '');
  return years === '1' ? '1 ano' : `${years} anos`;
}

export function previewRatingIntervals(
  cardId: string,
  prev: FlashcardSchedule | null,
  now = new Date()
): Record<FlashcardRating, string> {
  return {
    again: formatIntervalLabel(computeNextFlashcardSchedule(cardId, prev, 'again', now).intervalDays),
    hard: formatIntervalLabel(computeNextFlashcardSchedule(cardId, prev, 'hard', now).intervalDays),
    good: formatIntervalLabel(computeNextFlashcardSchedule(cardId, prev, 'good', now).intervalDays),
    easy: formatIntervalLabel(computeNextFlashcardSchedule(cardId, prev, 'easy', now).intervalDays),
  };
}

export function computeStudyStreak(
  dailyReviewed: Record<string, number> | undefined,
  todayKey = getLocalDateKey()
): number {
  if (!dailyReviewed) return 0;
  let streak = 0;
  let cursor = todayKey;

  // If nothing reviewed today yet, allow streak to continue from yesterday
  if (!dailyReviewed[cursor] || dailyReviewed[cursor] <= 0) {
    cursor = addDaysToDateKey(cursor, -1);
  }

  while ((dailyReviewed[cursor] ?? 0) > 0 && streak < 3650) {
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }
  return streak;
}

export interface ReviewHeatmapDay {
  dateKey: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Builds an Anki-style review consistency heatmap for the last `totalDays` days (default 84 = 12 weeks).
 */
export function buildReviewHeatmap(
  dailyReviewed: Record<string, number> | undefined,
  totalDays = 84,
  todayKey = getLocalDateKey()
): ReviewHeatmapDay[] {
  const days: ReviewHeatmapDay[] = [];
  const map = dailyReviewed ?? {};
  for (let offset = -(totalDays - 1); offset <= 0; offset++) {
    const key = addDaysToDateKey(todayKey, offset);
    const count = map[key] ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count <= 0 ? 0 : count < 5 ? 1 : count < 15 ? 2 : count < 30 ? 3 : 4;
    days.push({ dateKey: key, count, level });
  }
  return days;
}

export interface UpcomingForecastDay {
  dateKey: string;
  label: string;
  count: number;
}

/**
 * Builds an Anki-style upcoming review load forecast for the next `days` days.
 */
export function buildUpcomingForecast(
  cards: ExtractedFlashcard[],
  days = 7,
  todayKey = getLocalDateKey()
): UpcomingForecastDay[] {
  const weekdayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const buckets = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    buckets.set(addDaysToDateKey(todayKey, i), 0);
  }

  for (const c of cards) {
    if (c.isSuspended) continue;
    if (!c.schedule) {
      // New cards count toward today
      buckets.set(todayKey, (buckets.get(todayKey) ?? 0) + 1);
      continue;
    }
    const dueKey = c.schedule.nextReviewAt.slice(0, 10);
    if (dueKey <= todayKey) {
      if (!c.isBuriedToday) {
        buckets.set(todayKey, (buckets.get(todayKey) ?? 0) + 1);
      } else {
        const tomorrow = addDaysToDateKey(todayKey, 1);
        if (buckets.has(tomorrow)) {
          buckets.set(tomorrow, (buckets.get(tomorrow) ?? 0) + 1);
        }
      }
    } else if (buckets.has(dueKey)) {
      buckets.set(dueKey, (buckets.get(dueKey) ?? 0) + 1);
    }
  }

  const out: UpcomingForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const key = addDaysToDateKey(todayKey, i);
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    out.push({
      dateKey: key,
      label: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : weekdayNames[dt.getDay()],
      count: buckets.get(key) ?? 0,
    });
  }
  return out;
}

/**
 * Exports flashcards to Anki-compatible Tab-Separated Values (.tsv).
 */
export function exportCardsToAnkiTsv(cards: ExtractedFlashcard[]): string {
  const cleanField = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  return cards
    .map((c) => {
      const tag = c.spaceName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      return `${cleanField(c.front)}\t${cleanField(c.back)}\t${tag || 'zurea'}`;
    })
    .join('\n');
}

/**
 * Parses imported Anki TSV, semicolon CSV, or `Pergunta :: Resposta` lines into card pairs.
 */
export function parseAnkiImportText(raw: string): Array<{ front: string; back: string }> {
  const results: Array<{ front: string; back: string }> = [];
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    let front = '';
    let back = '';
    if (line.includes('\t')) {
      const parts = line.split('\t');
      front = (parts[0] || '').trim();
      back = (parts[1] || '').trim();
    } else if (line.includes(' :: ')) {
      const idx = line.indexOf(' :: ');
      front = line.slice(0, idx).trim();
      back = line.slice(idx + 4).trim();
    } else if (line.includes(';')) {
      const idx = line.indexOf(';');
      front = line.slice(0, idx).trim();
      back = line.slice(idx + 1).trim();
    }
    front = front.replace(/<br\s*\/?>/gi, ' ').replace(/^"|"$/g, '').trim();
    back = back.replace(/<br\s*\/?>/gi, '\n').replace(/^"|"$/g, '').trim();
    if (front.length >= 2 && back.length >= 1) {
      results.push({ front, back });
    }
  }
  return results;
}
