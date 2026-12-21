import { DocumentItem, Space } from '../../types/workspace';
import { extractStructuredWikiLinks } from '../../utils/backlinks';
import { isItemLockedAndSealed } from '../security/vaultCrypto';
import { isAiBlockedForDocument } from './aiService';

export interface RetrievedNoteContext {
  documentId: string;
  title: string;
  spaceName: string;
  excerpt: string;
  score: number;
}

export interface AutoOrganizeSuggestion {
  suggestedLinks: Array<{
    targetDocId: string;
    targetTitle: string;
    reason: string;
  }>;
  suggestedTags: string[];
  suggestedSpace: {
    spaceId: string;
    spaceName: string;
    reason: string;
  } | null;
}

const STOPWORDS = new Set([
  'para', 'como', 'mais', 'menos', 'com', 'sem', 'sobre', 'entre', 'apos', 'antes',
  'depois', 'quando', 'onde', 'qual', 'quais', 'quem', 'porque', 'pelo', 'pela',
  'pelos', 'pelas', 'dos', 'das', 'nos', 'nas', 'uma', 'uns', 'umas', 'isso', 'isto',
  'aquele', 'aquela', 'este', 'esta', 'esse', 'essa', 'estao', 'estava', 'foram',
  'seja', 'sendo', 'sido', 'pode', 'podem', 'fazer', 'feito', 'nota', 'notas',
  'pagina', 'texto', 'titulo', 'conteudo', 'resumo', 'lista', 'hoje', 'novo', 'nova',
  'geral', 'muito', 'muita', 'tudo', 'todos', 'todas', 'aqui', 'voce', 'voces',
  'minha', 'meu', 'meus', 'minhas', 'suas', 'seus', 'tambem', 'ainda', 'entao',
  'quero', 'preciso', 'quais', 'fale', 'explique', 'resuma', 'sobre',
]);

export function stripHtmlToPlainText(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeTokenText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

function tokenize(text: string): string[] {
  return normalizeTokenText(text)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOPWORDS.has(w));
}

/**
 * Local in-memory RAG retriever over unlocked, non-deleted documents.
 * Strictly respects Vault sealing (`isItemLockedAndSealed`).
 */
export function retrieveRelevantNotes(
  query: string,
  documents: DocumentItem[],
  spaces: Space[],
  options: {
    isVaultUnlocked?: boolean;
    limit?: number;
    maxExcerptChars?: number;
    excludeDocId?: string;
  } = {}
): RetrievedNoteContext[] {
  const {
    isVaultUnlocked = false,
    limit = 5,
    maxExcerptChars = 700,
    excludeDocId,
  } = options;

  const spaceMap = new Map<string, string>();
  for (const sp of spaces) spaceMap.set(sp.id, sp.name);

  const queryTokens = tokenize(query);
  const queryNorm = normalizeTokenText(query).trim();

  const visibleDocs = documents.filter(
    (d) =>
      d &&
      !d.deletedAt &&
      !d.isTutorial &&
      d.id !== excludeDocId &&
      !isItemLockedAndSealed(d, spaces, isVaultUnlocked) &&
      !isAiBlockedForDocument(d, spaces)
  );

  const scored: RetrievedNoteContext[] = [];

  for (const doc of visibleDocs) {
    const plain = stripHtmlToPlainText(doc.content || '');
    const titleNorm = normalizeTokenText(doc.title || '');
    const bodyNorm = normalizeTokenText(plain);

    let score = 0;
    if (queryNorm.length >= 4 && titleNorm.includes(queryNorm)) {
      score += 35;
    }
    if (titleNorm.length >= 4 && queryNorm.includes(titleNorm)) {
      score += 20;
    }
    if (queryNorm.length >= 4 && bodyNorm.includes(queryNorm)) {
      score += 18;
    }

    for (const tok of queryTokens) {
      if (titleNorm.includes(tok)) score += 12;
      if (bodyNorm.includes(tok)) score += 4;
    }

    // If user asked a very broad question (e.g. "resuma minhas notas"), include recent notes with small base score
    if (queryTokens.length === 0) {
      score = 1;
    }

    if (score > 0) {
      scored.push({
        documentId: doc.id,
        title: doc.title || 'Sem título',
        spaceName: doc.spaceId ? spaceMap.get(doc.spaceId) || 'Espaço' : 'Sem espaço',
        excerpt: plain.slice(0, maxExcerptChars),
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/**
 * 100% offline, deterministic auto-organization suggestions for a document:
 * - Unlinked related notes ([[WikiLink]])
 * - Keyword-based #tags
 * - Best matching Space (if document is unfiled or in Inbox)
 */
export function computeLocalAutoOrganize(
  doc: DocumentItem,
  allDocuments: DocumentItem[],
  spaces: Space[],
  isVaultUnlocked = false
): AutoOrganizeSuggestion {
  const plain = stripHtmlToPlainText(doc.content || '');
  const fullText = `${doc.title || ''} ${plain}`;
  const tokens = tokenize(fullText);

  // 1. Existing outbound links to avoid duplicates
  const existingLinks = new Set<string>();
  for (const ref of extractStructuredWikiLinks(doc.content || '')) {
    if (ref.targetId) existingLinks.add(ref.targetId);
    existingLinks.add(ref.label.trim().toLowerCase());
  }

  // 2. Suggested tags from top term frequencies (excluding already-present #tags)
  const existingTags = new Set(
    Array.from((fullText.match(/#([a-zA-Z0-9À-ÿ_-]{2,})/g) || [])).map((t) =>
      t.slice(1).toLowerCase()
    )
  );
  const freq = new Map<string, number>();
  for (const tok of tokens) {
    if (tok.length < 4) continue;
    freq.set(tok, (freq.get(tok) ?? 0) + 1);
  }
  const suggestedTags = Array.from(freq.entries())
    .filter(([w, count]) => count >= 2 && !existingTags.has(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);

  // 3. Suggested [[WikiLinks]]
  const candidates = retrieveRelevantNotes(fullText.slice(0, 600), allDocuments, spaces, {
    isVaultUnlocked,
    limit: 8,
    maxExcerptChars: 120,
    excludeDocId: doc.id,
  });
  const suggestedLinks = candidates
    .filter(
      (c) =>
        c.score >= 12 &&
        !existingLinks.has(c.documentId) &&
        !existingLinks.has(c.title.trim().toLowerCase())
    )
    .slice(0, 5)
    .map((c) => ({
      targetDocId: c.documentId,
      targetTitle: c.title,
      reason: `Relacionado em "${c.spaceName}"`,
    }));

  // 4. Suggested Space (based on space of top related notes)
  let suggestedSpace: AutoOrganizeSuggestion['suggestedSpace'] = null;
  const visibleSpaces = spaces.filter(
    (s) => !s.isTutorial && !isItemLockedAndSealed(s, spaces, isVaultUnlocked)
  );
  const currentSpace = visibleSpaces.find((s) => s.id === doc.spaceId);
  const isUnfiledOrInbox =
    !doc.spaceId || (currentSpace && currentSpace.name.toLowerCase() === 'inbox');

  if (isUnfiledOrInbox && visibleSpaces.length > 0) {
    const spaceScores = new Map<string, number>();
    for (const c of candidates) {
      const target = allDocuments.find((d) => d.id === c.documentId);
      if (target?.spaceId && target.spaceId !== doc.spaceId) {
        const sp = visibleSpaces.find((s) => s.id === target.spaceId);
        if (sp && sp.name.toLowerCase() !== 'inbox') {
          spaceScores.set(sp.id, (spaceScores.get(sp.id) ?? 0) + c.score);
        }
      }
    }
    const best = Array.from(spaceScores.entries()).sort((a, b) => b[1] - a[1])[0];
    if (best) {
      const sp = visibleSpaces.find((s) => s.id === best[0]);
      if (sp) {
        suggestedSpace = {
          spaceId: sp.id,
          spaceName: sp.name,
          reason: 'Notas semelhantes estão neste espaço',
        };
      }
    }
  }

  return {
    suggestedLinks,
    suggestedTags,
    suggestedSpace,
  };
}

/**
 * Converts simple markdown output from an AI response into clean TipTap-compatible HTML.
 */
export function aiMarkdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inUl = false;

  const closeList = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
  };

  const inlineFormat = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      html.push(`<h3>${inlineFormat(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      closeList();
      html.push(`<h2>${inlineFormat(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      closeList();
      html.push(`<h2>${inlineFormat(line.slice(2))}</h2>`);
    } else if (/^[-*•]\s+\[ \]\s+/.test(line)) {
      closeList();
      const label = inlineFormat(line.replace(/^[-*•]\s+\[ \]\s+/, ''));
      html.push(
        `<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>${label}</p></li></ul>`
      );
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li><p>${inlineFormat(line.replace(/^[-*•]\s+/, ''))}</p></li>`);
    } else {
      closeList();
      html.push(`<p>${inlineFormat(line)}</p>`);
    }
  }
  closeList();
  return html.join('');
}
