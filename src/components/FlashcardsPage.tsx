import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Flame,
  HelpCircle,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import {
  computeNextFlashcardSchedule,
  computeStudyStreak,
  ExtractedFlashcard,
  extractFlashcardsFromWorkspace,
  FlashcardRating,
  getLocalDateKey,
  previewRatingIntervals,
} from '../core/study/flashcardsEngine';

const DAILY_GOAL_DEFAULT = 20;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const FlashcardsPage: React.FC = () => {
  const { state, setRoute, updateSettings, updateDocument, createDocument, createSpace } =
    useWorkspace();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');
  const [includeAllToggles, setIncludeAllToggles] = useState<boolean>(true);
  const [includeTutorials, setIncludeTutorials] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);

  // Study session state
  const [sessionQueue, setSessionQueue] = useState<ExtractedFlashcard[] | null>(null);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionCompletedCount, setSessionCompletedCount] = useState(0);

  // Quick add card modal
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickFront, setQuickFront] = useState('');
  const [quickBack, setQuickBack] = useState('');
  const [quickDocId, setQuickDocId] = useState<string>('__new__');

  const todayKey = getLocalDateKey();
  const schedules = state?.settings?.flashcardSchedules ?? {};
  const studyStats = state?.settings?.flashcardStats;
  const dailyGoal = studyStats?.dailyGoal ?? DAILY_GOAL_DEFAULT;
  const reviewedToday = studyStats?.dailyReviewed?.[todayKey] ?? 0;
  const streak = useMemo(
    () => computeStudyStreak(studyStats?.dailyReviewed, todayKey),
    [studyStats?.dailyReviewed, todayKey]
  );

  const allCards = useMemo(() => {
    if (!state) return [];
    return extractFlashcardsFromWorkspace(state.documents, state.spaces, {
      includeAllToggles,
      includeTutorials,
      isVaultUnlocked,
      schedules,
      todayKey,
    });
  }, [state, includeAllToggles, includeTutorials, isVaultUnlocked, schedules, todayKey]);

  const filteredCards = useMemo(() => {
    if (selectedSpaceId === 'all') return allCards;
    return allCards.filter((c) => (c.spaceId || '__none__') === selectedSpaceId);
  }, [allCards, selectedSpaceId]);

  const dueCards = useMemo(
    () => filteredCards.filter((c) => c.status === 'due' || c.status === 'new'),
    [filteredCards]
  );
  const newCount = useMemo(
    () => filteredCards.filter((c) => c.status === 'new').length,
    [filteredCards]
  );
  const dueOnlyCount = useMemo(
    () => filteredCards.filter((c) => c.status === 'due').length,
    [filteredCards]
  );
  const learnedCount = useMemo(
    () => filteredCards.filter((c) => c.status === 'learned').length,
    [filteredCards]
  );

  const availableSpaces = useMemo(() => {
    if (!state) return [];
    const map = new Map<string, { id: string; name: string; count: number; due: number }>();
    for (const c of allCards) {
      const key = c.spaceId || '__none__';
      const prev = map.get(key) || { id: key, name: c.spaceName, count: 0, due: 0 };
      prev.count += 1;
      if (c.status === 'due' || c.status === 'new') prev.due += 1;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.due - a.due || b.count - a.count);
  }, [state, allCards]);

  const startSession = useCallback(
    (cards: ExtractedFlashcard[]) => {
      if (cards.length === 0) return;
      // Order: due first, then new, then learned
      const ordered = [...cards].sort((a, b) => {
        const rank = { due: 0, new: 1, learned: 2 };
        return rank[a.status] - rank[b.status];
      });
      setSessionQueue(ordered);
      setSessionIndex(0);
      setRevealed(false);
      setSessionCompletedCount(0);
    },
    []
  );

  const currentCard = sessionQueue && sessionIndex < sessionQueue.length ? sessionQueue[sessionIndex] : null;

  const ratingPreviews = useMemo(() => {
    if (!currentCard) return null;
    return previewRatingIntervals(currentCard.id, schedules[currentCard.id] ?? null);
  }, [currentCard, schedules]);

  const handleRate = useCallback(
    (rating: FlashcardRating) => {
      if (!currentCard || !sessionQueue) return;
      const nextSchedule = computeNextFlashcardSchedule(
        currentCard.id,
        schedules[currentCard.id] ?? null,
        rating
      );

      const nextSchedules = {
        ...schedules,
        [currentCard.id]: nextSchedule,
      };
      const prevDaily = studyStats?.dailyReviewed ?? {};
      const nextDailyReviewed = {
        ...prevDaily,
        [todayKey]: (prevDaily[todayKey] ?? 0) + 1,
      };

      updateSettings({
        flashcardSchedules: nextSchedules,
        flashcardStats: {
          dailyReviewed: nextDailyReviewed,
          dailyGoal,
          updatedAt: Date.now(),
        },
      });

      setSessionCompletedCount((n) => n + 1);
      setRevealed(false);

      if (rating === 'again') {
        // Re-queue card at the end of current session so user practices it again right away
        setSessionQueue((prev) => {
          if (!prev) return prev;
          const updatedCard: ExtractedFlashcard = {
            ...currentCard,
            schedule: nextSchedule,
            status: 'due',
          };
          return [...prev, updatedCard];
        });
      }

      setSessionIndex((idx) => idx + 1);
    },
    [currentCard, sessionQueue, schedules, studyStats?.dailyReviewed, todayKey, dailyGoal, updateSettings]
  );

  // Keyboard shortcuts during study session (Space/Enter to reveal, 1-4 to rate, Esc to exit)
  useEffect(() => {
    if (!sessionQueue) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setSessionQueue(null);
        return;
      }
      if (!currentCard) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
        return;
      }
      if (revealed) {
        if (e.key === '1') handleRate('again');
        else if (e.key === '2') handleRate('hard');
        else if (e.key === '3') handleRate('good');
        else if (e.key === '4') handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sessionQueue, currentCard, revealed, handleRate]);

  const handleQuickCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    const f = quickFront.trim();
    const b = quickBack.trim();
    if (!f || !b) return;

    const cardParagraph = `<p>${escapeHtml(f)} :: ${escapeHtml(b)}</p>`;

    if (quickDocId !== '__new__') {
      const targetDoc = state.documents.find((d) => d.id === quickDocId && !d.deletedAt);
      if (targetDoc) {
        updateDocument(targetDoc.id, {
          content: `${targetDoc.content || ''}${cardParagraph}`,
        });
      }
    } else {
      // Find or create a dedicated Flashcards doc
      const existingDeckDoc = state.documents.find(
        (d) => !d.deletedAt && !d.isTutorial && d.title.toLowerCase() === 'meus flashcards'
      );
      if (existingDeckDoc) {
        updateDocument(existingDeckDoc.id, {
          content: `${existingDeckDoc.content || ''}${cardParagraph}`,
        });
      } else {
        const targetSpace =
          (selectedSpaceId !== 'all' && selectedSpaceId !== '__none__'
            ? state.spaces.find((s) => s.id === selectedSpaceId)
            : state.spaces.find((s) => !s.isTutorial)) ||
          createSpace('Estudos', '🎓', '#6366F1');
        const created = createDocument(targetSpace.id, 'Meus Flashcards', '🧠');
        updateDocument(created.id, {
          content: `<h2>Baralho de Revisão (#flashcard)</h2>${cardParagraph}`,
        });
      }
    }

    setQuickFront('');
    setQuickBack('');
    setQuickAddOpen(false);
  };

  if (!state) return null;

  const selectableDocs = state.documents.filter((d) => !d.deletedAt && !d.isTutorial);
  const goalPct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));

  // ==================== STUDY SESSION VIEW ====================
  if (sessionQueue) {
    const isFinished = !currentCard;
    const progressPct = Math.min(
      100,
      Math.round((Math.min(sessionIndex, sessionQueue.length) / Math.max(1, sessionQueue.length)) * 100)
    );

    return (
      <div className="h-full flex flex-col bg-[var(--bg-canvas)] overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 flex-1 flex flex-col gap-5 pb-24">
          {/* Session Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSessionQueue(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <X size={14} /> Encerrar sessão
            </button>
            <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">
              {Math.min(sessionIndex + 1, sessionQueue.length)} / {sessionQueue.length}
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
            />
          </div>

          {isFinished ? (
            <div
              className="my-auto p-6 sm:p-8 rounded-2xl border text-center space-y-4"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={30} />
              </div>
              <div className="space-y-1">
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  Sessão concluída!
                </h2>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  Você revisou <strong>{sessionCompletedCount}</strong> cartão(ões) nesta sessão.
                  Total hoje: <strong>{reviewedToday}</strong> · Sequência:{' '}
                  <strong>{streak} dia(s)</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSessionQueue(null)}
                  className="px-5 py-2.5 rounded-xl text-[13.5px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  Voltar ao painel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center gap-4">
              <div
                className="rounded-2xl border p-5 sm:p-7 space-y-5 shadow-sm"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {/* Origin metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {currentCard.spaceName}
                    </span>
                    <span className="truncate">{currentCard.documentTitle}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionQueue(null);
                      setRoute({ page: 'document', id: currentCard.documentId });
                    }}
                    className="inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                    style={{ color: 'var(--accent)' }}
                  >
                    Abrir nota <ExternalLink size={11} />
                  </button>
                </div>

                {/* Front (Question) */}
                <div className="py-4 text-center space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {currentCard.sourceKind === 'cloze'
                      ? 'Complete a lacuna'
                      : currentCard.sourceKind === 'toggle'
                        ? 'Bloco Toggle'
                        : 'Pergunta'}
                  </div>
                  <div className="text-[18px] sm:text-[21px] font-semibold text-[var(--text-primary)] leading-snug whitespace-pre-wrap">
                    {currentCard.front}
                  </div>
                </div>

                {/* Back (Answer) */}
                {revealed ? (
                  <div
                    className="pt-5 border-t space-y-2 text-center"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Resposta
                    </div>
                    <div className="text-[15.5px] sm:text-[16.5px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                      {currentCard.back}
                    </div>
                  </div>
                ) : (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="w-full py-3 rounded-xl text-[14px] font-semibold text-white cursor-pointer transition-opacity hover:opacity-90"
                      style={{ background: 'var(--accent)' }}
                    >
                      Mostrar resposta (Espaço)
                    </button>
                  </div>
                )}
              </div>

              {/* SM-2 Rating Controls */}
              {revealed && ratingPreviews && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleRate('again')}
                    className="p-3 rounded-xl border text-center hover:bg-red-500/10 transition-colors cursor-pointer"
                    style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}
                  >
                    <div className="text-[13px] font-bold text-red-600 dark:text-red-400">
                      1 · Errei
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {ratingPreviews.again}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate('hard')}
                    className="p-3 rounded-xl border text-center hover:bg-amber-500/10 transition-colors cursor-pointer"
                    style={{ borderColor: 'rgba(245, 158, 11, 0.35)' }}
                  >
                    <div className="text-[13px] font-bold text-amber-600 dark:text-amber-400">
                      2 · Difícil
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {ratingPreviews.hard}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate('good')}
                    className="p-3 rounded-xl border text-center hover:bg-emerald-500/10 transition-colors cursor-pointer"
                    style={{ borderColor: 'rgba(16, 185, 129, 0.4)' }}
                  >
                    <div className="text-[13px] font-bold text-emerald-600 dark:text-emerald-400">
                      3 · Bom
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {ratingPreviews.good}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate('easy')}
                    className="p-3 rounded-xl border text-center hover:bg-sky-500/10 transition-colors cursor-pointer"
                    style={{ borderColor: 'rgba(14, 165, 233, 0.4)' }}
                  >
                    <div className="text-[13px] font-bold text-sky-600 dark:text-sky-400">
                      4 · Fácil
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {ratingPreviews.easy}
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== DECK OVERVIEW ====================
  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 md:px-10 py-6 sm:py-8 space-y-6 pb-24">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Brain size={22} style={{ color: 'var(--accent)' }} />
              <h1 className="text-[22px] font-bold text-[var(--text-primary)] tracking-tight">
                Revisão Espaçada (Flashcards)
              </h1>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Suas notas viram flashcards automaticamente com algoritmo SM-2, 100% offline e sincronizado.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <HelpCircle size={14} /> Como criar
            </button>
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Plus size={14} /> Novo Flashcard
            </button>
          </div>
        </div>

        {/* How-to collapsible guide */}
        {showGuide && (
          <div
            className="p-4 rounded-2xl border space-y-2.5 text-[12.5px]"
            style={{
              background: 'color-mix(in srgb, var(--accent) 6%, var(--bg-elevated))',
              borderColor: 'color-mix(in srgb, var(--accent) 30%, var(--border-subtle))',
            }}
          >
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Sparkles size={14} style={{ color: 'var(--accent)' }} />3 formas de criar flashcards direto em qualquer nota:
            </div>
            <ul className="space-y-1.5 text-[var(--text-secondary)] list-disc pl-5">
              <li>
                <strong>Pergunta e resposta em linha:</strong> escreva{' '}
                <code className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                  Qual a capital do Brasil? :: Brasília
                </code>{' '}
                (com espaço antes e depois de <code>::</code>).
              </li>
              <li>
                <strong>Lacuna (Cloze):</strong> envolva o termo com chaves duplas:{' '}
                <code className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                  O prazo de apelação no CPC é de {'{{15 dias úteis}}'}.
                </code>
              </li>
              <li>
                <strong>Blocos Toggle:</strong> qualquer bloco recolhível (<code>/toggle</code>) vira flashcard automaticamente (título = frente, conteúdo = verso).
              </li>
            </ul>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium">Para revisar hoje</div>
            <div className="text-[24px] font-bold mt-1" style={{ color: 'var(--accent)' }}>
              {dueCards.length}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {dueOnlyCount} vencido(s) · {newCount} novo(s)
            </div>
          </div>

          <div
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium">Dominados</div>
            <div className="text-[24px] font-bold mt-1 text-emerald-600 dark:text-emerald-400">
              {learnedCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              de {filteredCards.length} cartão(ões)
            </div>
          </div>

          <div
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium flex items-center gap-1">
              <Flame size={12} className="text-amber-500" /> Sequência
            </div>
            <div className="text-[24px] font-bold mt-1 text-[var(--text-primary)]">
              {streak} <span className="text-[13px] font-normal text-[var(--text-muted)]">dia(s)</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">constância diária</div>
          </div>

          <div
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium flex items-center gap-1">
              <Target size={12} style={{ color: 'var(--accent)' }} /> Meta de hoje
            </div>
            <div className="text-[24px] font-bold mt-1 text-[var(--text-primary)]">
              {reviewedToday}
              <span className="text-[13px] font-normal text-[var(--text-muted)]">/{dailyGoal}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${goalPct}%`, background: 'var(--accent)' }}
              />
            </div>
          </div>
        </div>

        {/* Main CTA Banner + Filters */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-4"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-bold text-[var(--text-primary)]">
                {dueCards.length > 0
                  ? `Você tem ${dueCards.length} cartão(ões) pronto(s) para revisar`
                  : filteredCards.length > 0
                    ? 'Tudo em dia por hoje! 🎉'
                    : 'Nenhum flashcard encontrado ainda'}
              </div>
              <div className="text-[12.5px] text-[var(--text-secondary)]">
                {filteredCards.length > 0
                  ? 'Use Espaço para revelar e teclas 1–4 para avaliar (Errei, Difícil, Bom, Fácil).'
                  : 'Clique em "Novo Flashcard" acima ou escreva "Pergunta :: Resposta" em qualquer nota.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {dueCards.length > 0 ? (
                <button
                  type="button"
                  onClick={() => startSession(dueCards)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <Play size={15} /> Iniciar revisão ({dueCards.length})
                </button>
              ) : filteredCards.length > 0 ? (
                <button
                  type="button"
                  onClick={() => startSession(filteredCards)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-[13px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <RotateCcw size={14} /> Praticar todos ({filteredCards.length})
                </button>
              ) : null}
            </div>
          </div>

          {/* Filter controls */}
          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-[12px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSpaceId('all')}
                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  selectedSpaceId === 'all'
                    ? 'font-semibold text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={
                  selectedSpaceId === 'all'
                    ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                    : { borderColor: 'var(--border-subtle)' }
                }
              >
                Todos ({allCards.length})
              </button>
              {availableSpaces.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedSpaceId(sp.id)}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                    selectedSpaceId === sp.id
                      ? 'font-semibold text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  style={
                    selectedSpaceId === sp.id
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                      : { borderColor: 'var(--border-subtle)' }
                  }
                >
                  {sp.name} ({sp.due}/{sp.count})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[var(--text-secondary)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAllToggles}
                  onChange={(e) => setIncludeAllToggles(e.target.checked)}
                />
                <span>Blocos Toggle</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTutorials}
                  onChange={(e) => setIncludeTutorials(e.target.checked)}
                />
                <span>Incluir Tutoriais</span>
              </label>
            </div>
          </div>
        </section>

        {/* Cards List */}
        {filteredCards.length > 0 && (
          <section className="space-y-2.5">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Layers size={13} /> Cartões extraídos ({filteredCards.length})
            </div>
            <div className="space-y-2">
              {filteredCards.slice(0, 60).map((card) => (
                <div
                  key={card.id}
                  className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="text-[13.5px] font-semibold text-[var(--text-primary)] line-clamp-2">
                      {card.front}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] line-clamp-1">
                      {card.back}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>{card.spaceName}</span>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => setRoute({ page: 'document', id: card.documentId })}
                        className="hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        <BookOpen size={10} /> {card.documentTitle}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        card.status === 'due'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : card.status === 'new'
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      }`}
                    >
                      {card.status === 'due'
                        ? 'Revisar hoje'
                        : card.status === 'new'
                          ? 'Novo'
                          : `Próx.: ${card.schedule?.nextReviewAt.slice(0, 10)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => startSession([card])}
                      title="Revisar este cartão"
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Quick Create Flashcard Modal */}
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQuickAddOpen(false);
          }}
        >
          <form
            onSubmit={handleQuickCreateCard}
            className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                Criar Flashcard Rápido
              </h3>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Salvar na nota
              </label>
              <select
                value={quickDocId}
                onChange={(e) => setQuickDocId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <option value="__new__">Automático (nota "Meus Flashcards")</option>
                {selectableDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title || 'Sem título'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Frente (Pergunta)
              </label>
              <textarea
                value={quickFront}
                onChange={(e) => setQuickFront(e.target.value)}
                rows={2}
                required
                placeholder="Ex.: Quais são os princípios expressos da Administração Pública?"
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none resize-none"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Verso (Resposta)
              </label>
              <textarea
                value={quickBack}
                onChange={(e) => setQuickBack(e.target.value)}
                rows={3}
                required
                placeholder="Ex.: LIMPE — Legalidade, Impessoalidade, Moralidade, Publicidade e Eficiência."
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none resize-none"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="px-3.5 py-2 rounded-xl border text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                Salvar cartão
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
