import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import { ArrowRight, Clock, Database as DbIcon, FileWarning, Sparkles, Trash2 } from 'lucide-react';
import { useKnowledgeStore } from '../../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { useNavigationStore } from '../../store/stores/useNavigationStore';
import { useVaultStore } from '../../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../../core/security/vaultCrypto';
import { stripHtml } from '../../utils/backlinks';
import { formatRelativeDate } from '../../utils/id';

export type PageCardStyle = 'compact' | 'detailed' | 'accent';

function normalizeCardStyle(raw: unknown): PageCardStyle {
  if (raw === 'compact' || raw === 'detailed' || raw === 'accent') return raw;
  return 'detailed';
}

const PageCardNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, deleteNode }) => {
  const targetId = (node.attrs.targetId as string | null) || null;
  const targetType = node.attrs.targetType === 'entity' ? 'entity' : 'document';
  const fallbackTitle = String(node.attrs.fallbackTitle || 'Subpágina');
  const cardStyle = normalizeCardStyle(node.attrs.cardStyle);

  const doc = useKnowledgeStore((s) =>
    targetType === 'document' && targetId
      ? s.documents.find((d) => d.id === targetId && !d.deletedAt) ?? null
      : null
  );
  const spaces = useKnowledgeStore((s) => s.spaces);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const openUnlockModal = useVaultStore((s) => s.openUnlockModal);
  const entity = useDatabaseStore((s) =>
    targetType === 'entity' && targetId
      ? s.entities.find((e) => e.id === targetId && !e.deletedAt) ?? null
      : null
  );
  const databases = useDatabaseStore((s) => s.databases);
  const navigateTo = useNavigationStore((s) => s.navigateTo);

  const isSealed =
    targetType === 'document' && isItemLockedAndSealed(doc, spaces, isVaultUnlocked);
  const target = targetType === 'document' ? doc : entity;
  const isMissing = !target;

  const title = isSealed
    ? 'Conteúdo bloqueado 🔒'
    : target
      ? targetType === 'document'
        ? doc!.title || 'Sem título'
        : entity!.name || 'Sem nome'
      : fallbackTitle;

  const icon = isSealed
    ? '🔒'
    : target
      ? targetType === 'document'
        ? doc!.icon || '📄'
        : entity!.icon || '🗂️'
      : '📄';

  const containerLabel = isSealed
    ? 'Cofre Bloqueado'
    : target
      ? targetType === 'document'
        ? doc!.spaceId
          ? spaces.find((sp) => sp.id === doc!.spaceId)?.name ?? 'Espaço'
          : 'Privado'
        : databases.find((db) => db.id === entity!.databaseId)?.name ?? 'Base de dados'
      : null;

  const updatedAt = isSealed ? null : target ? target.updatedAt : null;
  const preview = isSealed ? '' : target ? stripHtml(target.content || '').slice(0, 180) : '';

  const cover = isSealed
    ? null
    : targetType === 'document' && doc
      ? doc.cover ??
        (doc.coverUrl
          ? {
              type: doc.coverUrl.startsWith('linear-gradient')
                ? ('gradient' as const)
                : doc.coverUrl.startsWith('#')
                  ? ('solid' as const)
                  : ('image' as const),
              value: doc.coverUrl,
              positionY: 50,
            }
          : null)
      : targetType === 'entity' && entity?.coverUrl
        ? { type: 'image' as const, value: entity.coverUrl, positionY: 50 }
        : null;

  const handleOpen = (e?: React.MouseEvent) => {
    if (!targetId || isMissing) return;
    if (isSealed) {
      openUnlockModal('Desbloqueie o cofre para abrir esta subpágina.');
      return;
    }
    const openInNewTab = Boolean(e && (e.ctrlKey || e.metaKey || e.button === 1));
    if (targetType === 'document') {
      navigateTo({ page: 'document', id: targetId }, { openInNewTab });
    } else {
      navigateTo({ page: 'entity', id: targetId }, { openInNewTab });
    }
  };

  if (isMissing) {
    return (
      <NodeViewWrapper
        className="zurea-page-card my-2.5 rounded-xl border border-dashed px-3.5 py-2.5 flex items-center justify-between gap-2 select-none"
        style={{
          borderColor: 'var(--border-strong)',
          background: 'var(--bg-subtle)',
        }}
        contentEditable={false}
      >
        <div className="flex items-center gap-2 min-w-0 text-[13px] text-[var(--text-muted)]">
          <FileWarning size={15} className="shrink-0 opacity-75" />
          <span className="truncate line-through">{fallbackTitle}</span>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 shrink-0">
            Referência ausente
          </span>
        </div>
        <button
          type="button"
          onClick={() => deleteNode()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
        >
          <Trash2 size={12} /> Remover
        </button>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      className="zurea-page-card group/card relative my-3 select-none"
      data-page-card="true"
      data-card-style={cardStyle}
      contentEditable={false}
    >
      {/* Discreet Hover Style Switcher */}
      <div
        className="absolute top-2 right-2 z-20 flex items-center gap-0.5 p-0.5 rounded-lg border backdrop-blur-md opacity-0 group-hover/card:opacity-100 focus-within:opacity-100 transition-opacity shadow-xs"
        style={{
          background: 'color-mix(in srgb, var(--toolbar-bg) 90%, transparent)',
          borderColor: 'var(--toolbar-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {(
          [
            { id: 'compact', label: 'Compacto' },
            { id: 'detailed', label: 'Detalhado' },
            { id: 'accent', label: 'Destaque' },
          ] as const
        ).map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => updateAttributes({ cardStyle: st.id })}
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer ${
              cardStyle === st.id
                ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {st.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => deleteNode()}
          title="Remover cartão"
          className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
        >
          <Trash2 size={11.5} />
        </button>
      </div>

      {/* COMPACT STYLE */}
      {cardStyle === 'compact' && (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => handleOpen(e)}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              handleOpen(e);
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
          className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border hover:border-[var(--accent)] transition-all cursor-pointer"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[18px] leading-none shrink-0">{icon}</span>
            <span className="font-semibold text-[13.5px] text-[var(--text-primary)] truncate">
              {title}
            </span>
            {containerLabel && (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] shrink-0"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                {targetType === 'entity' && <DbIcon size={10} />}
                {containerLabel}
              </span>
            )}
          </div>
          <ArrowRight
            size={15}
            className="text-[var(--text-muted)] group-hover/card:translate-x-0.5 transition-transform shrink-0"
          />
        </div>
      )}

      {/* DETAILED STYLE (Craft Editorial Card) */}
      {cardStyle === 'detailed' && (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => handleOpen(e)}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              handleOpen(e);
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
          className="rounded-2xl border overflow-hidden hover:border-[var(--accent)] transition-all cursor-pointer"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {cover && (
            <div className="h-20 w-full overflow-hidden">
              {cover.type === 'image' ? (
                <img
                  src={cover.value}
                  alt=""
                  className="w-full h-full object-cover"
                  style={{ objectPosition: `50% ${cover.positionY ?? 50}%` }}
                />
              ) : (
                <div className="w-full h-full" style={{ background: cover.value }} />
              )}
            </div>
          )}
          <div className="p-4 space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="text-[20px] leading-none shrink-0">{icon}</span>
              <h4 className="font-bold text-[15px] text-[var(--text-primary)] truncate m-0">
                {title}
              </h4>
            </div>
            {preview ? (
              <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)] line-clamp-2 m-0">
                {preview}
              </p>
            ) : (
              <p className="text-[12px] italic text-[var(--text-muted)] m-0">
                Página vazia — clique para abrir e começar a escrever.
              </p>
            )}
            <div className="pt-1 flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
              <div className="flex items-center gap-2 min-w-0">
                {containerLabel && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full truncate"
                    style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {targetType === 'entity' && <DbIcon size={10} />}
                    {containerLabel}
                  </span>
                )}
                {updatedAt && (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Clock size={11} />
                    {formatRelativeDate(updatedAt)}
                  </span>
                )}
              </div>
              <span
                className="inline-flex items-center gap-1 font-medium shrink-0"
                style={{ color: 'var(--accent)' }}
              >
                Abrir <ArrowRight size={12} />
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ACCENT STYLE */}
      {cardStyle === 'accent' && (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => handleOpen(e)}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              handleOpen(e);
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
          className="rounded-2xl border p-4 transition-all cursor-pointer hover:brightness-95 dark:hover:brightness-110"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'color-mix(in srgb, var(--accent) 32%, transparent)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[19px] leading-none">{icon}</span>
                <span className="font-bold text-[15px] text-[var(--text-primary)] truncate">
                  {title}
                </span>
                <Sparkles size={13} style={{ color: 'var(--accent)' }} className="shrink-0" />
              </div>
              {preview && (
                <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)] line-clamp-2 m-0">
                  {preview}
                </p>
              )}
              {containerLabel && (
                <div className="text-[11px] font-medium" style={{ color: 'var(--text-active)' }}>
                  {containerLabel} {updatedAt ? `· ${formatRelativeDate(updatedAt)}` : ''}
                </div>
              )}
            </div>
            <ArrowRight
              size={16}
              className="mt-1 shrink-0 group-hover/card:translate-x-0.5 transition-transform"
              style={{ color: 'var(--accent)' }}
            />
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const PageCardNode = Node.create({
  name: 'pageCard',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      targetId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-target-id') || null,
        renderHTML: (attrs) => (attrs.targetId ? { 'data-target-id': String(attrs.targetId) } : {}),
      },
      targetType: {
        default: 'document',
        parseHTML: (el) => (el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document'),
        renderHTML: (attrs) => ({
          'data-target-type': attrs.targetType === 'entity' ? 'entity' : 'document',
        }),
      },
      fallbackTitle: {
        default: 'Subpágina',
        parseHTML: (el) =>
          el.getAttribute('data-fallback-title') || el.textContent?.trim() || 'Subpágina',
        renderHTML: (attrs) => ({
          'data-fallback-title': String(attrs.fallbackTitle || 'Subpágina'),
        }),
      },
      cardStyle: {
        default: 'detailed',
        parseHTML: (el) => normalizeCardStyle(el.getAttribute('data-card-style')),
        renderHTML: (attrs) => ({ 'data-card-style': normalizeCardStyle(attrs.cardStyle) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-page-card]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const title = String(HTMLAttributes['data-fallback-title'] || 'Subpágina');
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-page-card': 'true',
        class: 'zurea-page-card-static',
      }),
      title,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageCardNodeView);
  },
});
