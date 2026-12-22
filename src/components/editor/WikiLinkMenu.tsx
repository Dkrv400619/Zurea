import React from 'react';
import { Sparkles } from 'lucide-react';
import type { WikiLinkTargetType } from './wikiLinkNode';

export interface WikiMenuCandidate {
  id: string;
  title: string;
  targetType: WikiLinkTargetType;
  badge: string;
  icon: React.ReactNode;
  isCreate?: boolean;
}

export interface WikiLinkMenuProps {
  open: boolean;
  top: number;
  left: number;
  candidates: WikiMenuCandidate[];
  activeIndex: number;
  onHoverIndex: (idx: number) => void;
  onSelect: (candidate: WikiMenuCandidate) => void;
}

export const WikiLinkMenu: React.FC<WikiLinkMenuProps> = React.memo(
  ({ open, top, left, candidates, activeIndex, onHoverIndex, onSelect }) => {
    if (!open || candidates.length === 0) return null;

    return (
      <div
        data-wiki-menu="true"
        className="absolute z-30 w-72 py-1.5 rounded-xl border overflow-hidden"
        style={{
          top,
          left,
          background: 'var(--toolbar-bg)',
          borderColor: 'var(--toolbar-border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
          <Sparkles size={11} style={{ color: 'var(--accent)' }} />
          Link bidirecional [[...]]
        </div>
        <div className="max-h-60 overflow-y-auto px-1">
          {candidates.map((item, idx) => (
            <button
              key={`${item.targetType}-${item.id}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
              onMouseEnter={() => onHoverIndex(idx)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                idx === activeIndex
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="shrink-0">{item.icon}</span>
                <span className="text-[13px] font-medium truncate">
                  {item.isCreate ? `+ Criar nova nota "${item.title}"` : item.title}
                </span>
              </span>
              <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0 max-w-[96px] truncate">
                {item.badge}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }
);

WikiLinkMenu.displayName = 'WikiLinkMenu';
