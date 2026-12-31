import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxHeight?: string;
  children: React.ReactNode;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  maxHeight = '85dvh',
  children,
}) => {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef<number | null>(null);

  // Lock background body scroll while open & handle Escape / Android & browser back button
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let closedByPopState = false;
    const sheetStateKey = `zurea-sheet-${Date.now()}`;
    try {
      window.history.pushState({ zureaSheet: sheetStateKey }, '');
    } catch {
      // ignore history errors in restricted sandboxes
    }

    const onPopState = () => {
      closedByPopState = true;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      if (!closedByPopState && window.history.state?.zureaSheet === sheetStateKey) {
        try {
          window.history.back();
        } catch {
          // ignore
        }
      }
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setIsDragging(false);
      startYRef.current = null;
    }
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null) return;
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 0) {
      setDragY(dy);
    } else {
      setDragY(0);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    startYRef.current = null;
    if (dragY > 84) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Menu'}
      className="fixed inset-0 z-[70] flex flex-col justify-end"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Translucent Backdrop */}
      <div
        className="zurea-backdrop-enter fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Sheet Container */}
      <div
        className="zurea-sheet-enter relative z-10 w-full max-w-lg mx-auto rounded-t-3xl border-t flex flex-col overflow-hidden"
        style={{
          maxHeight,
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Draggable Handle */}
        <div
          className="pt-2.5 pb-1.5 flex justify-center cursor-grab active:cursor-grabbing shrink-0 touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <div
            className="w-10 h-1 rounded-full opacity-45"
            style={{ background: 'var(--text-muted)' }}
          />
        </div>

        {/* Optional Header */}
        {(title || headerRight) && (
          <div
            className="px-4 pb-3 pt-0.5 flex items-center justify-between gap-2 border-b shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
          >
            <div className="min-w-0">
              {title && (
                <div className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                  {title}
                </div>
              )}
              {subtitle && (
                <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                  {subtitle}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerRight}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="min-w-[48px] min-h-[48px] -mr-2 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Sheet Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
