import React, { useRef } from 'react';
import { ArrowRight, CheckCheck, Inbox, Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { formatRelativeDate } from '../utils/id';
import { useRouteScrollRestoration, useRouteViewState } from '../core/navigation/routeViewState';
import { EmptyState, PageSkeleton } from './StateFeedback';

export const InboxPage: React.FC = () => {
  const { state, setRoute, markInboxRead, markAllInboxRead, deleteInboxItem } = useWorkspace();
  const [filter, setFilter] = useRouteViewState<'all' | 'unread'>('#/inbox', 'filter', 'all');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useRouteScrollRestoration(scrollRef, '#/inbox');

  if (!state) return <PageSkeleton variant="list" message="Carregando caixa de entrada..." />;

  const unreadCount = state.inbox.filter((i) => !i.read).length;
  const items = filter === 'unread' ? state.inbox.filter((i) => !i.read) : state.inbox;

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-[var(--bg-canvas)] safe-area-x py-6 md:py-8 pb-24 md:pb-10"
    >
      <div className="max-w-[var(--ds-container-reading)] mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Inbox size={22} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <h1 className="ds-h1 text-[var(--text-primary)] truncate">Caixa de Entrada</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex p-1 rounded-[var(--ds-radius-control)] border text-[0.875rem]"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`min-h-[44px] px-3 rounded-[var(--ds-radius-control)] cursor-pointer transition-colors ${
                  filter === 'all'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Todas ({state.inbox.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`min-h-[44px] px-3 rounded-[var(--ds-radius-control)] cursor-pointer transition-colors ${
                  filter === 'unread'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Não lidas ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllInboxRead}
                className="min-h-[48px] inline-flex items-center gap-2 px-4 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <CheckCheck size={16} />
                <span>Marcar todas como lidas</span>
              </button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="Tudo limpo por aqui"
            description={
              filter === 'unread'
                ? 'Você não tem notificações não lidas.'
                : 'Nenhuma notificação na caixa de entrada no momento.'
            }
          />
        ) : (
          <div
            className="rounded-[var(--ds-radius-card)] border divide-y overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-3 p-4 transition-colors ${
                  item.read ? 'opacity-80' : ''
                }`}
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    markInboxRead(item.id);
                    setRoute(item.targetRoute);
                  }}
                  className="flex-1 min-w-0 text-left space-y-1 cursor-pointer group"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.read && (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ background: 'var(--accent)' }}
                        aria-label="Não lida"
                      />
                    )}
                    <span className="font-semibold text-[0.9375rem] text-[var(--text-primary)] group-hover:underline break-words">
                      {item.title}
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-muted)]">
                      · {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-[0.875rem] text-[var(--text-secondary)]">{item.description}</p>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      markInboxRead(item.id);
                      setRoute(item.targetRoute);
                    }}
                    aria-label={`Abrir ${item.title}`}
                    title="Abrir item"
                    className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowRight size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteInboxItem(item.id)}
                    aria-label={`Remover ${item.title}`}
                    title="Remover notificação"
                    className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
