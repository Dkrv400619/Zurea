import { DocumentItem, Space } from '../../types/workspace';
import { stripHtmlToPlainText } from './contextRag';
import {
  AiServiceError,
  generateStructuredJson,
  isAiBlockedForDocument,
  streamAiText,
} from './aiService';

export interface AiFlashcardItem {
  front: string;
  back: string;
  topic?: string;
}

export interface AiQuizQuestion {
  id: string;
  type: 'multiple_choice' | 'true_false';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

/**
 * 1. Structured Flashcards Generator (Gemini Structured Outputs)
 */
export async function generateFlashcardsWithAi(
  doc: DocumentItem,
  spaces: Space[],
  count = 6
): Promise<AiFlashcardItem[]> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const plain = stripHtmlToPlainText(doc.content || '');

  const res = await generateStructuredJson<{ cards?: AiFlashcardItem[] }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        cards: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              front: { type: 'STRING', description: 'Pergunta objetiva ou conceito-chave.' },
              back: { type: 'STRING', description: 'Resposta clara, concisa e precisa.' },
              topic: { type: 'STRING', description: 'Subtema curto (opcional).' },
            },
            required: ['front', 'back'],
          },
        },
      },
      required: ['cards'],
    },
    messages: [
      {
        role: 'system',
        content:
          'Você é um especialista em aprendizagem ativa e repetição espaçada (Anki/SM-2). Extraia flashcards claros, atômicos e objetivos em português do Brasil estritamente baseados na nota fornecida.',
      },
      {
        role: 'user',
        content: `Crie ${Math.max(3, Math.min(12, count))} flashcards a partir desta nota.\n\nTítulo: ${doc.title || 'Sem título'}\nConteúdo:\n${plain.slice(0, 5000)}`,
      },
    ],
  });

  return (res.cards ?? [])
    .filter((c) => typeof c?.front === 'string' && typeof c?.back === 'string' && c.front.trim() && c.back.trim())
    .map((c) => ({
      front: c.front.trim(),
      back: c.back.trim(),
      topic: typeof c.topic === 'string' && c.topic.trim() ? c.topic.trim() : undefined,
    }));
}

/** Exports flashcards as RFC-4180 CSV with UTF-8 BOM, ready for direct import into Anki. */
export function flashcardsToAnkiCsv(cards: AiFlashcardItem[], defaultTag = 'zurea'): string {
  const escapeCell = (val: string) => {
    const clean = val.replace(/\r?\n/g, ' ').trim();
    if (/[",]/.test(clean)) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const header = 'Front,Back,Tags';
  const rows = cards.map((c) => {
    const tag = (c.topic || defaultTag).toLowerCase().replace(/\s+/g, '_');
    return `${escapeCell(c.front)},${escapeCell(c.back)},${escapeCell(tag)}`;
  });
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Formats flashcards using Zurea's native `Frente :: Verso` syntax so SM-2 picks them up automatically. */
export function flashcardsToZureaHtml(cards: AiFlashcardItem[]): string {
  if (cards.length === 0) return '';
  const items = cards
    .map((c) => `<p>${escapeHtml(c.front)} :: ${escapeHtml(c.back)}</p>`)
    .join('');
  return `<h3>Flashcards (Revisão SM-2)</h3>${items}`;
}

/**
 * 2. Interactive Commented Quiz Generator (Multiple Choice & True/False)
 */
export async function generateQuizWithAi(
  doc: DocumentItem,
  spaces: Space[],
  count = 5
): Promise<AiQuizQuestion[]> {
  const privacyBlocked = isAiBlockedForDocument(doc, spaces);
  const plain = stripHtmlToPlainText(doc.content || '');

  const res = await generateStructuredJson<{
    questions?: Array<{
      type?: 'multiple_choice' | 'true_false';
      question?: string;
      options?: string[];
      correctIndex?: number;
      explanation?: string;
    }>;
  }>({
    tier: 'fast',
    privacyBlocked,
    schema: {
      type: 'OBJECT',
      properties: {
        questions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              type: { type: 'STRING', enum: ['multiple_choice', 'true_false'] },
              question: { type: 'STRING' },
              options: {
                type: 'ARRAY',
                items: { type: 'STRING' },
                description: '4 alternativas para multiple_choice ou ["Verdadeiro", "Falso"] para true_false.',
              },
              correctIndex: {
                type: 'INTEGER',
                description: 'Índice baseado em 0 da alternativa correta.',
              },
              explanation: {
                type: 'STRING',
                description: 'Gabarito explicado em 1-2 frases citando o porquê com base na nota.',
              },
            },
            required: ['type', 'question', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
      required: ['questions'],
    },
    messages: [
      {
        role: 'system',
        content:
          'Você é uma banca examinadora exigente. Crie questões de múltipla escolha (4 alternativas) e Verdadeiro/Falso em português do Brasil ESTRITAMENTE baseadas no conteúdo da nota fornecida, com gabarito comentado claro.',
      },
      {
        role: 'user',
        content: `Crie ${Math.max(3, Math.min(10, count))} questões mesclando múltipla escolha e V/F sobre a nota abaixo.\n\nTítulo: ${doc.title || 'Sem título'}\nConteúdo:\n${plain.slice(0, 5000)}`,
      },
    ],
  });

  return (res.questions ?? [])
    .filter(
      (q) =>
        typeof q?.question === 'string' &&
        q.question.trim().length > 0 &&
        Array.isArray(q.options) &&
        q.options.length >= 2
    )
    .map((q, idx) => {
      const opts = q.options!.map((o) => String(o).trim()).filter(Boolean);
      const rawIdx = typeof q.correctIndex === 'number' ? Math.floor(q.correctIndex) : 0;
      const safeIdx = Math.max(0, Math.min(opts.length - 1, rawIdx));
      return {
        id: `q-${idx + 1}`,
        type: q.type === 'true_false' ? 'true_false' : 'multiple_choice',
        question: q.question!.trim(),
        options: opts,
        correctIndex: safeIdx,
        explanation: String(q.explanation || 'Veja o conteúdo principal da nota.').trim(),
      };
    });
}

/**
 * 3. Feynman Technique Simplified Explanation + Gap Analysis (Streaming)
 */
export async function streamFeynmanExplanation(params: {
  doc: DocumentItem;
  spaces: Space[];
  focusPassage?: string;
  signal?: AbortSignal;
  onChunk: (delta: string, accumulated: string) => void;
}): Promise<string> {
  const privacyBlocked = isAiBlockedForDocument(params.doc, params.spaces);
  const plain = params.focusPassage?.trim() || stripHtmlToPlainText(params.doc.content || '');

  return streamAiText({
    tier: 'fast',
    privacyBlocked,
    signal: params.signal,
    onChunk: params.onChunk,
    messages: [
      {
        role: 'system',
        content:
          'Você aplica a Técnica Feynman em português do Brasil. Estruture a resposta em Markdown com exatamente estas 3 seções:\n## Explicação Simples (Técnica Feynman)\n(explique como para um iniciante inteligente, sem jargões desnecessários)\n\n## Analogias do Dia a Dia\n(1 ou 2 analogias memoráveis)\n\n## Lacunas e Pontos a Aprofundar na sua Nota\n(liste 2 a 4 pontos que faltam ou ficaram vagos na anotação original para domínio completo do tema)',
      },
      {
        role: 'user',
        content: `Título: ${params.doc.title || 'Sem título'}\nConteúdo:\n${plain.slice(0, 5000)}`,
      },
    ],
  });
}

/**
 * 4. Multi-Note Master Synthesis (uses `pro` model tier with Streaming)
 */
export async function streamMultiNoteSynthesis(params: {
  docs: DocumentItem[];
  spaces: Space[];
  topicGoal?: string;
  signal?: AbortSignal;
  onChunk: (delta: string, accumulated: string) => void;
}): Promise<string> {
  const allowedDocs = params.docs.filter((d) => !isAiBlockedForDocument(d, params.spaces));
  if (allowedDocs.length < 2) {
    throw new AiServiceError(
      'PRIVACY_BLOCKED',
      'Selecione pelo menos 2 notas desbloqueadas (sem trava de IA/Cofre) para gerar a nota-mestre.'
    );
  }

  const perDocLimit = Math.max(900, Math.floor(10000 / allowedDocs.length));
  const combined = allowedDocs
    .map((d, idx) => {
      const plain = stripHtmlToPlainText(d.content || '').slice(0, perDocLimit);
      return `=== NOTA ${idx + 1}: ${d.title || 'Sem título'} ===\n${plain}`;
    })
    .join('\n\n');

  const goalLine = params.topicGoal?.trim()
    ? `Objetivo específico da síntese: ${params.topicGoal.trim()}\n\n`
    : '';

  return streamAiText({
    tier: 'pro',
    signal: params.signal,
    onChunk: params.onChunk,
    messages: [
      {
        role: 'system',
        content:
          'Você é um arquiteto de conhecimento (PKM). Crie uma "Nota-Mestre" consolidada em português do Brasil em Markdown limpo (# Título, ## Visão Geral, seções temáticas sem redundância, ## Conexões e Contradições e ## Próximos Passos). Cite as notas originais usando [[Título da Nota]].',
      },
      {
        role: 'user',
        content: `${goalLine}Sintetize as ${allowedDocs.length} notas abaixo em uma única nota-mestre coesa e sem repetições:\n\n${combined}`,
      },
    ],
  });
}
