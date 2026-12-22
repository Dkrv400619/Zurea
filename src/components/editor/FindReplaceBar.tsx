import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Regex,
  Replace,
  ReplaceAll,
  Search,
  WholeWord,
  X,
} from 'lucide-react';

export interface FindMatch {
  from: number;
  to: number;
  text: string;
}

export interface FindReplaceBarProps {
  editor: Editor | null;
  open: boolean;
  showReplace: boolean;
  onToggleReplace: () => void;
  onClose: () => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(
  query: string,
  opts: { caseSensitive: boolean; wholeWord: boolean; useRegex: boolean }
): { regex: RegExp | null; error: string | null } {
  if (!query) return { regex: null, error: null };
  try {
    let pattern = opts.useRegex ? query : escapeRegExp(query);
    if (opts.wholeWord) {
      pattern = `\\b(?:${pattern})\\b`;
    }
    const flags = opts.caseSensitive ? 'g' : 'gi';
    return { regex: new RegExp(pattern, flags), error: null };
  } catch (err) {
    return {
      regex: null,
      error: err instanceof Error ? err.message : 'Expressão regular inválida',
    };
  }
}

function findMatchesInEditor(editor: Editor, regex: RegExp): FindMatch[] {
  const matches: FindMatch[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = node.text;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const matched = m[0];
      if (matched.length === 0) {
        regex.lastIndex += 1;
        if (regex.lastIndex > text.length) break;
        continue;
      }
      matches.push({
        from: pos + m.index,
        to: pos + m.index + matched.length,
        text: matched,
      });
      if (matches.length >= 2000) return false;
    }
  });
  return matches;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  editor,
  open,
  showReplace,
  onToggleReplace,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [docTick, setDocTick] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const findInputRef = useRef<HTMLInputElement>(null);

  // Focus input and prefill with current selection when opening
  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    if (editor) {
      const { from, to } = editor.state.selection;
      if (to > from && to - from <= 120) {
        const selected = editor.state.doc.textBetween(from, to, ' ').trim();
        if (selected && !selected.includes('\n')) {
          setQuery(selected);
        }
      }
    }
    const raf = window.requestAnimationFrame(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, editor]);

  // Re-scan whenever document updates while bar is open
  useEffect(() => {
    if (!open || !editor) return;
    const onUpdate = () => setDocTick((t) => t + 1);
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [open, editor]);

  const { regex, error: regexError } = useMemo(
    () => buildSearchRegex(query, { caseSensitive, wholeWord, useRegex }),
    [query, caseSensitive, wholeWord, useRegex]
  );

  const matches = useMemo<FindMatch[]>(() => {
    if (!open || !editor || !regex) return [];
    return findMatchesInEditor(editor, regex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editor, regex, docTick]);

  // Keep activeIndex in bounds
  useEffect(() => {
    if (matches.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= matches.length) {
      setActiveIndex(0);
    }
  }, [matches.length, activeIndex]);

  const highlightMatch = useCallback(
    (match: FindMatch | undefined) => {
      if (!editor || !match) return;
      try {
        editor.commands.setTextSelection({ from: match.from, to: match.to });
        const domInfo = editor.view.domAtPos(match.from);
        const el =
          domInfo.node instanceof HTMLElement
            ? domInfo.node
            : domInfo.node.parentElement;
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        // ignore selection errors if doc changed mid-flight
      }
    },
    [editor]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (matches.length === 0) return;
      const wrapped = ((nextIdx % matches.length) + matches.length) % matches.length;
      setActiveIndex(wrapped);
      highlightMatch(matches[wrapped]);
    },
    [matches, highlightMatch]
  );

  const handleNext = useCallback(() => goToIndex(activeIndex + 1), [activeIndex, goToIndex]);
  const handlePrev = useCallback(() => goToIndex(activeIndex - 1), [activeIndex, goToIndex]);

  const computeReplacement = useCallback(
    (matchedText: string): string => {
      if (!useRegex || !regex) return replaceText;
      try {
        const singleRegex = new RegExp(regex.source, caseSensitive ? '' : 'i');
        return matchedText.replace(singleRegex, replaceText);
      } catch {
        return replaceText;
      }
    },
    [useRegex, regex, replaceText, caseSensitive]
  );

  const handleReplaceOne = useCallback(() => {
    if (!editor || matches.length === 0) return;
    const current = matches[activeIndex] ?? matches[0];
    if (!current) return;
    const nextText = computeReplacement(current.text);
    const { tr } = editor.state;
    tr.insertText(nextText, current.from, current.to);
    editor.view.dispatch(tr);
    setStatusMsg('1 substituição aplicada');
    window.setTimeout(() => {
      setDocTick((t) => t + 1);
    }, 0);
  }, [editor, matches, activeIndex, computeReplacement]);

  const handleReplaceAll = useCallback(() => {
    if (!editor || matches.length === 0) return;
    const count = matches.length;
    const { tr } = editor.state;
    // Apply from end to start so earlier positions remain valid in a single undoable transaction
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      const nextText = computeReplacement(m.text);
      tr.insertText(nextText, m.from, m.to);
    }
    editor.view.dispatch(tr);
    setStatusMsg(`${count} ${count === 1 ? 'substituição aplicada' : 'substituições aplicadas'}`);
  }, [editor, matches, computeReplacement]);

  if (!open) return null;

  return (
    <div
      className="zurea-no-print sticky top-2 z-30 mx-auto mb-3 w-full max-w-xl rounded-2xl border p-2.5 shadow-lg backdrop-blur-md"
      style={{
        background: 'var(--toolbar-bg)',
        borderColor: 'var(--toolbar-border)',
        boxShadow: 'var(--shadow-float)',
      }}
      role="region"
      aria-label="Localizar e substituir"
    >
      {/* Row 1: Find */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleReplace}
          title={showReplace ? 'Ocultar substituir' : 'Mostrar substituir'}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          {showReplace ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>

        <div
          className="flex-1 min-w-[150px] flex items-center gap-1.5 px-2.5 py-1 rounded-xl border"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: regexError ? '#ef4444' : 'var(--border-subtle)',
          }}
        >
          <Search size={13} className="text-[var(--text-muted)] shrink-0" />
          <input
            ref={findInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              setStatusMsg(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) handlePrev();
                else handleNext();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Localizar na nota..."
            className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {query && (
            <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)] shrink-0">
              {matches.length > 0 ? `${activeIndex + 1}/${matches.length}` : '0'}
            </span>
          )}
        </div>

        {/* Mode toggles */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title="Diferenciar maiúsculas e minúsculas (Aa)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              caseSensitive
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <CaseSensitive size={15} />
          </button>
          <button
            type="button"
            onClick={() => setWholeWord((v) => !v)}
            title="Palavra inteira"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              wholeWord
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <WholeWord size={15} />
          </button>
          <button
            type="button"
            onClick={() => setUseRegex((v) => !v)}
            title="Expressão regular (Regex)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              useRegex
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Regex size={15} />
          </button>
        </div>

        {/* Navigation + Close */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            disabled={matches.length === 0}
            title="Resultado anterior (Shift+Enter)"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronUp size={15} />
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={matches.length === 0}
            title="Próximo resultado (Enter)"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronDown size={15} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Fechar (Esc)"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Row 2: Replace */}
      {showReplace && (
        <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-7">
          <div
            className="flex-1 min-w-[150px] flex items-center gap-1.5 px-2.5 py-1 rounded-xl border"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Replace size={13} className="text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={replaceText}
              onChange={(e) => {
                setReplaceText(e.target.value);
                setStatusMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleReplaceOne();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onClose();
                }
              }}
              placeholder="Substituir por..."
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleReplaceOne}
            disabled={matches.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer shrink-0"
            style={{ borderColor: 'var(--border-strong)' }}
            title="Substituir ocorrência atual"
          >
            <Replace size={13} />
            <span>Substituir</span>
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            disabled={matches.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
            style={{ background: 'var(--accent)' }}
            title="Substituir todas as ocorrências (Ctrl+Z desfaz tudo)"
          >
            <ReplaceAll size={13} />
            <span>Tudo</span>
          </button>
        </div>
      )}

      {/* Status or Regex Error */}
      {(regexError || statusMsg) && (
        <div
          className={`mt-1.5 pl-7 text-[11.5px] ${
            regexError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {regexError ? `Regex inválida: ${regexError}` : statusMsg}
        </div>
      )}
    </div>
  );
};
