import { DocumentItem, Space } from '../../types/workspace';
import { extractStructuredWikiLinks } from '../../utils/backlinks';
import { stripHtmlToPlainText } from './contextRag';
import { generateStructuredJson, isAiBlockedForDocument } from './aiService';

export interface AiTagSuggestionsResult {
  existingTags: string[];
  newTags: string[];
}

export interface AiSemanticLinkSuggestion {
  targetDocId: string;
  targetTitle: string;
  reason: string;
}

export interface AiExtractedActionItem {
  task: string;
  dueDate?: string; // YYYY-MM-DD when identifiable
  dueLabel?: string; // human readable date/deadline
  assignee?: string;
  priority?: 'alta' | 'media' | 'baixa';
}

export interface AiTitleSummaryResult {
  suggestedTitle: string;
  shortSummary: string;
}

/**
 * Collects all unique existing tags across unlocked workspace documents
 * (from inline `#tags` and `DocProperty` multi-select/select/text tag fields).
 */
export function collectWorkspaceTags(
  documents: DocumentItem[],
  spaces: Space[]
): string[] {
  const counts = new Map<string, number>();

  for (const doc of documents) {
    if (!doc || doc.deletedAt || doc.isTutorial) continue;
    if (isAiBlockedForDocument(doc, spaces)) continue;

    const plain = stripHtmlToPlainText(doc.content || '');
    const inlineMatches = plain.match(/#([a-zA-Z0-9À-ÿ_-]{2,32})/g) || [];
    for (const raw of inlineMatches) {
      const clean = raw.slice(1).trim().toLowerCase();
      if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }

    for (const prop of doc.properties ?? []) {
      const nameLow = (prop.name || '').toLowerCase();
      if (!nameLow.includes('tag') && !nameLow.includes('etiqueta') && !nameLow.includes('categoria')) {
        continue;
      }
      if (Array.isArray(prop.value)) {
        for (const idOrVal of prop.value) {
          const opt = prop.options?.find((o) => o.id === idOrVal);
          const clean = (opt?.label || idOrVal).trim().toLowerCase().replace(/^#+/, '');
          if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
        }
      } else if (typeof prop.value === 'string' && prop.value.trim()) {
        const opt = prop.options?.find((o) => o.id === prop.value);
        const clean = (opt?.label || prop.value).trim().toLowerCase().replace(/^#+/, '');
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag)
    .slice(0, 80);
}

/**
 * 1. Auto-tagging with Gemini Structured Outputs:
 * Prioritizes existing workspace tags and suggests concise new tags when appropriate.
 */
export async function suggestTagsWithAi(
  doc: DocumentItem,
  allDocuments: DocumentItem[],
  spaces: Space[]
): Promise<AiTagSuggestionsResult> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const existingPool = collectWorkspaceTags(allDocuments, spaces);
  const plain = stripHtmlToPlainText(doc.content || '');
  const alreadyInDoc = new Set(
    (plain.match(/#([a-zA-Z0-9À-ÿ_-]{2,32})/g) || []).map((t) => t.slice(1).toLowerCase())
  );

  const result = await generateStructuredJson<{
    existingTags?: string[];
    newTags?: string[];
  }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        existingTags: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Tags já existentes no workspace que combinam com a nota (sem #).',
        },
        newTags: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Novas tags curtas em português (1-2 palavras, sem #) caso necessárias.',
        },
      },
      required: ['existingTags', 'newTags'],
    },
    messages: [
      {
        role: 'system',
        content:
          'Você é um especialista em PKM (Gestão do Conhecimento). Sugira tags curtas e úteis em português do Brasil (sem # e sem espaços — use hífen se necessário). Priorize reutilizar tags já existentes no workspace.',
      },
      {
        role: 'user',
        content: `Tags existentes no workspace: ${existingPool.length > 0 ? existingPool.join(', ') : '(nenhuma ainda)'}\n\nTítulo da nota: ${doc.title || 'Sem título'}\nConteúdo:\n${plain.slice(0, 4000)}\n\nRetorne até 4 existingTags e até 3 newTags.`,
      },
    ],
  });

  const cleanTag = (t: string) =>
    t
      .replace(/^#+/, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9à-ÿ_-]/g, '');

  const poolSet = new Set(existingPool);
  const existingTags = (result.existingTags ?? [])
    .map(cleanTag)
    .filter((t) => t.length >= 2 && poolSet.has(t) && !alreadyInDoc.has(t))
    .slice(0, 5);
  const existingChosen = new Set(existingTags);

  const newTags = (result.newTags ?? [])
    .map(cleanTag)
    .filter((t) => t.length >= 2 && !alreadyInDoc.has(t) && !existingChosen.has(t))
    .slice(0, 4);

  return { existingTags, newTags };
}

/**
 * 2. Semantic Links (`[[WikiLinks]]`) with Gemini Structured Outputs:
 * Analyzes candidate notes in the workspace and returns semantically related links with reasons.
 */
export async function suggestSemanticLinksWithAi(
  doc: DocumentItem,
  allDocuments: DocumentItem[],
  spaces: Space[]
): Promise<AiSemanticLinkSuggestion[]> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const existingLinks = new Set<string>();
  for (const ref of extractStructuredWikiLinks(doc.content || '')) {
    if (ref.targetId) existingLinks.add(ref.targetId);
    existingLinks.add(ref.label.trim().toLowerCase());
  }

  const spaceMap = new Map(spaces.map((s) => [s.id, s.name]));
  const candidates = allDocuments
    .filter(
      (d) =>
        d &&
        !d.deletedAt &&
        !d.isTutorial &&
        d.id !== doc.id &&
        !existingLinks.has(d.id) &&
        !existingLinks.has((d.title || '').trim().toLowerCase()) &&
        !isAiBlockedForDocument(d, spaces)
    )
    .slice(0, 40);

  if (candidates.length === 0) return [];

  const candidateCatalog = candidates
    .map((c) => {
      const spName = c.spaceId ? spaceMap.get(c.spaceId) || '' : '';
      const excerpt = (c.summary || stripHtmlToPlainText(c.content || '')).slice(0, 140);
      return `- id: "${c.id}" | título: "${c.title}"${spName ? ` | espaço: "${spName}"` : ''} | trecho: "${excerpt}"`;
    })
    .join('\n');

  const plain = stripHtmlToPlainText(doc.content || '');

  const result = await generateStructuredJson<{
    links?: Array<{ targetDocId?: string; reason?: string }>;
  }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        links: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              targetDocId: { type: 'STRING' },
              reason: { type: 'STRING' },
            },
            required: ['targetDocId', 'reason'],
          },
        },
      },
      required: ['links'],
    },
    messages: [
      {
        role: 'system',
        content:
          'Você identifica conexões semânticas entre notas em um sistema PKM. Retorne APENAS IDs que existam na lista de notas candidatas e que tenham relação real com a nota atual. Explique o motivo em 1 frase curta em português.',
      },
      {
        role: 'user',
        content: `Nota atual: "${doc.title || 'Sem título'}"\nConteúdo:\n${plain.slice(0, 3200)}\n\nNotas candidatas:\n${candidateCatalog}\n\nSugira até 5 conexões semânticas relevantes.`,
      },
    ],
  });

  const candidateById = new Map(candidates.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const out: AiSemanticLinkSuggestion[] = [];

  for (const item of result.links ?? []) {
    const id = String(item.targetDocId || '').trim();
    const target = candidateById.get(id);
    if (!target || seen.has(id)) continue;
    seen.add(id);
    out.push({
      targetDocId: target.id,
      targetTitle: target.title || 'Sem título',
      reason: String(item.reason || 'Assunto relacionado').trim(),
    });
  }

  return out.slice(0, 5);
}

/**
 * 3. Action Items, Deadlines & Assignees Extraction with Structured Outputs.
 */
export async function extractActionsAndDatesWithAi(
  doc: DocumentItem,
  spaces: Space[]
): Promise<AiExtractedActionItem[]> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const plain = stripHtmlToPlainText(doc.content || '');
  const todayIso = new Date().toISOString().slice(0, 10);

  const result = await generateStructuredJson<{
    actions?: AiExtractedActionItem[];
  }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        actions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              task: { type: 'STRING' },
              dueDate: {
                type: 'STRING',
                description: 'Data no formato YYYY-MM-DD se identificável, ou string vazia.',
              },
              dueLabel: {
                type: 'STRING',
                description: 'Prazo legível (ex: sexta-feira, 25/12) se mencionado.',
              },
              assignee: {
                type: 'STRING',
                description: 'Responsável citado no texto, ou string vazia.',
              },
              priority: {
                type: 'STRING',
                enum: ['alta', 'media', 'baixa'],
              },
            },
            required: ['task'],
          },
        },
      },
      required: ['actions'],
    },
    messages: [
      {
        role: 'system',
        content: `Você extrai tarefas acionáveis, prazos e responsáveis de notas em português do Brasil. Data de referência hoje: ${todayIso}. Converta datas relativas (como "amanhã", "sexta") para YYYY-MM-DD quando possível. Se não houver tarefas explícitas, retorne lista vazia.`,
      },
      {
        role: 'user',
        content: `Título: ${doc.title || 'Sem título'}\nConteúdo:\n${plain.slice(0, 4500)}`,
      },
    ],
  });

  return (result.actions ?? [])
    .filter((a) => typeof a?.task === 'string' && a.task.trim().length > 0)
    .map((a) => ({
      task: a.task.trim(),
      dueDate:
        typeof a.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate.trim())
          ? a.dueDate.trim()
          : undefined,
      dueLabel: typeof a.dueLabel === 'string' && a.dueLabel.trim() ? a.dueLabel.trim() : undefined,
      assignee: typeof a.assignee === 'string' && a.assignee.trim() ? a.assignee.trim() : undefined,
      priority:
        a.priority === 'alta' || a.priority === 'media' || a.priority === 'baixa'
          ? a.priority
          : undefined,
    }))
    .slice(0, 15);
}

/**
 * 4. Objective Title & Short Card Summary Generator with Structured Outputs.
 */
export async function generateTitleAndSummaryWithAi(
  doc: DocumentItem,
  spaces: Space[]
): Promise<AiTitleSummaryResult> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const plain = stripHtmlToPlainText(doc.content || '');

  const result = await generateStructuredJson<{
    suggestedTitle?: string;
    shortSummary?: string;
  }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        suggestedTitle: {
          type: 'STRING',
          description: 'Título claro, objetivo e direto (3 a 8 palavras).',
        },
        shortSummary: {
          type: 'STRING',
          description: 'Descrição curta (1 a 2 frases, máximo 160 caracteres) para visualização em cards.',
        },
      },
      required: ['suggestedTitle', 'shortSummary'],
    },
    messages: [
      {
        role: 'system',
        content:
          'Você cria títulos objetivos e descrições curtas (para cards de visualização) em português do Brasil, baseando-se fielmente no conteúdo da nota.',
      },
      {
        role: 'user',
        content: `Título atual: ${doc.title || '(sem título)'}\nConteúdo:\n${plain.slice(0, 4000)}`,
      },
    ],
  });

  return {
    suggestedTitle: String(result.suggestedTitle || doc.title || 'Nova nota').trim().slice(0, 90),
    shortSummary: String(result.shortSummary || '').trim().slice(0, 220),
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Formats extracted PKM action items into a clean TipTap `taskList` HTML block. */
export function formatExtractedActionsHtml(items: AiExtractedActionItem[]): string {
  if (items.length === 0) return '';
  const lis = items
    .map((item) => {
      const metaParts: string[] = [];
      if (item.dueDate || item.dueLabel) {
        metaParts.push(`📅 ${item.dueLabel || item.dueDate}`);
      }
      if (item.assignee) {
        metaParts.push(`👤 ${item.assignee}`);
      }
      if (item.priority) {
        metaParts.push(`⚡ ${item.priority}`);
      }
      const suffix = metaParts.length > 0 ? ` <em>(${escapeHtml(metaParts.join(' · '))})</em>` : '';
      return `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${escapeHtml(item.task)}${suffix}</p></div></li>`;
    })
    .join('');
  return `<ul data-type="taskList">${lis}</ul>`;
}
