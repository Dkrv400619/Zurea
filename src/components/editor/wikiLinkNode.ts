import { InputRule, Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React from 'react';
import { useKnowledgeStore } from '../../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../../store/stores/useDatabaseStore';
import { useNavigationStore } from '../../store/stores/useNavigationStore';
import { useVaultStore } from '../../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../../core/security/vaultCrypto';

export type WikiLinkTargetType = 'document' | 'entity';

export interface WikiLinkAttrs {
  targetId: string | null;
  targetType: WikiLinkTargetType;
  label: string;
  alias: string | null;
}

export function normalizeWikiLookup(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function resolveCurrentSpaceId(): string | null {
  const route = useNavigationStore.getState().route;
  if (route.page === 'document') {
    const curDoc = useKnowledgeStore.getState().documents.find((d) => d.id === route.id);
    if (curDoc) return curDoc.spaceId;
  } else if (route.page === 'space') {
    return route.id;
  } else if (route.page === 'entity') {
    const ent = useDatabaseStore.getState().entities.find((e) => e.id === route.id);
    if (ent) {
      const db = useDatabaseStore.getState().databases.find((d) => d.id === ent.databaseId);
      if (db) return db.spaceId;
    }
  }
  return null;
}

const WikiLinkChipView: React.FC<NodeViewProps> = ({ node, selected }) => {
  const targetId = (node.attrs.targetId as string | null) ?? null;
  const targetType = ((node.attrs.targetType as WikiLinkTargetType) || 'document') as WikiLinkTargetType;
  const fallbackLabel = String(node.attrs.label || 'Sem título');
  const alias = (node.attrs.alias as string | null) || null;

  const doc = useKnowledgeStore((s) =>
    targetType === 'document' && targetId
      ? s.documents.find((d) => d.id === targetId) ?? null
      : null
  );
  const spaces = useKnowledgeStore((s) => s.spaces);
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);
  const entity = useDatabaseStore((s) =>
    targetType === 'entity' && targetId
      ? s.entities.find((e) => e.id === targetId) ?? null
      : null
  );

  const isSealed =
    targetType === 'document' && isItemLockedAndSealed(doc, spaces, isVaultUnlocked);
  const isDocActive = Boolean(doc && !doc.deletedAt);
  const isEntityActive = Boolean(entity && !entity.deletedAt);
  const isActive = targetType === 'document' ? isDocActive : isEntityActive;

  const liveTitle = isSealed
    ? 'Conteúdo bloqueado 🔒'
    : targetType === 'document'
      ? isDocActive
        ? doc!.title || 'Sem título'
        : fallbackLabel
      : isEntityActive
        ? entity!.name || 'Entidade'
        : fallbackLabel;

  const displayText = isSealed ? 'Conteúdo bloqueado 🔒' : alias || liveTitle;
  const icon =
    targetType === 'document'
      ? isDocActive
        ? doc!.icon || '📄'
        : '⚠️'
      : isEntityActive
        ? entity!.icon || '🔷'
        : '⚠️';

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!targetId || !isActive) return;
    const nextRoute =
      targetType === 'entity'
        ? ({ page: 'entity', id: targetId } as const)
        : ({ page: 'document', id: targetId } as const);
    if (e.shiftKey) {
      useNavigationStore.getState().openInSplit(nextRoute);
    } else if (e.ctrlKey || e.metaKey) {
      useNavigationStore.getState().navigateTo(nextRoute, { openInNewTab: true });
    } else {
      useNavigationStore.getState().navigateTo(nextRoute);
    }
  };

  const handleAuxClick = (e: React.MouseEvent) => {
    if (e.button !== 1 || !targetId || !isActive) return;
    e.preventDefault();
    e.stopPropagation();
    const nextRoute =
      targetType === 'entity'
        ? ({ page: 'entity', id: targetId } as const)
        : ({ page: 'document', id: targetId } as const);
    useNavigationStore.getState().navigateTo(nextRoute, { openInNewTab: true });
  };

  return React.createElement(
    NodeViewWrapper,
    {
      as: 'span',
      className: 'inline-block max-w-full align-baseline mx-0.5',
      contentEditable: false,
    },
    React.createElement(
      'button',
      {
        type: 'button',
        onClick: handleClick,
        onAuxClick: handleAuxClick,
        title: isActive
          ? `${liveTitle} (Clique: abrir · Ctrl+Clique: nova aba · Shift+Clique: painel lateral)`
          : `${fallbackLabel} (Página removida ou arquivada)`,
        className: `inline-flex items-center gap-1 max-w-full min-w-0 px-1.5 py-0.5 rounded-md text-[0.92em] font-medium leading-snug transition-colors align-baseline ${
          isActive
            ? 'cursor-pointer hover:brightness-95'
            : 'cursor-not-allowed opacity-70 line-through border border-dashed'
        } ${selected ? 'ring-2 ring-[var(--accent)]' : ''}`,
        style: isActive
          ? {
              background: 'var(--accent-soft)',
              color: 'var(--text-active)',
            }
          : {
              background: 'var(--bg-subtle)',
              color: 'var(--text-muted)',
              borderColor: 'var(--border-strong)',
            },
      },
      React.createElement('span', { className: 'text-[0.88em] leading-none select-none shrink-0' }, icon),
      React.createElement('span', { className: 'truncate max-w-[min(260px,calc(100vw-6.5rem))]' }, displayText)
    )
  );
};

export const WikiLinkNode = Node.create({
  name: 'wikiLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      targetId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-target-id') || null,
        renderHTML: (attrs) => (attrs.targetId ? { 'data-target-id': attrs.targetId } : {}),
      },
      targetType: {
        default: 'document',
        parseHTML: (el) =>
          el.getAttribute('data-target-type') === 'entity' ? 'entity' : 'document',
        renderHTML: (attrs) => ({
          'data-target-type': attrs.targetType === 'entity' ? 'entity' : 'document',
        }),
      },
      label: {
        default: '',
        parseHTML: (el) =>
          el.getAttribute('data-fallback-label') ||
          el.getAttribute('data-label') ||
          (el.textContent || '').replace(/^\[\[|\]\]$/g, '').split('|')[0].trim(),
        renderHTML: (attrs) => ({
          'data-label': String(attrs.label || ''),
          'data-fallback-label': String(attrs.label || ''),
        }),
      },
      alias: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-alias') || null,
        renderHTML: (attrs) => (attrs.alias ? { 'data-alias': attrs.alias } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-wiki-link]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = String(node.attrs.label || '');
    const alias = node.attrs.alias ? String(node.attrs.alias) : null;
    const text = alias ? `[[${label}|${alias}]]` : `[[${label}]]`;
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-wiki-link': '',
        class: 'zurea-wiki-link',
      }),
      text,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(WikiLinkChipView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^\[\]]+)\]\]$/,
        handler: ({ state, range, match }) => {
          const rawInner = (match[1] || '').trim();
          if (!rawInner) return null;

          const [rawTargetPart, rawAliasPart] = rawInner.split('|');
          const cleanTarget = (rawTargetPart || '').split('#')[0].trim();
          const alias = rawAliasPart?.trim() || null;
          if (!cleanTarget) return null;

          const normTarget = normalizeWikiLookup(cleanTarget);
          const { documents, createDocument } = useKnowledgeStore.getState();
          const { entities } = useDatabaseStore.getState();

          let targetId: string | null = null;
          let targetType: WikiLinkTargetType = 'document';
          let label = cleanTarget;

          const matchedDoc = documents.find(
            (d) => !d.deletedAt && normalizeWikiLookup(d.title || '') === normTarget
          );
          if (matchedDoc) {
            targetId = matchedDoc.id;
            targetType = 'document';
            label = matchedDoc.title || cleanTarget;
          } else {
            const matchedEntity = entities.find(
              (e) => !e.deletedAt && normalizeWikiLookup(e.name || '') === normTarget
            );
            if (matchedEntity) {
              targetId = matchedEntity.id;
              targetType = 'entity';
              label = matchedEntity.name;
            } else {
              const created = createDocument(resolveCurrentSpaceId(), cleanTarget, '📄', null, {
                navigate: false,
              });
              targetId = created.id;
              targetType = 'document';
              label = created.title;
            }
          }

          const node = this.type.create({
            targetId,
            targetType,
            label,
            alias,
          });

          state.tr.replaceWith(range.from, range.to, [node, state.schema.text(' ')]);
        },
      }),
    ];
  },
});
