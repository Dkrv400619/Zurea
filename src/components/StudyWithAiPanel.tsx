import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FilePlus2,
  GraduationCap,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  RotateCcw,
  Search,
  ShieldOff,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import { DocumentItem, Space } from '../types/workspace';
import { isAiBlockedForDocument, richAiMarkdownToHtml } from '../core/ai/aiService';
import {
  AiFlashcardItem,
  AiQuizQuestion,
  flashcardsToAnkiCsv,
  flashcardsToZureaHtml,
  generateFlashcardsWithAi,
  generateQuizWithAi,
  streamFeynmanExplanation,
  streamMultiNoteSynthesis,
} from '../core/ai/studyAiService';
import { sanitizeFileName } from '../core/export/markdownSerializer';

type StudySubTab = 'flashcards' | 'quiz' | 'feynman' | 'synthesis';

interface StudyWithAiPanelProps {
  activeDoc: DocumentItem | null;
  allDocuments: DocumentItem[];
  spaces: Space[];
  configured: boolean;
  onUpdateDocument: (id: string, patch: { content: string }) => void;
  onCreateMasterDocument: (spaceId: string | null, title: string, htmlContent: string) => void;
  onToast: (msg: string) => void;
}

export const StudyWithAiPanel: React.FC<StudyWithAiPanelProps> = ({
  activeDoc,
  allDocuments,
  spaces,
  configured,
  onUpdateDocument,
  onCreateMasterDocument,
  onToast,
}) => {
  const [mode, setMode] = useState<StudySubTab>('flashcards');
  const [error, setError] = useState<string | null>(null);

  // 1. Flashcards state
  const [fcLoading, setFcLoading] = useState(false);
  const [cards, setCards] = useState<AiFlashcardItem[]>([]);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});

  // 2. Quiz state
  const [quizLoading, setQuizLoading] = useState(false);
  const [questions, setQuestions] = useState<AiQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // 3. Feynman state
  const [feynmanPassage, setFeynmanPassage] = useState('');
  const [feynmanText, setFeynmanText] = useState('');
  const [feynmanStreaming, setFeynmanStreaming] = useState(false);

  // 4. Multi-note Synthesis state
  const [synthQuery, setSynthQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activeDoc && !isAiBlockedForDocument(activeDoc, spaces) ? [activeDoc.id] : []
  );
  const [synthGoal, setSynthGoal] = useState('');
  const [synthText, setSynthText] = useState('');
  const [synthStreaming, setSynthStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const activeDocBlocked = activeDoc ? isAiBlockedForDocument(activeDoc, spaces) : false;

  const eligibleSynthesisDocs = useMemo(() => {
    const q = synthQuery.trim().toLowerCase();
    return allDocuments
      .filter(
        (d) =>
          d &&
          !d.deletedAt &&
          !d.isTutorial &&
          !isAiBlockedForDocument(d, spaces) &&
          (!q || (d.title || '').toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [allDocuments, spaces, synthQuery]);

  const stopStream = () => {
    abortRef.current?.abort();
    setFeynmanStreaming(false);
    setSynthStreaming(false);
  };

  const handleGenerateFlashcards = async () => {
    if (!activeDoc || fcLoading || activeDocBlocked) return;
    setFcLoading(true);
    setError(null);
    setFlippedMap({});
    try {
      const res = await generateFlashcardsWithAi(activeDoc, spaces, 6);
      setCards(res);
      if (res.length === 0) onToast('Nenhum flashcard pôde ser extraído desta nota.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar flashcards.');
    } finally {
      setFcLoading(false);
    }
  };

  const handleDownloadAnkiCsv = () => {
    if (cards.length === 0) return;
    const csv = flashcardsToAnkiCsv(cards, sanitizeFileName(activeDoc?.title || 'zurea', 'zurea'));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFileName(activeDoc?.title || 'flashcards', 'flashcards')}-anki.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    onToast('CSV compatível com Anki baixado!');
  };

  const handleSaveFlashcardsToDoc = () => {
    if (!activeDoc || cards.length === 0) return;
    const html = flashcardsToZureaHtml(cards);
    onUpdateDocument(activeDoc.id, { content: `${activeDoc.content || ''}${html}` });
    onToast(`${cards.length} flashcards salvos! Já aparecem na aba Revisão (SM-2).`);
  };

  const handleGenerateQuiz = async () => {
    if (!activeDoc || quizLoading || activeDocBlocked) return;
    setQuizLoading(true);
    setError(null);
    setAnswers({});
    try {
      const res = await generateQuizWithAi(activeDoc, spaces, 5);
      setQuestions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar quiz.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleRunFeynman = async () => {
    if (!activeDoc || feynmanStreaming || activeDocBlocked) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setFeynmanStreaming(true);
    setFeynmanText('');
    setError(null);
    try {
      const final = await streamFeynmanExplanation({
        doc: activeDoc,
        spaces,
        focusPassage: feynmanPassage,
        signal: ctrl.signal,
        onChunk: (_d, acc) => setFeynmanText(acc),
      });
      setFeynmanText(final);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Erro ao gerar explicação Feynman.');
      }
    } finally {
      setFeynmanStreaming(false);
    }
  };

  const handleRunSynthesis = async () => {
    const docsToMerge = allDocuments.filter((d) => selectedIds.includes(d.id));
    if (docsToMerge.length < 2 || synthStreaming) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setSynthStreaming(true);
    setSynthText('');
    setError(null);
    try {
      const final = await streamMultiNoteSynthesis({
        docs: docsToMerge,
        spaces,
        topicGoal: synthGoal,
        signal: ctrl.signal,
        onChunk: (_d, acc) => setSynthText(acc),
      });
      setSynthText(final);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Erro ao sintetizar notas.');
      }
    } finally {
      setSynthStreaming(false);
    }
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;

  const subTabs: Array<{ id: StudySubTab; label: string; icon: React.ReactNode }> = [
    { id: 'flashcards', label: 'Flashcards', icon: <BookOpen size={12} /> },
    { id: 'quiz', label: 'Quiz', icon: <HelpCircle size={12} /> },
    { id: 'feynman', label: 'Feynman', icon: <Lightbulb size={12} /> },
    { id: 'synthesis', label: 'Nota-Mestre', icon: <Layers size={12} /> },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
      {/* Sub-mode switcher */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl"
        style={{ background: 'var(--bg-subtle)' }}
      >
        {subTabs.map((t) => {
          const active = mode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id);
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-[12px] text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Privacy block notice for single-note study modes */}
      {mode !== 'synthesis' && activeDocBlocked && (
        <div
          className="p-4 rounded-2xl border space-y-1.5 text-[12.5px]"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 font-semibold text-red-500">
            <ShieldOff size={15} />
            <span>IA desativada por privacidade nesta nota</span>
          </div>
          <p className="text-[var(--text-secondary)]">
            Notas protegidas no Cofre ou marcadas com <strong>Desativar IA</strong> não podem ser enviadas para estudo com IA.
          </p>
        </div>
      )}

      {/* ==================== 1. FLASHCARDS ==================== */}
      {mode === 'flashcards' && !activeDocBlocked && (
        <div className="space-y-3">
          {!activeDoc ? (
            <div className="p-4 rounded-xl border text-center text-[12.5px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}>
              Abra uma nota para gerar flashcards estruturados.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] text-[var(--text-muted)] truncate">
                  Nota: <strong className="text-[var(--text-primary)]">{activeDoc.title}</strong>
                </div>
                <button
                  type="button"
                  disabled={!configured || fcLoading}
                  onClick={() => void handleGenerateFlashcards()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
                  style={{ background: 'var(--accent)' }}
                >
                  {fcLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  Gerar Flashcards
                </button>
              </div>

              {cards.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveFlashcardsToDoc}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Check size={13} /> Salvar na nota (SM-2)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAnkiCsv}
                      className="inline-flex items-center gap-1.5 py-2 px-3 rounded-xl border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
                    >
                      <Download size={13} /> CSV / Anki
                    </button>
                  </div>

                  <div className="space-y-2">
                    {cards.map((c, idx) => {
                      const flipped = Boolean(flippedMap[idx]);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setFlippedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="w-full text-left p-3 rounded-xl border transition-colors cursor-pointer hover:border-[var(--accent)]"
                          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-1">
                            <span>{flipped ? 'Verso (Resposta)' : `Frente #${idx + 1}`}</span>
                            <span style={{ color: 'var(--accent)' }}>
                              {flipped ? 'Ver pergunta' : 'Virar cartão'}
                            </span>
                          </div>
                          <div className="text-[12.5px] text-[var(--text-primary)] leading-relaxed">
                            {flipped ? c.back : c.front}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== 2. INTERACTIVE QUIZ ==================== */}
      {mode === 'quiz' && !activeDocBlocked && (
        <div className="space-y-3">
          {!activeDoc ? (
            <div className="p-4 rounded-xl border text-center text-[12.5px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}>
              Abra uma nota para gerar um quiz comentado interativo.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] text-[var(--text-muted)] truncate">
                  Questões baseadas em <strong className="text-[var(--text-primary)]">{activeDoc.title}</strong>
                </div>
                <button
                  type="button"
                  disabled={!configured || quizLoading}
                  onClick={() => void handleGenerateQuiz()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
                  style={{ background: 'var(--accent)' }}
                >
                  {quizLoading ? <Loader2 size={13} className="animate-spin" /> : <GraduationCap size={13} />}
                  Gerar Quiz
                </button>
              </div>

              {questions.length > 0 && (
                <>
                  {answeredCount === questions.length && (
                    <div
                      className="p-3 rounded-xl border flex items-center justify-between gap-2"
                      style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
                    >
                      <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                        Resultado: {correctCount} / {questions.length} acertos (
                        {Math.round((correctCount / questions.length) * 100)}%)
                      </div>
                      <button
                        type="button"
                        onClick={() => setAnswers({})}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-canvas)] text-[11.5px] font-semibold text-[var(--text-primary)] cursor-pointer"
                      >
                        <RotateCcw size={12} /> Refazer
                      </button>
                    </div>
                  )}

                  <div className="space-y-3">
                    {questions.map((q, qIdx) => {
                      const chosen = answers[q.id];
                      const answered = chosen !== undefined;
                      return (
                        <div
                          key={q.id}
                          className="p-3.5 rounded-xl border space-y-2.5"
                          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                              Questão {qIdx + 1} · {q.type === 'true_false' ? 'V ou F' : 'Múltipla escolha'}
                            </span>
                          </div>
                          <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                            {q.question}
                          </div>
                          <div className="space-y-1.5">
                            {q.options.map((opt, oIdx) => {
                              const isCorrect = oIdx === q.correctIndex;
                              const isChosen = chosen === oIdx;
                              let borderCol = 'var(--border-subtle)';
                              let bg = 'var(--bg-elevated)';
                              if (answered && isCorrect) {
                                borderCol = '#10b981';
                                bg = 'rgba(16, 185, 129, 0.12)';
                              } else if (answered && isChosen && !isCorrect) {
                                borderCol = '#ef4444';
                                bg = 'rgba(239, 68, 68, 0.12)';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  disabled={answered}
                                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                                  className="w-full px-3 py-2 rounded-xl border text-left text-[12.5px] flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default transition-colors"
                                  style={{ borderColor: borderCol, background: bg }}
                                >
                                  <span className="text-[var(--text-primary)]">{opt}</span>
                                  {answered && isCorrect && (
                                    <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                                  )}
                                  {answered && isChosen && !isCorrect && (
                                    <XCircle size={15} className="text-red-500 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <div
                              className="p-2.5 rounded-lg text-[12px] text-[var(--text-secondary)] border"
                              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                            >
                              <strong className="text-[var(--text-primary)]">Gabarito comentado: </strong>
                              {q.explanation}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== 3. FEYNMAN TECHNIQUE ==================== */}
      {mode === 'feynman' && !activeDocBlocked && (
        <div className="space-y-3">
          {!activeDoc ? (
            <div className="p-4 rounded-xl border text-center text-[12.5px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}>
              Abra uma nota para explicar com a Técnica Feynman.
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                  Trecho específico (opcional — vazio explica a nota inteira)
                </label>
                <textarea
                  rows={2}
                  value={feynmanPassage}
                  onChange={(e) => setFeynmanPassage(e.target.value)}
                  placeholder="Cole aqui um conceito difícil da nota ou deixe em branco..."
                  className="w-full px-3 py-2 rounded-xl border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)] resize-none"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!configured || feynmanStreaming}
                  onClick={() => void handleRunFeynman()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)' }}
                >
                  {feynmanStreaming ? <Loader2 size={13} className="animate-spin" /> : <Lightbulb size={13} />}
                  Explicar (Técnica Feynman)
                </button>
                {feynmanStreaming && (
                  <button
                    type="button"
                    onClick={stopStream}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[12px] font-semibold bg-red-500/15 text-red-500 cursor-pointer"
                  >
                    <Square size={11} fill="currentColor" /> Parar
                  </button>
                )}
              </div>

              {feynmanText && (
                <div
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--text-primary)] leading-relaxed m-0">
                    {feynmanText}
                  </pre>
                  {!feynmanStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDocument(activeDoc.id, {
                          content: `${activeDoc.content || ''}<hr />${richAiMarkdownToHtml(feynmanText)}`,
                        });
                        onToast('Explicação Feynman inserida no final da nota!');
                      }}
                      className="w-full py-2 rounded-xl text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      Inserir explicação na nota
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== 4. MULTI-NOTE MASTER SYNTHESIS ==================== */}
      {mode === 'synthesis' && (
        <div className="space-y-3">
          <div className="text-[12px] text-[var(--text-secondary)]">
            Selecione <strong>2 ou mais notas</strong> para consolidar em uma <strong>Nota-Mestre</strong> sem redundâncias (usa modelo <code>Pro</code>).
          </div>

          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <Search size={13} className="text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={synthQuery}
              onChange={(e) => setSynthQuery(e.target.value)}
              placeholder="Filtrar notas desbloqueadas..."
              className="flex-1 bg-transparent outline-none text-[12.5px] text-[var(--text-primary)]"
            />
            <span className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
              {selectedIds.length} sel.
            </span>
          </div>

          <div
            className="max-h-44 overflow-y-auto rounded-xl border divide-y"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {eligibleSynthesisDocs.map((d) => {
              const checked = selectedIds.includes(d.id);
              return (
                <label
                  key={d.id}
                  className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                      )
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span className="shrink-0">{d.icon || '📄'}</span>
                  <span className="truncate flex-1">{d.title || 'Sem título'}</span>
                </label>
              );
            })}
          </div>

          <input
            type="text"
            value={synthGoal}
            onChange={(e) => setSynthGoal(e.target.value)}
            placeholder="Objetivo da síntese (opcional, ex.: guia de revisão para prova)"
            className="w-full px-3 py-2 rounded-xl border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-strong)' }}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!configured || selectedIds.length < 2 || synthStreaming}
              onClick={() => void handleRunSynthesis()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[12px] font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent)' }}
            >
              {synthStreaming ? <Loader2 size={13} className="animate-spin" /> : <Layers size={13} />}
              Sintetizar {selectedIds.length} notas (Pro)
            </button>
            {synthStreaming && (
              <button
                type="button"
                onClick={stopStream}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[12px] font-semibold bg-red-500/15 text-red-500 cursor-pointer"
              >
                <Square size={11} fill="currentColor" /> Parar
              </button>
            )}
          </div>

          {synthText && (
            <div
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--text-primary)] leading-relaxed m-0 max-h-72 overflow-y-auto">
                {synthText}
              </pre>
              {!synthStreaming && (
                <button
                  type="button"
                  onClick={() => {
                    const firstH1 = synthText.match(/^#\s+(.+)$/m)?.[1]?.trim();
                    const title = firstH1 || `Nota-Mestre (${selectedIds.length} notas)`;
                    onCreateMasterDocument(
                      activeDoc?.spaceId ?? null,
                      title,
                      richAiMarkdownToHtml(synthText)
                    );
                    onToast(`Nota-Mestre "${title}" criada!`);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <FilePlus2 size={14} /> Criar Nota-Mestre no Workspace
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
