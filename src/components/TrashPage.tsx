import React, { useRef } from 'react';
import { Database as DbIcon, FileText, Lock, RotateCcw, Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { formatRelativeDate } from '../utils/id';
import { useRouteScrollRestoration } from '../core/navigation/routeViewState';
import { EmptyState, PageSkeleton } from './StateFeedback';

export const TrashPage: React.FC = () => {
  const { state, restoreDocument, purgeDocument, restoreEntity, purgeEntity, emptyTrash } =
    useWorkspace();
  const { showConfirm } = useDialog();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useRouteScrollRestoration(scrollRef, '#/trash');

  if (!state) return <PageSkeleton variant="list" message="Carregando lixeira..." />;

  const deletedDocs = state.documents.filter((d) => Boolean(d.deletedAt));
  const deletedEntities = state.entities.filter((e) => Boolean(e.deletedAt));
  const total = deletedDocs.length + deletedEntities.length;

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-[var(--bg-canvas)] safe-area-x py-6 md:py-8 pb-24 md:pb-10"
    >
      <div className="max-w-[var(--ds-container-reading)] mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Trash2 size={22} style={{ color: 'var(--accent)' }} className="shrink-0 mt-1" />
            <div className="min-w-0">
              <h1 className="ds-h1 text-[var(--text-primary)]">Lixeira</h1>
              <p className="text-[0.875rem] text-[var(--text-secondary)] mt-0.5">
                Recupere notas e registros apagados ou remova-os permanentemente.
              </p>
            </div>
          </div>
          {total > 0 && (
            <button
              type="button"
              onClick={async () => {
                const ok = await showConfirm({
                  title: 'Esvaziar lixeira',
                  message:
                    'Esvaziar toda a lixeira permanentemente? Essa ação não pode ser desfeita.',
                  confirmLabel: 'Esvaziar lixeira',
                  danger: true,
                });
                if (ok) emptyTrash();
              }}
              className="min-h-[48px] px-4 rounded-[var(--ds-radius-control)] text-[0.875rem] font-semibold text-red-600 dark:text-red-400 border border-red-500/35 hover:bg-red-500/10 cursor-pointer shrink-0"
            >
              Esvaziar lixeira ({total})
            </button>
          )}
        </div>

        {total === 0 ? (
          <EmptyState
            title="A lixeira está vazia"
            description="Notas e registros excluídos aparecem aqui antes de serem removidos permanentemente."
            icon={<Trash2 size={22} />}
          />
        ) : (
          <div
            className="rounded-[var(--ds-radius-card)] border divide-y overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {deletedDocs.map((doc) => {
              const sealed = isItemLockedAndSealed(doc, state.spaces, isVaultUnlocked);
              const guard = (action: () => void) => () => {
                if (sealed) {
                  openUnlockModal(
                    'Desbloqueie o cofre para gerenciar esta nota protegida.',
                    action
                  );
                  return;
                }
                action();
              };
              return (
                <div
                  key={doc.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {sealed ? (
                      <Lock size={18} style={{ color: 'var(--accent)' }} className="shrink-0" />
                    ) : (
                      <FileText size={18} className="text-[var(--text-muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                        {sealed ? 'Nota bloqueada' : doc.title || 'Sem título'}
                      </div>
                      <div className="text-[0.75rem] text-[var(--text-muted)]">
                        Nota · apagada {doc.deletedAt ? formatRelativeDate(doc.deletedAt) : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={guard(() => restoreDocument(doc.id))}
                      className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <RotateCcw size={16} />
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={guard(() => purgeDocument(doc.id))}
                      aria-label="Excluir permanentemente"
                      title="Excluir permanentemente"
                      className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              );
            })}

            {deletedEntities.map((ent) => {
              const db = state.databases.find((d) => d.id === ent.databaseId);
              return (
                <div
                  key={ent.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <DbIcon
                      size={18}
                      style={{ color: db?.color ?? 'var(--accent)' }}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-[0.9375rem] text-[var(--text-primary)] truncate">
                        {ent.name}
                      </div>
                      <div className="text-[0.75rem] text-[var(--text-muted)]">
                        {db?.name ?? 'Registro'} · apagado{' '}
                        {ent.deletedAt ? formatRelativeDate(ent.deletedAt) : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={() => restoreEntity(ent.id)}
                      className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 rounded-[var(--ds-radius-control)] border text-[0.875rem] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <RotateCcw size={16} />
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => purgeEntity(ent.id)}
                      aria-label="Excluir permanentemente"
                      title="Excluir permanentemente"
                      className="min-w-[48px] min-h-[48px] rounded-[var(--ds-radius-control)] flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={18} />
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
