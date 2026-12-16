import React from 'react';
import { Trash2, RotateCcw, FileText, Database as DbIcon } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { formatRelativeDate } from '../utils/id';

export const TrashPage: React.FC = () => {
  const { state, restoreDocument, purgeDocument, restoreEntity, purgeEntity, emptyTrash } =
    useWorkspace();
  const { showConfirm } = useDialog();

  if (!state) return null;

  const deletedDocs = state.documents.filter((d) => Boolean(d.deletedAt));
  const deletedEntities = state.entities.filter((e) => Boolean(e.deletedAt));
  const total = deletedDocs.length + deletedEntities.length;

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] px-6 sm:px-10 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trash2 size={22} style={{ color: 'var(--accent)' }} />
            <div>
              <h1 className="text-2xl font-bold text-[var(--text-primary)]">Lixeira (Trash)</h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Recupere documentos e registros apagados ou remova-os permanentemente.
              </p>
            </div>
          </div>
          {total > 0 && (
            <button
              onClick={async () => {
                const ok = await showConfirm({
                  title: 'Esvaziar Lixeira',
                  message: 'Esvaziar toda a lixeira permanentemente? Essa ação não pode ser desfeita.',
                  confirmLabel: 'Esvaziar',
                  danger: true,
                });
                if (ok) emptyTrash();
              }}
              className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-red-500 border border-red-500/30 hover:bg-red-500/10 cursor-pointer"
            >
              Esvaziar Lixeira ({total})
            </button>
          )}
        </div>

        {total === 0 ? (
          <div
            className="p-12 rounded-xl border text-center text-[13.5px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            A lixeira está vazia.
          </div>
        ) : (
          <div
            className="rounded-xl border divide-y overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {deletedDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText size={16} className="text-[var(--text-muted)] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[14px] text-[var(--text-primary)] truncate">
                      {doc.icon} {doc.title || 'Untitled'}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)]">
                      Documento · apagado {doc.deletedAt ? formatRelativeDate(doc.deletedAt) : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => restoreDocument(doc.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    Restaurar
                  </button>
                  <button
                    onClick={() => purgeDocument(doc.id)}
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    title="Excluir permanentemente"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}

            {deletedEntities.map((ent) => {
              const db = state.databases.find((d) => d.id === ent.databaseId);
              return (
                <div
                  key={ent.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <DbIcon size={16} style={{ color: db?.color ?? '#94A3B8' }} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-[14px] text-[var(--text-primary)] truncate">
                        {ent.name}
                      </div>
                      <div className="text-[11.5px] text-[var(--text-muted)]">
                        {db?.name ?? 'Registro'} · apagado{' '}
                        {ent.deletedAt ? formatRelativeDate(ent.deletedAt) : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => restoreEntity(ent.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      Restaurar
                    </button>
                    <button
                      onClick={() => purgeEntity(ent.id)}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="Excluir permanentemente"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
