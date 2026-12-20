import { DocumentItem, Space } from '../../types/workspace';
import { extractStructuredWikiLinks } from '../../utils/backlinks';
import { isItemLockedAndSealed } from '../security/vaultCrypto';

export interface OrphanNoteInsight {
  documentId: string;
  title: string;
  icon?: string;
  spaceId: string | null;
  spaceName: string;
  updatedAt: string;
}

export interface ForgottenNoteInsight {
  documentId: string;
  title: string;
  icon?: string;
  spaceId: string | null;
  spaceName: string;
  updatedAt: string;
  daysSinceUpdate: number;
}

export interface SuggestedLinkInsight {
  sourceDocId: string;
  sourceTitle: string;
  targetDocId: string;
  targetTitle: string;
  reason: string;
  sharedTerms: string[];
  score: number;
}

export interface GraphInsightsResult {
  orphanDocs: OrphanNoteInsight[];
  forgottenDocs: ForgottenNoteInsight[];
  suggestedLinks: SuggestedLinkInsight[];
}

const PT_STOPWORDS = new Set([
  'para', 'como', 'mais', 'menos', 'com', 'sem', 'sobre', 'entre', 'apos', 'antes',
  'depois', 'quando', 'onde', 'qual', 'quais', 'quem', 'porque', 'por', 'pelo',
  'pela', 'pelos', 'pelas', 'dos', 'das', 'nos', 'nas', 'num', 'numa', 'uma',
  'uns', 'umas', 'isso', 'isto', 'aquele', 'aquela', 'este', 'esta', 'esse',
  'essa', 'estao', 'esta', 'estava', 'foram', 'seja', 'sendo', 'sido', 'pode',
  'podem', 'fazer', 'feito', 'nota', 'notas', 'pagina', 'item', 'texto', 'titulo',
  'conteudo', 'guia', 'resumo', 'lista', 'dia', 'hoje', 'novo', 'nova', 'geral',
  'with', 'from', 'that', 'this', 'have', 'your', 'about', 'into', 'then',
]);

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractKeywords(title: string, content: string): Set<string> {
  const plain = `${title} ${title} ${stripHtml(content).slice(0, 1200)}`;
  const words = normalizeText(plain).split(/\s+/);
  const out = new Set<string>();
  for (const w of words) {
    if (w.length < 4 || /^\d+$/.test(w) || PT_STOPWORDS.has(w)) continue;
    out.add(w);
  }
  return out;
}

export function computeGraphInsights(
  documents: DocumentItem[],
  spaces: Space[],
  options: {
    forgottenDaysThreshold?: number;
    isVaultUnlocked?: boolean;
    now?: Date;
    maxSuggestions?: number;
  } = {}
): GraphInsightsResult {
  const {
    forgottenDaysThreshold = 30,
    isVaultUnlocked = false,
    now = new Date(),
    maxSuggestions = 12,
  } = options;

  const spaceMap = new Map<string, Space>();
  for (const s of spaces) spaceMap.set(s.id, s);

  const visibleDocs = documents.filter(
    (d) =>
      d &&
      !d.deletedAt &&
      !d.isTutorial &&
      !isItemLockedAndSealed(d, spaces, isVaultUnlocked)
  );

  const docById = new Map<string, DocumentItem>();
  const docIdByTitle = new Map<string, string>();
  for (const d of visibleDocs) {
    docById.set(d.id, d);
    const normTitle = (d.title || '').trim().toLowerCase();
    if (normTitle) docIdByTitle.set(normTitle, d.id);
  }

  // Track directed and undirected wiki-links between visible docs
  const outbound = new Map<string, Set<string>>();
  const inbound = new Map<string, Set<string>>();
  for (const d of visibleDocs) {
    outbound.set(d.id, new Set());
    inbound.set(d.id, new Set());
  }

  for (const d of visibleDocs) {
    const refs = extractStructuredWikiLinks(d.content || '');
    for (const ref of refs) {
      let targetId: string | null = null;
      if (ref.targetId && docById.has(ref.targetId)) {
        targetId = ref.targetId;
      } else {
        const byName = docIdByTitle.get(ref.label.trim().toLowerCase());
        if (byName) targetId = byName;
      }
      if (targetId && targetId !== d.id) {
        outbound.get(d.id)!.add(targetId);
        inbound.get(targetId)!.add(d.id);
      }
    }
  }

  // 1. Orphan notes (no incoming and no outgoing wiki-links)
  const orphanDocs: OrphanNoteInsight[] = [];
  for (const d of visibleDocs) {
    const outCount = outbound.get(d.id)?.size ?? 0;
    const inCount = inbound.get(d.id)?.size ?? 0;
    if (outCount === 0 && inCount === 0) {
      orphanDocs.push({
        documentId: d.id,
        title: d.title || 'Sem título',
        icon: d.icon,
        spaceId: d.spaceId,
        spaceName: d.spaceId ? spaceMap.get(d.spaceId)?.name || 'Espaço' : 'Sem espaço',
        updatedAt: d.updatedAt || d.createdAt,
      });
    }
  }
  orphanDocs.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  // 2. Forgotten notes (not updated in >= threshold days)
  const nowMs = now.getTime();
  const forgottenDocs: ForgottenNoteInsight[] = [];
  for (const d of visibleDocs) {
    const ts = Date.parse(d.updatedAt || d.createdAt);
    if (Number.isNaN(ts)) continue;
    const days = Math.floor((nowMs - ts) / 86_400_000);
    if (days >= forgottenDaysThreshold) {
      forgottenDocs.push({
        documentId: d.id,
        title: d.title || 'Sem título',
        icon: d.icon,
        spaceId: d.spaceId,
        spaceName: d.spaceId ? spaceMap.get(d.spaceId)?.name || 'Espaço' : 'Sem espaço',
        updatedAt: d.updatedAt || d.createdAt,
        daysSinceUpdate: days,
      });
    }
  }
  forgottenDocs.sort((a, b) => b.daysSinceUpdate - a.daysSinceUpdate);

  // 3. Suggested connections (unlinked pairs with title mention or strong keyword overlap)
  const keywordsByDoc = new Map<string, Set<string>>();
  const plainByDoc = new Map<string, string>();
  for (const d of visibleDocs) {
    keywordsByDoc.set(d.id, extractKeywords(d.title || '', d.content || ''));
    plainByDoc.set(d.id, normalizeText(stripHtml(d.content || '')));
  }

  const suggestions: SuggestedLinkInsight[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < visibleDocs.length; i++) {
    const a = visibleDocs[i];
    const aPlain = plainByDoc.get(a.id) || '';
    const aKw = keywordsByDoc.get(a.id)!;

    for (let j = i + 1; j < visibleDocs.length; j++) {
      const b = visibleDocs[j];
      const alreadyLinked =
        outbound.get(a.id)?.has(b.id) || outbound.get(b.id)?.has(a.id);
      if (alreadyLinked) continue;

      const pairKey = a.id < b.id ? `${a.id}::${b.id}` : `${b.id}::${a.id}`;
      if (seenPairs.has(pairKey)) continue;

      const bNormTitle = normalizeText(b.title || '').trim();
      const aNormTitle = normalizeText(a.title || '').trim();
      const bPlain = plainByDoc.get(b.id) || '';

      // Direct title mention without [[WikiLink]]
      if (bNormTitle.length >= 4 && aPlain.includes(bNormTitle)) {
        seenPairs.add(pairKey);
        suggestions.push({
          sourceDocId: a.id,
          sourceTitle: a.title || 'Sem título',
          targetDocId: b.id,
          targetTitle: b.title || 'Sem título',
          reason: `Menciona "${b.title}" no texto sem link`,
          sharedTerms: [b.title],
          score: 100,
        });
        continue;
      }

      if (aNormTitle.length >= 4 && bPlain.includes(aNormTitle)) {
        seenPairs.add(pairKey);
        suggestions.push({
          sourceDocId: b.id,
          sourceTitle: b.title || 'Sem título',
          targetDocId: a.id,
          targetTitle: a.title || 'Sem título',
          reason: `Menciona "${a.title}" no texto sem link`,
          sharedTerms: [a.title],
          score: 100,
        });
        continue;
      }

      // Shared keywords overlap
      const bKw = keywordsByDoc.get(b.id)!;
      const shared: string[] = [];
      for (const kw of aKw) {
        if (bKw.has(kw)) shared.push(kw);
      }

      if (shared.length >= 3) {
        seenPairs.add(pairKey);
        const sameSpaceBonus = a.spaceId && a.spaceId === b.spaceId ? 1.5 : 0;
        suggestions.push({
          sourceDocId: a.id,
          sourceTitle: a.title || 'Sem título',
          targetDocId: b.id,
          targetTitle: b.title || 'Sem título',
          reason: `${shared.length} termos em comum`,
          sharedTerms: shared.slice(0, 4),
          score: shared.length * 10 + sameSpaceBonus,
        });
      }
    }
  }

  suggestions.sort((a, b) => b.score - a.score);

  return {
    orphanDocs,
    forgottenDocs,
    suggestedLinks: suggestions.slice(0, maxSuggestions),
  };
}
