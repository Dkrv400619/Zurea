import React, { useState } from 'react';
import { Inbox, CheckCheck, Trash2, ArrowRight } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { formatRelativeDate } from '../utils/id';

export const InboxPage: React.FC = () => {
  const { state, setRoute, markInboxRead, markAllInboxRead, deleteInboxItem } = useWorkspace();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  if (!state) return null;

  const items =
    filter === 'unread' ? state.inbox.filter((i) => !i.read) : state.inbox;

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] px-6 sm:px-10 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Inbox size={22} style={{ color: 'var(--accent)' }} />
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">Inbox</h1>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex p-0.5 rounded-md border text-[12px]"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded-[5px] cursor-pointer ${
                  filter === 'all'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Todas ({state.inbox.length})
              </button>
              <button
                onClick={() => setFilter('unread')}
                className={`px-2.5 py-1 rounded-[5px] cursor-pointer ${
                  filter === 'unread'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Não lidas ({state.inbox.filter((i) => !i.read).length})
              </button>
            </div>

            <button
              onClick={markAllInboxRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <CheckCheck size={14} />
              Marcar lidas
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div
            className="p-12 rounded-xl border text-center text-[13.5px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            Tudo limpo por aqui! Nenhuma notificação {filter === 'unread' ? 'não lida' : ''}.
          </div>
        ) : (
          <div
            className="rounded-xl border divide-y overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-4 p-4 transition-colors ${
                  item.read ? 'opacity-75' : ''
                }`}
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  onClick={() => {
                    markInboxRead(item.id);
                    setRoute(item.targetRoute);
                  }}
                  className="flex-1 text-left space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    {!item.read && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: 'var(--accent)' }}
                      />
                    )}
                    <span className="font-medium text-[14px] text-[var(--text-primary)] group-hover:underline">
                      {item.title}
                    </span>
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                      · {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)]">{item.description}</p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => {
                      markInboxRead(item.id);
                      setRoute(item.targetRoute);
                    }}
                    title="Abrir item"
                    className="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    onClick={() => deleteInboxItem(item.id)}
                    title="Remover"
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={14} />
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
