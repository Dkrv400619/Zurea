import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  EyeOff,
  Flame,
  HelpCircle,
  Keyboard,
  Layers,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Target,
  Undo2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';
import { useRouteViewState } from '../core/navigation/routeViewState';
import {
  buildReviewHeatmap,
  buildUpcomingForecast,
  computeNextFlashcardSchedule,
  computeStudyStreak,
  exportCardsToAnkiTsv,
  ExtractedFlashcard,
  extractFlashcardsFromWorkspace,
  FlashcardRating,
  FlashcardSchedule,
  getLocalDateKey,
  parseAnkiImportText,
  previewRatingIntervals,
} from '../core/study/flashcardsEngine';

const DAILY_GOAL_DEFAULT = 20;

type BrowserFilter = 'all' | 'due' | 'new' | 'mature' | 'leech' | 'suspended';

interface UndoSnapshot {
  card: ExtractedFlashcard;
  prevSchedule: FlashcardSchedule | null;
  prevDailyCount: number;
  prevIndex: number;
  prevQueueLength: number;
  wasCorrect: boolean;
  wasCram: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeAnswerCompare(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const FlashcardsPage: React.FC = () => {
  const { state, setRoute, updateSettings, updateDocument, createDocument, createSpace } =
    useWorkspace();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  // Filters & view state (preserved when navigating to a note and returning via Back)
  const [selectedSpaceId, setSelectedSpaceId] = useRouteViewState<string>('#/flashcards', 'space', 'all');
  const [includeAllToggles, setIncludeAllToggles] = useState<boolean>(true);
  const [includeTutorials, setIncludeTutorials] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [showStatsPanel, setShowStatsPanel] = useState<boolean>(true);
  const [browserSearch, setBrowserSearch] = useRouteViewState<string>('#/flashcards', 'search', '');
  const [browserFilter, setBrowserFilter] = useRouteViewState<BrowserFilter>('#/flashcards', 'filter', 'all');

  // Study mode preferences (Anki-style)
  const [shuffleOrder, setShuffleOrder] = useState<boolean>(false);
  const [reverseMode, setReverseMode] = useState<boolean>(false);
  const [typeAnswerMode, setTypeAnswerMode] = useState<boolean>(false);

  // Daily goal inline editor
  const [editingGoal, setEditingGoal] = useState<boolean>(false);
  const [goalDraft, setGoalDraft] = useState<string>('');

  // Study session state
  const [sessionQueue, setSessionQueue] = useState<ExtractedFlashcard[] | null>(null);
  const [sessionCramMode, setSessionCramMode] = useState<boolean>(false);
  const [sessionTitle, setSessionTitle] = useState<string>('Revisão Espaçada');
  const [sessionIndex, setSessionIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [sessionCompletedCount, setSessionCompletedCount] = useState(0);
  const [sessionCorrectCount, setSessionCorrectCount] = useState(0);
  const [sessionElapsedTotalSec, setSessionElapsedTotalSec] = useState(0);
  const [cardSeconds, setCardSeconds] = useState(0);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);

  // Quick add card modal
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickFront, setQuickFront] = useState('');
  const [quickBack, setQuickBack] = useState('');
  const [quickDocId, setQuickDocId] = useState<string>('__new__');

  // Anki import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importDocId, setImportDocId] = useState<string>('__new__');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Back button closes Quick Add, Import, or Guide overlays cleanly
  useOverlayBackHandler(quickAddOpen, () => setQuickAddOpen(false));
  useOverlayBackHandler(importOpen, () => setImportOpen(false));
  useOverlayBackHandler(showGuide, () => setShowGuide(false));

  const todayKey = getLocalDateKey();
  const schedules = state?.settings?.flashcardSchedules ?? {};
  const studyStats = state?.settings?.flashcardStats;
  const dailyGoal = studyStats?.dailyGoal ?? DAILY_GOAL_DEFAULT;
  const reviewedToday = studyStats?.dailyReviewed?.[todayKey] ?? 0;

  const streak = useMemo(
    () => computeStudyStreak(studyStats?.dailyReviewed, todayKey),
    [studyStats?.dailyReviewed, todayKey]
  );

  const heatmapDays = useMemo(
    () => buildReviewHeatmap(studyStats?.dailyReviewed, 84, todayKey),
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

  const activeNonSuspended = useMemo(
    () => filteredCards.filter((c) => !c.isSuspended),
    [filteredCards]
  );
  const dueCards = useMemo(
    () => activeNonSuspended.filter((c) => !c.isBuriedToday && (c.status === 'due' || c.status === 'new')),
    [activeNonSuspended]
  );
  const newCount = useMemo(
    () => activeNonSuspended.filter((c) => c.status === 'new').length,
    [activeNonSuspended]
  );
  const dueOnlyCount = useMemo(
    () => activeNonSuspended.filter((c) => c.status === 'due' && !c.isBuriedToday).length,
    [activeNonSuspended]
  );
  const matureCount = useMemo(
    () => activeNonSuspended.filter((c) => c.maturity === 'mature').length,
    [activeNonSuspended]
  );
  const learningCount = useMemo(
    () => activeNonSuspended.filter((c) => c.maturity === 'learning').length,
    [activeNonSuspended]
  );
  const leechCards = useMemo(
    () => activeNonSuspended.filter((c) => c.isLeech),
    [activeNonSuspended]
  );
  const suspendedCount = useMemo(
    () => filteredCards.filter((c) => c.isSuspended).length,
    [filteredCards]
  );

  const forecastDays = useMemo(
    () => buildUpcomingForecast(filteredCards, 7, todayKey),
    [filteredCards, todayKey]
  );
  const forecastMax = useMemo(
    () => Math.max(1, ...forecastDays.map((d) => d.count)),
    [forecastDays]
  );

  // Anki-style deck table grouped by Space
  const decksBySpace = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        total: number;
        newCount: number;
        dueCount: number;
        matureCount: number;
        cards: ExtractedFlashcard[];
      }
    >();
    for (const c of allCards) {
      if (c.isSuspended) continue;
      const key = c.spaceId || '__none__';
      const prev = map.get(key) || {
        id: key,
        name: c.spaceName,
        total: 0,
        newCount: 0,
        dueCount: 0,
        matureCount: 0,
        cards: [],
      };
      prev.total += 1;
      if (c.status === 'new') prev.newCount += 1;
      else if (c.status === 'due' && !c.isBuriedToday) prev.dueCount += 1;
      if (c.maturity === 'mature') prev.matureCount += 1;
      prev.cards.push(c);
      map.set(key, prev);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.dueCount + b.newCount - (a.dueCount + a.newCount) || b.total - a.total
    );
  }, [allCards]);

  // Card browser filtered list
  const browserCards = useMemo(() => {
    const q = browserSearch.trim().toLowerCase();
    return filteredCards.filter((c) => {
      if (browserFilter === 'due' && (c.isSuspended || c.isBuriedToday || c.status === 'learned')) {
        return false;
      }
      if (browserFilter === 'new' && (c.isSuspended || c.status !== 'new')) return false;
      if (browserFilter === 'mature' && (c.isSuspended || c.maturity !== 'mature')) return false;
      if (browserFilter === 'leech' && !c.isLeech) return false;
      if (browserFilter === 'suspended' && !c.isSuspended) return false;

      if (!q) return true;
      return (
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.documentTitle.toLowerCase().includes(q) ||
        c.spaceName.toLowerCase().includes(q)
      );
    });
  }, [filteredCards, browserFilter, browserSearch]);

  const startSession = useCallback(
    (cards: ExtractedFlashcard[], opts?: { cram?: boolean; title?: string }) => {
      if (cards.length === 0) return;
      let ordered = [...cards];
      if (shuffleOrder) {
        for (let i = ordered.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
        }
      } else {
        const rank = { due: 0, new: 1, learned: 2 };
        ordered.sort((a, b) => rank[a.status] - rank[b.status]);
      }
      setSessionQueue(ordered);
      setSessionCramMode(Boolean(opts?.cram));
      setSessionTitle(opts?.title || (opts?.cram ? 'Modo Treino Livre (Cram)' : 'Revisão SM-2'));
      setSessionIndex(0);
      setRevealed(false);
      setTypedAnswer('');
      setSessionCompletedCount(0);
      setSessionCorrectCount(0);
      setSessionElapsedTotalSec(0);
      setCardSeconds(0);
      setUndoStack([]);
    },
    [shuffleOrder]
  );

  const currentCard =
    sessionQueue && sessionIndex < sessionQueue.length ? sessionQueue[sessionIndex] : null;

  // Per-card live timer during study session
  useEffect(() => {
    if (!currentCard) return;
    setCardSeconds(0);
    const id = window.setInterval(() => {
      setCardSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentCard?.id, sessionIndex]);

  const ratingPreviews = useMemo(() => {
    if (!currentCard) return null;
    return previewRatingIntervals(currentCard.id, schedules[currentCard.id] ?? null);
  }, [currentCard, schedules]);

  // Remaining Anki-style queue counters
  const sessionCounters = useMemo(() => {
    if (!sessionQueue) return { newLeft: 0, dueLeft: 0, relearnLeft: 0 };
    let newLeft = 0;
    let dueLeft = 0;
    let relearnLeft = 0;
    for (let i = sessionIndex; i < sessionQueue.length; i++) {
      const c = sessionQueue[i];
      if (c.status === 'new') newLeft += 1;
      else if ((c.schedule?.intervalDays ?? 0) === 0 && (c.schedule?.lapses ?? 0) > 0) relearnLeft += 1;
      else dueLeft += 1;
    }
    return { newLeft, dueLeft, relearnLeft };
  }, [sessionQueue, sessionIndex]);

  const handleRate = useCallback(
    (rating: FlashcardRating) => {
      if (!currentCard || !sessionQueue) return;

      const prevSchedule = schedules[currentCard.id] ?? null;
      const prevDaily = studyStats?.dailyReviewed ?? {};
      const prevTodayCount = prevDaily[todayKey] ?? 0;
      const isCorrect = rating === 'good' || rating === 'easy';

      setUndoStack((prev) => [
        ...prev.slice(-14),
        {
          card: currentCard,
          prevSchedule,
          prevDailyCount: prevTodayCount,
          prevIndex: sessionIndex,
          prevQueueLength: sessionQueue.length,
          wasCorrect: isCorrect,
          wasCram: sessionCramMode,
        },
      ]);

      let nextSchedule = prevSchedule;
      if (!sessionCramMode) {
        nextSchedule = computeNextFlashcardSchedule(currentCard.id, prevSchedule, rating);
        updateSettings({
          flashcardSchedules: {
            ...schedules,
            [currentCard.id]: nextSchedule,
          },
          flashcardStats: {
            dailyReviewed: {
              ...prevDaily,
              [todayKey]: prevTodayCount + 1,
            },
            dailyGoal,
            updatedAt: Date.now(),
          },
        });
      } else {
        // Cram mode still increments daily studied count without changing SM-2 schedule
        updateSettings({
          flashcardStats: {
            dailyReviewed: {
              ...prevDaily,
              [todayKey]: prevTodayCount + 1,
            },
            dailyGoal,
            updatedAt: Date.now(),
          },
        });
      }

      setSessionCompletedCount((n) => n + 1);
      if (isCorrect) setSessionCorrectCount((n) => n + 1);
      setSessionElapsedTotalSec((t) => t + cardSeconds);
      setRevealed(false);
      setTypedAnswer('');

      if (rating === 'again') {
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
    [
      currentCard,
      sessionQueue,
      schedules,
      studyStats?.dailyReviewed,
      todayKey,
      dailyGoal,
      sessionIndex,
      sessionCramMode,
      cardSeconds,
      updateSettings,
    ]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || !sessionQueue) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    const nextSchedules = { ...schedules };
    if (!last.wasCram) {
      if (last.prevSchedule) {
        nextSchedules[last.card.id] = last.prevSchedule;
      } else {
        delete nextSchedules[last.card.id];
      }
    }
    const prevDaily = studyStats?.dailyReviewed ?? {};
    updateSettings({
      ...(!last.wasCram ? { flashcardSchedules: nextSchedules } : {}),
      flashcardStats: {
        dailyReviewed: {
          ...prevDaily,
          [todayKey]: last.prevDailyCount,
        },
        dailyGoal,
        updatedAt: Date.now(),
      },
    });

    setSessionQueue((prev) => (prev ? prev.slice(0, last.prevQueueLength) : prev));
    setSessionIndex(last.prevIndex);
    setSessionCompletedCount((n) => Math.max(0, n - 1));
    if (last.wasCorrect) setSessionCorrectCount((n) => Math.max(0, n - 1));
    setRevealed(false);
    setTypedAnswer('');
  }, [undoStack, sessionQueue, schedules, studyStats?.dailyReviewed, todayKey, dailyGoal, updateSettings]);

  const handleBuryCard = useCallback(
    (card: ExtractedFlashcard, advanceSession = false) => {
      const prev = schedules[card.id];
      const next: FlashcardSchedule = prev
        ? { ...prev, buriedUntil: todayKey, updatedAt: Date.now() }
        : {
            cardId: card.id,
            repetitions: 0,
            intervalDays: 0,
            easeFactor: 2.5,
            nextReviewAt: todayKey,
            lastReviewedAt: new Date().toISOString(),
            lapses: 0,
            buriedUntil: todayKey,
            updatedAt: Date.now(),
          };
      updateSettings({
        flashcardSchedules: { ...schedules, [card.id]: next },
      });
      if (advanceSession) {
        setRevealed(false);
        setTypedAnswer('');
        setSessionIndex((i) => i + 1);
      }
    },
    [schedules, todayKey, updateSettings]
  );

  const handleToggleSuspendCard = useCallback(
    (card: ExtractedFlashcard, advanceSession = false) => {
      const prev = schedules[card.id];
      const nextSuspended = !card.isSuspended;
      const next: FlashcardSchedule = prev
        ? { ...prev, suspended: nextSuspended, updatedAt: Date.now() }
        : {
            cardId: card.id,
            repetitions: 0,
            intervalDays: 0,
            easeFactor: 2.5,
            nextReviewAt: todayKey,
            lastReviewedAt: new Date().toISOString(),
            lapses: 0,
            suspended: nextSuspended,
            updatedAt: Date.now(),
          };
      updateSettings({
        flashcardSchedules: { ...schedules, [card.id]: next },
      });
      if (advanceSession && nextSuspended) {
        setRevealed(false);
        setTypedAnswer('');
        setSessionIndex((i) => i + 1);
      }
    },
    [schedules, todayKey, updateSettings]
  );

  const handleResetCardProgress = useCallback(
    (cardId: string) => {
      if (!schedules[cardId]) return;
      const next = { ...schedules };
      delete next[cardId];
      updateSettings({ flashcardSchedules: next });
    },
    [schedules, updateSettings]
  );

  // Keyboard shortcuts during study session
  useEffect(() => {
    if (!sessionQueue) return;
    const onKey = (e: KeyboardEvent) => {
      const isTypingField =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTypingField) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key === 'Escape') {
        setSessionQueue(null);
        return;
      }
      if (!currentCard) return;

      if (isTypingField) {
        if (e.key === 'Enter' && !revealed) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }

      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
        return;
      }
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleBuryCard(currentCard, true);
        return;
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleToggleSuspendCard(currentCard, true);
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
  }, [sessionQueue, currentCard, revealed, handleRate, handleUndo, handleBuryCard, handleToggleSuspendCard]);

  const appendCardsToTargetDoc = (
    pairs: Array<{ front: string; back: string }>,
    targetDocId: string
  ) => {
    if (!state || pairs.length === 0) return;
    const htmlBlocks = pairs
      .map((p) => `<p>${escapeHtml(p.front)} :: ${escapeHtml(p.back)}</p>`)
      .join('');

    if (targetDocId !== '__new__') {
      const targetDoc = state.documents.find((d) => d.id === targetDocId && !d.deletedAt);
      if (targetDoc) {
        updateDocument(targetDoc.id, {
          content: `${targetDoc.content || ''}${htmlBlocks}`,
        });
        return;
      }
    }

    const existingDeckDoc = state.documents.find(
      (d) => !d.deletedAt && !d.isTutorial && d.title.toLowerCase() === 'meus flashcards'
    );
    if (existingDeckDoc) {
      updateDocument(existingDeckDoc.id, {
        content: `${existingDeckDoc.content || ''}${htmlBlocks}`,
      });
    } else {
      const targetSpace =
        (selectedSpaceId !== 'all' && selectedSpaceId !== '__none__'
          ? state.spaces.find((s) => s.id === selectedSpaceId)
          : state.spaces.find((s) => !s.isTutorial)) ||
        createSpace('Estudos', '🎓', '#6366F1');
      const created = createDocument(targetSpace.id, 'Meus Flashcards', '🧠');
      updateDocument(created.id, {
        content: `<h2>Baralho de Revisão (#flashcard)</h2>${htmlBlocks}`,
      });
    }
  };

  const handleQuickCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    const f = quickFront.trim();
    const b = quickBack.trim();
    if (!f || !b) return;
    appendCardsToTargetDoc([{ front: f, back: b }], quickDocId);
    setQuickFront('');
    setQuickBack('');
    setQuickAddOpen(false);
  };

  const handleExportAnki = () => {
    const cardsToExport = filteredCards.filter((c) => !c.isSuspended);
    if (cardsToExport.length === 0) return;
    const tsv = exportCardsToAnkiTsv(cardsToExport);
    const blob = new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zurea-flashcards-${todayKey}.tsv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAnkiImportText(importText);
    if (parsed.length === 0) {
      setImportFeedback('Nenhum cartão válido encontrado. Use Tab, ";" ou "Pergunta :: Resposta".');
      return;
    }
    appendCardsToTargetDoc(parsed, importDocId);
    setImportText('');
    setImportFeedback(null);
    setImportOpen(false);
  };

  const handleSaveDailyGoal = () => {
    const parsed = Math.max(1, Math.min(500, Math.round(Number(goalDraft) || DAILY_GOAL_DEFAULT)));
    updateSettings({
      flashcardStats: {
        dailyReviewed: studyStats?.dailyReviewed ?? {},
        dailyGoal: parsed,
        updatedAt: Date.now(),
      },
    });
    setEditingGoal(false);
  };

  if (!state) return null;

  const selectableDocs = state.documents.filter((d) => !d.deletedAt && !d.isTutorial);
  const goalPct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));

  // ==================== STUDY SESSION VIEW (ANKI PRO UX) ====================
  if (sessionQueue) {
    const isFinished = !currentCard;
    const progressPct = Math.min(
      100,
      Math.round((Math.min(sessionIndex, sessionQueue.length) / Math.max(1, sessionQueue.length)) * 100)
    );
    const accuracyPct =
      sessionCompletedCount > 0
        ? Math.round((sessionCorrectCount / sessionCompletedCount) * 100)
        : 0;
    const avgSec =
      sessionCompletedCount > 0
        ? Math.round(sessionElapsedTotalSec / sessionCompletedCount)
        : 0;

    const displayedPrompt = currentCard
      ? reverseMode
        ? currentCard.back
        : currentCard.front
      : '';
    const displayedAnswer = currentCard
      ? reverseMode
        ? currentCard.front
        : currentCard.back
      : '';
    const typedMatches =
      typeAnswerMode && revealed && typedAnswer.trim()
        ? normalizeAnswerCompare(typedAnswer) === normalizeAnswerCompare(displayedAnswer)
        : null;

    return (
      <div className="h-full flex flex-col bg-[var(--bg-canvas)] overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-7 flex-1 flex flex-col gap-4 pb-24">
          {/* Session Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSessionQueue(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <X size={14} /> Sair
              </button>
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                title="Desfazer última avaliação (Ctrl+Z)"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Undo2 size={13} /> Desfazer
              </button>
            </div>

            {/* Anki Queue Counters + Timer */}
            <div className="flex items-center gap-2 text-[12px]">
              {!isFinished && (
                <>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400"
                    title="Cartões novos restantes"
                  >
                    {sessionCounters.newLeft}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-red-500/15 text-red-600 dark:text-red-400"
                    title="Cartões em reaprendizagem"
                  >
                    {sessionCounters.relearnLeft}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    title="Cartões de revisão restantes"
                  >
                    {sessionCounters.dueLeft}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-mono text-[var(--text-muted)] ml-1">
                    <Clock size={12} /> {formatTimer(cardSeconds)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Mode Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-secondary)]">{sessionTitle}</span>
              {sessionCramMode && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold">
                  Sem alterar SM-2
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReverseMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border cursor-pointer transition-colors ${
                  reverseMode
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                }`}
                style={!reverseMode ? { borderColor: 'var(--border-subtle)' } : undefined}
                title="Inverter Frente e Verso"
              >
                <ArrowLeftRight size={11} /> Reverso
              </button>
              <button
                type="button"
                onClick={() => setTypeAnswerMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border cursor-pointer transition-colors ${
                  typeAnswerMode
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                }`}
                style={!typeAnswerMode ? { borderColor: 'var(--border-subtle)' } : undefined}
                title="Digitar a resposta antes de revelar (estilo Anki)"
              >
                <Keyboard size={11} /> Digitar
              </button>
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
              className="my-auto p-6 sm:p-8 rounded-2xl border text-center space-y-5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={30} />
              </div>
              <div className="space-y-1">
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  Sessão concluída!
                </h2>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Total revisado hoje: <strong>{reviewedToday}/{dailyGoal}</strong> · Sequência:{' '}
                  <strong>{streak} dia(s)</strong>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2.5 max-w-md mx-auto">
                <div
                  className="p-3 rounded-xl border"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] text-[var(--text-muted)]">Cartões</div>
                  <div className="text-[18px] font-bold text-[var(--text-primary)]">
                    {sessionCompletedCount}
                  </div>
                </div>
                <div
                  className="p-3 rounded-xl border"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] text-[var(--text-muted)]">Acerto</div>
                  <div className="text-[18px] font-bold text-emerald-600 dark:text-emerald-400">
                    {accuracyPct}%
                  </div>
                </div>
                <div
                  className="p-3 rounded-xl border"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] text-[var(--text-muted)]">Média/cartão</div>
                  <div className="text-[18px] font-bold text-[var(--text-primary)]">
                    {avgSec}s
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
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
                {/* Origin metadata + Leech badge + Card actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {currentCard.spaceName}
                    </span>
                    <span className="truncate max-w-[200px]">{currentCard.documentTitle}</span>
                    {currentCard.isLeech && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-semibold"
                        title={`Você errou este cartão ${currentCard.schedule?.lapses} vezes. Considere reformulá-lo na nota.`}
                      >
                        <AlertTriangle size={10} /> Sanguessuga ({currentCard.schedule?.lapses})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleBuryCard(currentCard, true)}
                      title="Adiar para amanhã (atalho: B)"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <EyeOff size={11} /> Adiar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSuspendCard(currentCard, true)}
                      title="Suspender cartão (atalho: S)"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-amber-500 cursor-pointer"
                    >
                      <PauseCircle size={11} /> Suspender
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSessionQueue(null);
                        setRoute({ page: 'document', id: currentCard.documentId });
                      }}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Nota <ExternalLink size={11} />
                    </button>
                  </div>
                </div>

                {/* Front (Prompt) */}
                <div className="py-3 text-center space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {reverseMode
                      ? 'Verso → Lembre a pergunta'
                      : currentCard.sourceKind === 'cloze'
                        ? 'Complete a lacuna'
                        : currentCard.sourceKind === 'toggle'
                          ? 'Bloco Toggle'
                          : 'Pergunta'}
                  </div>
                  <div className="text-[18px] sm:text-[21px] font-semibold text-[var(--text-primary)] leading-snug whitespace-pre-wrap">
                    {displayedPrompt}
                  </div>
                </div>

                {/* Optional Type-In Answer Input */}
                {typeAnswerMode && !revealed && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder="Digite sua resposta e pressione Enter..."
                      autoFocus
                      className="w-full px-3.5 py-2.5 rounded-xl border text-[14px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                  </div>
                )}

                {/* Back (Answer) */}
                {revealed ? (
                  <div
                    className="pt-5 border-t space-y-3 text-center"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {typeAnswerMode && typedAnswer.trim() && (
                      <div
                        className={`p-2.5 rounded-xl border text-[13px] ${
                          typedMatches
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <span className="font-semibold">
                          {typedMatches ? '✓ Exato! ' : 'Sua resposta: '}
                        </span>
                        {typedAnswer}
                      </div>
                    )}
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      {reverseMode ? 'Frente (Pergunta)' : 'Resposta'}
                    </div>
                    <div className="text-[15.5px] sm:text-[16.5px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                      {displayedAnswer}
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
                      {sessionCramMode ? 'Repetir agora' : ratingPreviews.again}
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
                      {sessionCramMode ? 'Próximo' : ratingPreviews.hard}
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
                      {sessionCramMode ? 'Próximo' : ratingPreviews.good}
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
                      {sessionCramMode ? 'Próximo' : ratingPreviews.easy}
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

  // ==================== DECK OVERVIEW (ANKI DASHBOARD) ====================
  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 py-6 sm:py-8 space-y-6 pb-24">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Brain size={22} style={{ color: 'var(--accent)' }} />
              <h1 className="text-[22px] font-bold text-[var(--text-primary)] tracking-tight">
                Revisão Espaçada (SM-2 · Estilo Anki)
              </h1>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Suas notas viram baralhos inteligentes com repetição espaçada, mapa de calor, previsão e estudo livre.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowStatsPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                showStatsPanel
                  ? 'text-[var(--accent)] border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={!showStatsPanel ? { borderColor: 'var(--border-strong)' } : undefined}
              title="Mostrar/ocultar Mapa de Calor e Previsão"
            >
              <BarChart3 size={14} /> Estatísticas
            </button>
            <button
              type="button"
              onClick={() => {
                setImportFeedback(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="Importar cartões do Anki (.tsv / .csv / texto)"
            >
              <Upload size={14} /> Importar
            </button>
            <button
              type="button"
              disabled={activeNonSuspended.length === 0}
              onClick={handleExportAnki}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] disabled:opacity-40 cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="Exportar baralho em formato .tsv compatível com Anki"
            >
              <Download size={14} /> Anki .tsv
            </button>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <HelpCircle size={14} /> Ajuda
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
              <Sparkles size={14} style={{ color: 'var(--accent)' }} />
              3 formas de criar flashcards direto nas notas + atalhos na sessão:
            </div>
            <ul className="space-y-1.5 text-[var(--text-secondary)] list-disc pl-5">
              <li>
                <strong>Em linha:</strong>{' '}
                <code className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                  Qual a capital do Brasil? :: Brasília
                </code>
              </li>
              <li>
                <strong>Lacuna (Cloze):</strong>{' '}
                <code className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                  O prazo de apelação no CPC é de {'{{15 dias úteis}}'}.
                </code>
              </li>
              <li>
                <strong>Blocos Toggle:</strong> qualquer <code>/toggle</code> vira flashcard (título = frente, conteúdo = verso).
              </li>
              <li>
                <strong>Atalhos na revisão:</strong> <code>Espaço</code> revela · <code>1–4</code> avalia · <code>Ctrl+Z</code> desfaz · <code>B</code> adia para amanhã · <code>S</code> suspende.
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
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium">Maturidade</div>
            <div className="text-[24px] font-bold mt-1 text-emerald-600 dark:text-emerald-400">
              {matureCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              maduros (21d+) · {learningCount} aprendendo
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
              {streak}{' '}
              <span className="text-[13px] font-normal text-[var(--text-muted)]">dia(s)</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {leechCards.length > 0 ? `${leechCards.length} sanguessuga(s)` : 'constância diária'}
            </div>
          </div>

          <div
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] text-[var(--text-muted)] font-medium flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1">
                <Target size={12} style={{ color: 'var(--accent)' }} /> Meta de hoje
              </span>
              {!editingGoal && (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(String(dailyGoal));
                    setEditingGoal(true);
                  }}
                  className="text-[10.5px] hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Ajustar
                </button>
              )}
            </div>
            {editingGoal ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveDailyGoal();
                    if (e.key === 'Escape') setEditingGoal(false);
                  }}
                  autoFocus
                  className="w-16 px-2 py-1 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="button"
                  onClick={handleSaveDailyGoal}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  OK
                </button>
              </div>
            ) : (
              <>
                <div className="text-[24px] font-bold mt-1 text-[var(--text-primary)]">
                  {reviewedToday}
                  <span className="text-[13px] font-normal text-[var(--text-muted)]">
                    /{dailyGoal}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${goalPct}%`, background: 'var(--accent)' }}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Anki Stats Panel: 12-Week Review Heatmap + 7-Day Forecast */}
        {showStatsPanel && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Heatmap (12 weeks) */}
            <section
              className="lg:col-span-2 p-4 rounded-2xl border space-y-2.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-[var(--text-primary)]">
                  Mapa de Calor de Revisões (últimas 12 semanas)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {heatmapDays.reduce((s, d) => s + d.count, 0)} revisões no período
                </span>
              </div>
              <div className="overflow-x-auto pb-1">
                <div className="grid grid-flow-col grid-rows-7 gap-1 w-max">
                  {heatmapDays.map((day) => {
                    const bg =
                      day.level === 0
                        ? 'var(--bg-subtle)'
                        : day.level === 1
                          ? 'color-mix(in srgb, var(--accent) 28%, var(--bg-subtle))'
                          : day.level === 2
                            ? 'color-mix(in srgb, var(--accent) 55%, var(--bg-subtle))'
                            : day.level === 3
                              ? 'color-mix(in srgb, var(--accent) 80%, var(--bg-subtle))'
                              : 'var(--accent)';
                    return (
                      <div
                        key={day.dateKey}
                        title={`${day.dateKey}: ${day.count} cartão(ões) revisado(s)`}
                        className="w-3.5 h-3.5 rounded-[3px] transition-transform hover:scale-125"
                        style={{ background: bg }}
                      />
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 7-Day Forecast */}
            <section
              className="p-4 rounded-2xl border flex flex-col justify-between gap-2.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                Previsão (próximos 7 dias)
              </div>
              <div className="flex items-end justify-between gap-1.5 h-24 pt-2">
                {forecastDays.map((d, idx) => {
                  const pct = Math.max(8, Math.round((d.count / forecastMax) * 100));
                  return (
                    <div
                      key={d.dateKey}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                      title={`${d.dateKey}: ${d.count} cartão(ões)`}
                    >
                      <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                        {d.count > 0 ? d.count : ''}
                      </span>
                      <div
                        className="w-full max-w-[22px] rounded-t-md transition-all"
                        style={{
                          height: d.count > 0 ? `${pct}%` : '4px',
                          background:
                            idx === 0
                              ? 'var(--accent)'
                              : d.count > 0
                                ? 'color-mix(in srgb, var(--accent) 55%, var(--bg-subtle))'
                                : 'var(--bg-subtle)',
                        }}
                      />
                      <span className="text-[10px] text-[var(--text-muted)]">{d.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Main Study Action Banner & Custom Study Modes */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-4"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-bold text-[var(--text-primary)]">
                {dueCards.length > 0
                  ? `${dueCards.length} cartão(ões) pronto(s) para revisão SM-2`
                  : activeNonSuspended.length > 0
                    ? 'Todas as revisões do dia em dia! 🎉'
                    : 'Nenhum flashcard encontrado ainda'}
              </div>
              <div className="text-[12.5px] text-[var(--text-secondary)]">
                Escolha revisão oficial (SM-2), modo pré-prova (Cram) ou foco em cartões difíceis.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {dueCards.length > 0 && (
                <button
                  type="button"
                  onClick={() => startSession(dueCards, { cram: false, title: 'Revisão SM-2' })}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <Play size={14} /> Revisar ({dueCards.length})
                </button>
              )}
              {activeNonSuspended.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startSession(activeNonSuspended, {
                      cram: true,
                      title: 'Treino Livre (Cram)',
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-[12.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)' }}
                  title="Pratica todos os cartões sem alterar as datas futuras do algoritmo SM-2"
                >
                  <Zap size={13} style={{ color: 'var(--accent)' }} /> Treino Livre ({activeNonSuspended.length})
                </button>
              )}
              {leechCards.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startSession(leechCards, {
                      cram: true,
                      title: 'Reforço de Sanguessugas',
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-[12.5px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                  style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}
                >
                  <AlertTriangle size={13} /> Difíceis ({leechCards.length})
                </button>
              )}
            </div>
          </div>

          {/* Study Options Row */}
          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-[12px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShuffleOrder((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  shuffleOrder
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={!shuffleOrder ? { borderColor: 'var(--border-subtle)' } : undefined}
              >
                <Shuffle size={12} /> Embaralhar
              </button>
              <button
                type="button"
                onClick={() => setReverseMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  reverseMode
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={!reverseMode ? { borderColor: 'var(--border-subtle)' } : undefined}
              >
                <ArrowLeftRight size={12} /> Modo Reverso
              </button>
              <button
                type="button"
                onClick={() => setTypeAnswerMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  typeAnswerMode
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={!typeAnswerMode ? { borderColor: 'var(--border-subtle)' } : undefined}
              >
                <Keyboard size={12} /> Digitar Resposta
              </button>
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

        {/* Anki-Style Deck Table by Space */}
        {decksBySpace.length > 0 && (
          <section
            className="rounded-2xl border overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <span>Baralhos por Espaço</span>
              <div className="flex items-center gap-4 pr-20">
                <span className="text-sky-600 dark:text-sky-400">Novos</span>
                <span className="text-amber-600 dark:text-amber-400">Revisar</span>
                <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400">Maduros</span>
              </div>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {decksBySpace.map((deck) => {
                const isSelected = selectedSpaceId === deck.id;
                const deckDue = deck.cards.filter(
                  (c) => !c.isBuriedToday && (c.status === 'due' || c.status === 'new')
                );
                return (
                  <div
                    key={deck.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-[var(--bg-active)]/40' : 'hover:bg-[var(--bg-hover)]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSpaceId(isSelected ? 'all' : deck.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                        {deck.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {deck.total} cartão(ões) · clique para filtrar
                      </div>
                    </button>
                    <div className="flex items-center gap-4 shrink-0 text-[13px] font-bold tabular-nums">
                      <span className="w-8 text-center text-sky-600 dark:text-sky-400">
                        {deck.newCount}
                      </span>
                      <span className="w-10 text-center text-amber-600 dark:text-amber-400">
                        {deck.dueCount}
                      </span>
                      <span className="hidden sm:inline-block w-12 text-center text-emerald-600 dark:text-emerald-400">
                        {deck.matureCount}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          startSession(deckDue.length > 0 ? deckDue : deck.cards, {
                            cram: deckDue.length === 0,
                            title: `Baralho: ${deck.name}`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Estudar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Anki-Style Card Browser */}
        {filteredCards.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <Layers size={13} /> Navegador de Cartões ({browserCards.length}/{filteredCards.length})
                {selectedSpaceId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedSpaceId('all')}
                    className="ml-1 text-[11px] normal-case font-medium hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    (limpar espaço)
                  </button>
                )}
              </div>

              <div
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border w-full sm:w-64"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                <input
                  type="search"
                  value={browserSearch}
                  onChange={(e) => setBrowserSearch(e.target.value)}
                  placeholder="Buscar frente, verso ou nota..."
                  className="flex-1 bg-transparent outline-none text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              {(
                [
                  { id: 'all', label: `Todos (${filteredCards.length})` },
                  { id: 'due', label: `Para revisar (${dueCards.length})` },
                  { id: 'new', label: `Novos (${newCount})` },
                  { id: 'mature', label: `Maduros (${matureCount})` },
                  { id: 'leech', label: `Sanguessugas (${leechCards.length})` },
                  { id: 'suspended', label: `Suspensos (${suspendedCount})` },
                ] as Array<{ id: BrowserFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setBrowserFilter(f.id)}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                    browserFilter === f.id
                      ? 'font-semibold text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  style={
                    browserFilter === f.id
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                      : { borderColor: 'var(--border-subtle)' }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {browserCards.slice(0, 80).map((card) => (
                <div
                  key={card.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${
                    card.isSuspended ? 'opacity-65' : ''
                  }`}
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13.5px] font-semibold text-[var(--text-primary)] line-clamp-2">
                        {card.front}
                      </span>
                      {card.isLeech && (
                        <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 text-[10px] font-semibold">
                          Sanguessuga
                        </span>
                      )}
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
                      {card.schedule && (
                        <>
                          <span>·</span>
                          <span>
                            Facilidade {card.schedule.easeFactor.toFixed(2)} · {card.schedule.repetitions} rep.
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        card.isSuspended
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          : card.status === 'due'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : card.status === 'new'
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      }`}
                    >
                      {card.isSuspended
                        ? 'Suspenso'
                        : card.isBuriedToday
                          ? 'Adiado hoje'
                          : card.status === 'due'
                            ? 'Revisar hoje'
                            : card.status === 'new'
                              ? 'Novo'
                              : `Próx.: ${card.schedule?.nextReviewAt.slice(0, 10)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleSuspendCard(card)}
                      title={card.isSuspended ? 'Reativar cartão' : 'Suspender cartão'}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {card.isSuspended ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                    </button>
                    {card.schedule && (
                      <button
                        type="button"
                        onClick={() => handleResetCardProgress(card.id)}
                        title="Zerar progresso SM-2 (voltar para Novo)"
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-amber-500 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startSession([card], { cram: Boolean(card.isSuspended), title: 'Cartão Avulso' })}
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

      {/* Import Anki TSV / CSV Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setImportOpen(false);
          }}
        >
          <form
            onSubmit={handleImportSubmit}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                Importar Flashcards (Anki .tsv / .csv / texto)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={importDocId}
                onChange={(e) => setImportDocId(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <option value="__new__">Salvar em "Meus Flashcards"</option>
                {selectableDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title || 'Sem título'}
                  </option>
                ))}
              </select>

              <input
                ref={importFileRef}
                type="file"
                accept=".tsv,.txt,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((txt) => {
                    setImportText(txt);
                    setImportFeedback(null);
                  });
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Upload size={13} /> Carregar arquivo
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">
                Cole um cartão por linha (separado por <code>Tab</code>, <code>;</code> ou <code> :: </code>):
              </label>
              <textarea
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportFeedback(null);
                }}
                rows={6}
                placeholder={'Art. 5º CF :: Direitos e garantias fundamentais\nPrincípios da Adm. Pública; LIMPE'}
                className="w-full px-3 py-2 rounded-xl border text-[12.5px] font-mono bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none resize-y"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>

            {importFeedback && (
              <div className="text-[12px] text-red-500">{importFeedback}</div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11.5px] text-[var(--text-muted)]">
                {parseAnkiImportText(importText).length} cartão(ões) detectado(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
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
                  Importar cartões
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
