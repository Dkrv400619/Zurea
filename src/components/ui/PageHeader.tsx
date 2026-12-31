import React, { useMemo } from 'react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { useNavigationStore } from '../../store/stores/useNavigationStore';
import { useKnowledgeStore } from '../../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { useVaultStore } from '../../store/stores/useVaultStore';
import { isRouteValid, resolveParentRoute } from '../../utils/navMeta';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Hide back button (only for Home root screen) */
  hideBack?: boolean;
  /** Custom back handler; defaults to history Back with logical parent fallback */
  onBack?: () => void;
  /** Optional single primary/secondary action on the right */
  rightAction?: React.ReactNode;
  /** Optional overflow button (48x48) that opens a Bottom Sheet */
  onOpenMore?: () => void;
  moreLabel?: string;
  /** Only render on mobile (< md) when desktop uses its own header */
  mobileOnly?: boolean;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  hideBack = false,
  onBack,
  rightAction,
  onOpenMore,
  moreLabel = 'Mais opções',
  mobileOnly = true,
}) => {
  const route = useNavigationStore((s) => s.route);
  const goBack = useNavigationStore((s) => s.goBack);
  const spaces = useKnowledgeStore((s) => s.spaces);
  const documents = useKnowledgeStore((s) => s.documents);
  const whiteboards = useKnowledgeStore((s) => s.whiteboards);
  const databases = useDatabaseStore((s) => s.databases);
  const entities = useDatabaseStore((s) => s.entities);
  const views = useDatabaseStore((s) => s.views);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  const navData = useMemo(
    () => ({ spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked }),
    [spaces, documents, databases, entities, views, whiteboards, isVaultUnlocked]
  );

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const parentFallback = resolveParentRoute(route, navData);
    goBack((r) => isRouteValid(r, navData), parentFallback);
  };

  return (
    <header
      className={`zurea-no-print ${
        mobileOnly ? 'md:hidden' : ''
      } shrink-0 border-b flex items-center justify-between gap-2 min-h-[56px] px-2`}
      style={{
        paddingTop: 'var(--safe-top, env(safe-area-inset-top, 0px))',
        paddingLeft: 'max(0.5rem, var(--safe-left, env(safe-area-inset-left, 0px)))',
        paddingRight: 'max(0.5rem, var(--safe-right, env(safe-area-inset-right, 0px)))',
        background: 'var(--bg-canvas)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {!hideBack && (
          <button
            type="button"
            onClick={handleBack}
            aria-label="Voltar"
            title="Voltar"
            className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[1rem] font-semibold text-[var(--text-primary)] truncate leading-tight">
            {title}
          </div>
          {subtitle && (
            <div className="text-[0.75rem] text-[var(--text-muted)] truncate leading-tight mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightAction}
        {onOpenMore && (
          <button
            type="button"
            onClick={onOpenMore}
            aria-label={moreLabel}
            title={moreLabel}
            className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] cursor-pointer shrink-0 transition-colors"
          >
            <MoreHorizontal size={20} />
          </button>
        )}
      </div>
    </header>
  );
};
