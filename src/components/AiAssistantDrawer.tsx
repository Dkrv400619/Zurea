import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Brain,
  Check,
  CheckSquare,
  Copy,
  FileText,
  FolderInput,
  Hash,
  Link2,
  Loader2,
  Send,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import {
  AI_PROVIDER_PRESETS,
  callAiChat,
  isAiConfigured,
  loadAiConfig,
} from '../core/ai/aiClient';
import {
  aiMarkdownToHtml,
  computeLocalAutoOrganize,
  RetrievedNoteContext,
  retrieveRelevantNotes,
  stripHtmlToPlainText,
} from '../core/ai/contextRag';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: RetrievedNoteContext[];
  error?: boolean;
}

type AssistantTab = 'chat' | 'note' | 'organize';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  initialTab?: AssistantTab;
  overrideEntityId?: string | null;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  initialTab = 'chat',
  overrideEntityId = null,
}) => {
  const { state, route, setRoute, updateDocument, updateEntity, moveDocument } = useWorkspace();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  const [tab, setTab] = useState<AssistantTab>(initialTab);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [chatLoading, setChatLoading] = useState(false);

  // Note actions state
  const [noteActionLoading, setNoteActionLoading] = useState<string | null>(null);
  const [noteActionResult, setNoteActionResult] = useState<{
    kind: string;
    title: string;
    markdown: string;
  } | null>(null);
  const [noteActionError, setNoteActionError] = useState<string | null>(null);
  const [copiedResult, setCopiedResult] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // AI-refined auto-organize tags/summary
  const [aiOrgLoading, setAiOrgLoading] = useState(false);
  const [aiOrgSummary, setAiOrgSummary] = useState<string | null>(null);
  const [aiExtraTags, setAiExtraTags] = useState<string[]>([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const aiConfig = loadAiConfig();
  const configured = isAiConfigured(aiConfig);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNoteActionError(null);
      setAiOrgSummary(null);
      setAiExtraTags([]);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const activeDoc = useMemo(() => {
    if (!state || route.page !== 'document') return null;
    const doc = state.documents.find((d) => d.id === route.id && !d.deletedAt);
    if (!doc) return null;
    if (isItemLockedAndSealed(doc, state.spaces, isVaultUnlocked)) return null;
    return doc;
  }, [state, route, isVaultUnlocked]);

  const activeEntity = useMemo(() => {
    if (!state) return null;
    const targetId = overrideEntityId || (route.page === 'entity' ? route.id : null);
    if (!targetId) return null;
    return state.entities.find((e) => e.id === targetId && !e.deletedAt) ?? null;
  }, [state, route, overrideEntityId]);

  const activeTarget = useMemo(() => {
    if (overrideEntityId && activeEntity) {
      return { kind: 'entity' as const, id: activeEntity.id, title: activeEntity.name, content: activeEntity.content || '' };
    }
    if (activeDoc) {
      return { kind: 'document' as const, id: activeDoc.id, title: activeDoc.title, content: activeDoc.content || '' };
    }
    if (activeEntity) {
      return { kind: 'entity' as const, id: activeEntity.id, title: activeEntity.name, content: activeEntity.content || '' };
    }
    return null;
  }, [activeDoc, activeEntity, overrideEntityId]);

  const localOrganize = useMemo(() => {
    if (!state || !activeDoc) return null;
    return computeLocalAutoOrganize(activeDoc, state.documents, state.spaces, isVaultUnlocked);
  }, [state, activeDoc, isVaultUnlocked]);

  if (!open || !state) return null;

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => setFeedbackToast(null), 2800);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q || chatLoading) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
    };
    setMessages((prev) => [...prev, userTurn]);
    setChatInput('');
    setChatLoading(true);

    try {
      const relevant = retrieveRelevantNotes(q, state.documents, state.spaces, {
        isVaultUnlocked,
        limit: 5,
        maxExcerptChars: 800,
      });

      const contextBlock =
        relevant.length > 0
          ? relevant
              .map(
                (r, idx) =>
                  `[Nota ${idx + 1}: "${r.title}" (Espaço: ${r.spaceName})]\n${r.excerpt || '(nota vazia)'}`
              )
              .join('\n\n---\n\n')
          : 'Nenhuma nota relevante encontrada no workspace.';

      const systemPrompt =
        'Você é o Assistente IA nativo do Zurea. Responda sempre em português do Brasil (pt-BR), de forma clara, objetiva e bem estruturada. Use prioritariamente o contexto real das notas do usuário fornecidas abaixo e cite os títulos das notas quando usar informações delas. Se a informação não estiver nas notas, diga claramente.';

      const reply = await callAiChat([
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `CONTEXTO DAS NOTAS DO USUÁRIO:\n${contextBlock}\n\nPERGUNTA DO USUÁRIO:\n${q}`,
        },
      ]);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: reply,
          sources: relevant,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Erro ao consultar a IA.',
          error: true,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const runNoteAction = async (kind: 'summarize' | 'reorganize' | 'flashcards' | 'tasks') => {
    if (!activeTarget || noteActionLoading) return;
    const plain = stripHtmlToPlainText(activeTarget.content);
    if (plain.length < 15) {
      setNoteActionError('A nota atual tem pouco conteúdo para processar. Escreva um pouco mais primeiro.');
      return;
    }

    setNoteActionLoading(kind);
    setNoteActionError(null);
    setNoteActionResult(null);

    const prompts: Record<typeof kind, { title: string; instruction: string }> = {
      summarize: {
        title: 'Resumo Estruturado',
        instruction:
          'Crie um resumo claro e objetivo desta nota em português (pt-BR) com um título "## Resumo" e 4 a 6 tópicos principais em bullet points (- ...).',
      },
      reorganize: {
        title: 'Versão Reorganizada',
        instruction:
          'Reorganize e melhore a clareza desta nota em português (pt-BR), usando subtítulos (## / ###), tópicos limpos e destaques em **negrito**, preservando todas as informações originais.',
      },
      flashcards: {
        title: 'Flashcards Gerados (SM-2)',
        instruction:
          'Crie de 5 a 8 flashcards de estudo de alta qualidade baseados nesta nota, em português (pt-BR). OBRIGATÓRIO: escreva EXATAMENTE uma linha por flashcard no formato "Pergunta :: Resposta" (com espaço antes e depois de ::), sem numeração nem marcação extra antes da pergunta, para que o motor de Revisão Espaçada do Zurea reconheça automaticamente.',
      },
      tasks: {
        title: 'Checklist de Tarefas',
        instruction:
          'Extraia todas as ações, pendências ou próximos passos desta nota como uma checklist em markdown usando exatamente "- [ ] Tarefa" (uma por linha), em português (pt-BR).',
      },
    };

    try {
      const cfg = prompts[kind];
      const reply = await callAiChat([
        {
          role: 'system',
          content:
            'Você é um assistente editorial em português do Brasil (pt-BR) integrado ao aplicativo de notas Zurea. Responda apenas com o conteúdo solicitado, limpo e pronto para inserir na nota.',
        },
        {
          role: 'user',
          content: `Título da nota: ${activeTarget.title}\n\nConteúdo:\n${plain.slice(0, 6000)}\n\nTarefa:\n${cfg.instruction}`,
        },
      ]);
      setNoteActionResult({ kind, title: cfg.title, markdown: reply });
    } catch (err) {
      setNoteActionError(err instanceof Error ? err.message : 'Erro ao executar ação de IA.');
    } finally {
      setNoteActionLoading(null);
    }
  };

  const insertResultIntoDoc = (position: 'top' | 'bottom') => {
    if (!activeTarget || !noteActionResult) return;
    const htmlChunk = aiMarkdownToHtml(noteActionResult.markdown);
    const nextContent =
      position === 'top'
        ? `${htmlChunk}<hr />${activeTarget.content}`
        : `${activeTarget.content}<hr />${htmlChunk}`;
    if (activeTarget.kind === 'document') {
      updateDocument(activeTarget.id, { content: nextContent });
    } else {
      updateEntity(activeTarget.id, { content: nextContent });
    }
    showToast(
      position === 'top'
        ? 'Inserido no topo da nota!'
        : noteActionResult.kind === 'flashcards'
          ? 'Flashcards inseridos! Já estão prontos em Revisão (Flashcards).'
          : 'Inserido no final da nota!'
    );
  };

  const handleInsertSuggestedLink = (targetDocId: string, targetTitle: string) => {
    if (!activeDoc) return;
    const safe = targetTitle
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const span = `<span data-wiki-link="" data-target-id="${targetDocId}" data-target-type="document" data-label="${safe}">[[${safe}]]</span>`;
    updateDocument(activeDoc.id, {
      content: `${activeDoc.content || ''}<p>🔗 Veja também: ${span}</p>`,
    });
    showToast(`Link [[${targetTitle}]] inserido na nota!`);
  };

  const handleInsertTag = (tag: string) => {
    if (!activeDoc) return;
    const cleanTag = tag.replace(/^#+/, '').trim();
    if (!cleanTag) return;
    updateDocument(activeDoc.id, {
      content: `${activeDoc.content || ''}<p>#${cleanTag}</p>`,
    });
    showToast(`Tag #${cleanTag} adicionada à nota!`);
  };

  const handleAiRefineOrganize = async () => {
    if (!activeDoc || aiOrgLoading) return;
    const plain = stripHtmlToPlainText(activeDoc.content || '');
    setAiOrgLoading(true);
    try {
      const reply = await callAiChat([
        {
          role: 'system',
          content:
            'Responda em JSON válido com o formato {"summary": "resumo em 1 frase", "tags": ["tag1", "tag2", "tag3"]}. Use palavras simples sem # nas tags, em português.',
        },
        {
          role: 'user',
          content: `Título: ${activeDoc.title}\nConteúdo:\n${plain.slice(0, 3500)}`,
        },
      ]);
      const match = reply.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { summary?: string; tags?: string[] };
        if (parsed.summary) setAiOrgSummary(parsed.summary);
        if (Array.isArray(parsed.tags)) {
          setAiExtraTags(
            parsed.tags
              .map((t) => String(t).replace(/^#+/, '').trim().toLowerCase())
              .filter(Boolean)
              .slice(0, 6)
          );
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar IA.');
    } finally {
      setAiOrgLoading(false);
    }
  };

  const mergedTags = Array.from(
    new Set([...(aiExtraTags ?? []), ...(localOrganize?.suggestedTags ?? [])])
  ).slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Assistente IA do Zurea"
        className="w-full max-w-md h-full border-l shadow-2xl flex flex-col overflow-hidden"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div
          className="px-4 pb-3.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            paddingTop: 'calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 14px)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ background: 'var(--accent)' }}
            >
              <Sparkles size={16} />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                Assistente IA Zurea
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {configured
                  ? `${AI_PROVIDER_PRESETS[aiConfig.provider].label} · ${aiConfig.model}`
                  : 'Modo offline · Configure uma IA para chat'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                setRoute({ page: 'settings' });
              }}
              title="Configurar provedor e chave de IA"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Settings size={15} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar assistente IA"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div
          className="grid grid-cols-3 gap-1 p-2 border-b shrink-0 text-[12px]"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
        >
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'chat'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Bot size={13} /> Chat
          </button>
          <button
            type="button"
            onClick={() => setTab('note')}
            className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'note'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Wand2 size={13} /> Nota Atual
          </button>
          <button
            type="button"
            onClick={() => setTab('organize')}
            className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'organize'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Link2 size={13} /> Organizar
          </button>
        </div>

        {feedbackToast && (
          <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
            {feedbackToast}
          </div>
        )}

        {/* ==================== TAB 1: CHAT WITH NOTES (RAG) ==================== */}
        {tab === 'chat' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {!configured && (
                <div
                  className="p-3.5 rounded-xl border text-[12.5px] space-y-2"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 6%, var(--bg-canvas))',
                    borderColor: 'color-mix(in srgb, var(--accent) 30%, var(--border-subtle))',
                  }}
                >
                  <div className="font-semibold text-[var(--text-primary)]">
                    Configure seu provedor de IA (grátis com Gemini, Groq ou Ollama local)
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    Sua chave fica salva <strong>somente neste dispositivo</strong> e notas seladas no Cofre nunca são enviadas.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setRoute({ page: 'settings' });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Settings size={13} /> Abrir Configurações → Inteligência IA
                  </button>
                </div>
              )}

              {messages.length === 0 && (
                <div className="py-6 text-center space-y-3">
                  <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Pergunte qualquer coisa sobre suas notas
                  </div>
                  <p className="text-[12px] text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                    O Zurea busca automaticamente as notas relevantes no seu workspace e responde citando as fontes.
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                    {[
                      'Resuma minhas principais notas recentes',
                      'Quais tarefas ou pendências tenho anotadas?',
                      'Crie um plano de revisão com base nas minhas notas',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => setChatInput(prompt)}
                        className="px-2.5 py-1.5 rounded-xl border text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1.5 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'text-white'
                        : m.error
                          ? 'bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400'
                          : 'border text-[var(--text-primary)]'
                    }`}
                    style={
                      m.role === 'user'
                        ? { background: 'var(--accent)' }
                        : !m.error
                          ? { background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }
                          : undefined
                    }
                  >
                    {m.content}
                  </div>
                  {m.sources && m.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1 max-w-[92%]">
                      {m.sources.map((src) => (
                        <button
                          key={src.documentId}
                          type="button"
                          onClick={() => {
                            setRoute({ page: 'document', id: src.documentId });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
                        >
                          <FileText size={10} /> {src.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
                  <Loader2 size={14} className="animate-spin" style={{ color: 'var(--accent)' }} />
                  Consultando suas notas...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 border-t flex items-center gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Pergunte sobre suas notas..."
                className="flex-1 px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="p-2.5 rounded-xl text-white disabled:opacity-50 cursor-pointer shrink-0"
                style={{ background: 'var(--accent)' }}
                aria-label="Enviar pergunta"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        )}

        {/* ==================== TAB 2: CURRENT NOTE ACTIONS ==================== */}
        {tab === 'note' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!activeTarget ? (
              <div
                className="p-5 rounded-2xl border text-center space-y-2 text-[12.5px] text-[var(--text-secondary)]"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
              >
                <FileText size={24} className="mx-auto text-[var(--text-muted)]" />
                <div className="font-semibold text-[var(--text-primary)]">
                  Abra uma nota para usar as ações de IA
                </div>
                <p>
                  Com uma nota aberta, você pode resumir, reorganizar o texto, gerar flashcards SM-2 automaticamente ou extrair uma checklist de tarefas.
                </p>
              </div>
            ) : (
              <>
                <div className="text-[12px] text-[var(--text-muted)]">
                  Nota ativa:{' '}
                  <strong className="text-[var(--text-primary)]">{activeTarget.title}</strong>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(noteActionLoading)}
                    onClick={() => void runNoteAction('summarize')}
                    className="p-3 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                  >
                    <Sparkles size={15} style={{ color: 'var(--accent)' }} />
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Resumir nota
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Pontos-chave em tópicos
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(noteActionLoading)}
                    onClick={() => void runNoteAction('reorganize')}
                    className="p-3 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                  >
                    <Wand2 size={15} style={{ color: 'var(--accent)' }} />
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Reorganizar
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Melhorar clareza e estrutura
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(noteActionLoading)}
                    onClick={() => void runNoteAction('flashcards')}
                    className="p-3 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                  >
                    <Brain size={15} style={{ color: 'var(--accent)' }} />
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Gerar Flashcards
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Formato :: pronto p/ Revisão
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(noteActionLoading)}
                    onClick={() => void runNoteAction('tasks')}
                    className="p-3 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
                  >
                    <CheckSquare size={15} style={{ color: 'var(--accent)' }} />
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Extrair Tarefas
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Checklist acionável
                    </div>
                  </button>
                </div>

                {noteActionLoading && (
                  <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
                    <Loader2 size={15} className="animate-spin" style={{ color: 'var(--accent)' }} />
                    Processando nota com IA...
                  </div>
                )}

                {noteActionError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-[12.5px] text-red-600 dark:text-red-400">
                    {noteActionError}
                  </div>
                )}

                {noteActionResult && (
                  <div
                    className="p-3.5 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                        {noteActionResult.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(noteActionResult.markdown);
                          setCopiedResult(true);
                          window.setTimeout(() => setCopiedResult(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedResult ? <Check size={12} /> : <Copy size={12} />}
                        {copiedResult ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <div className="text-[12.5px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                      {noteActionResult.markdown}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => insertResultIntoDoc('bottom')}
                        className="flex-1 py-2 px-3 rounded-xl text-[12px] font-semibold text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Inserir no final da nota
                      </button>
                      <button
                        type="button"
                        onClick={() => insertResultIntoDoc('top')}
                        className="py-2 px-3 rounded-xl border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Inserir no topo
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 3: AUTO-ORGANIZE ==================== */}
        {tab === 'organize' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!activeDoc || !localOrganize ? (
              <div
                className="p-5 rounded-2xl border text-center space-y-2 text-[12.5px] text-[var(--text-secondary)]"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
              >
                <Link2 size={24} className="mx-auto text-[var(--text-muted)]" />
                <div className="font-semibold text-[var(--text-primary)]">
                  Abra uma nota para organizar automaticamente
                </div>
                <p>
                  O Zurea sugere tags, links <code>[[...]]</code> e o melhor espaço destino — funciona inclusive 100% offline.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] text-[var(--text-muted)] truncate">
                    Analisando:{' '}
                    <strong className="text-[var(--text-primary)]">{activeDoc.title}</strong>
                  </div>
                  {configured && (
                    <button
                      type="button"
                      disabled={aiOrgLoading}
                      onClick={() => void handleAiRefineOrganize()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer shrink-0 disabled:opacity-60"
                      style={{ background: 'var(--accent)' }}
                    >
                      {aiOrgLoading ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      Refinar com IA
                    </button>
                  )}
                </div>

                {aiOrgSummary && (
                  <div
                    className="p-3 rounded-xl border text-[12px] text-[var(--text-primary)]"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Resumo em 1 frase
                    </div>
                    {aiOrgSummary}
                  </div>
                )}

                {/* Suggested Space */}
                {localOrganize.suggestedSpace && (
                  <div
                    className="p-3.5 rounded-xl border space-y-2"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                      <FolderInput size={12} /> Espaço recomendado
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                          {localOrganize.suggestedSpace.spaceName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {localOrganize.suggestedSpace.reason}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          moveDocument(
                            activeDoc.id,
                            localOrganize.suggestedSpace!.spaceId,
                            null
                          );
                          showToast(`Movida para "${localOrganize.suggestedSpace!.spaceName}"!`);
                        }}
                        className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer shrink-0"
                        style={{ background: 'var(--accent)' }}
                      >
                        Mover
                      </button>
                    </div>
                  </div>
                )}

                {/* Suggested [[WikiLinks]] */}
                <div className="space-y-2">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                    <Link2 size={12} /> Links sugeridos ({localOrganize.suggestedLinks.length})
                  </div>
                  {localOrganize.suggestedLinks.length === 0 ? (
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Nenhuma nova sugestão de link para esta nota.
                    </div>
                  ) : (
                    localOrganize.suggestedLinks.map((sug) => (
                      <div
                        key={sug.targetDocId}
                        className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
                            [[{sug.targetTitle}]]
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {sug.reason}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleInsertSuggestedLink(sug.targetDocId, sug.targetTitle)
                          }
                          className="px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          + Conectar
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Suggested Tags */}
                <div className="space-y-2">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                    <Hash size={12} /> Tags sugeridas ({mergedTags.length})
                  </div>
                  {mergedTags.length === 0 ? (
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Escreva um pouco mais ou clique em "Refinar com IA" para gerar sugestões de tags.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {mergedTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleInsertTag(tag)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
                        >
                          <span>#{tag}</span>
                          <span className="text-[10px] text-[var(--text-muted)]">+</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
