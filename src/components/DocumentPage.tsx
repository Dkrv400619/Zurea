import React, { useState, useMemo, useRef } from 'react';
import {
  Star,
  Trash2,
  Maximize2,
  Minimize2,
  Lock,
  FileText,
  Database as DbIcon,
  Kanban,
  Table2,
  Clock,
  Columns2,
  Download,
  Upload,
  ListTree,
  Link2,
  FilePlus2,
  Workflow,
  Image as ImageIcon,
  LayoutGrid,
  History,
  RotateCcw,
  BookmarkPlus,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useNavigationStore } from '../store/stores/useNavigationStore';
import {
  getLocalDateStr,
  shiftDateStr,
  useKnowledgeStore,
} from '../store/stores/useKnowledgeStore';
import { useDatabaseStore } from '../store/stores/useDatabaseStore';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useDialog } from '../store/DialogContext';
import { RichTextEditor } from './RichTextEditor';
import { MermaidPanel } from './MermaidPanel';
import { formatRelativeDate } from '../utils/id';
import { getBacklinksForTitle, htmlToMarkdown, stripHtml } from '../utils/backlinks';
import { sanitizeHtml } from '../core/security/sanitize';
import { CoverBanner, CoverPickerPopover } from './NotionMediaPickers';
import { DocumentPropertiesPanel, InheritablePropertySource } from './DocumentPropertiesPanel';
import { Space, WorkspaceState } from '../types/workspace';

const EMOJI_CHOICES = ['🚀', '📄', '📝', '📖', '💡', '🎯', '📌', '⚡', '🧠', '📋', '🔥', '✅'];

export const DocumentPage: React.FC<{ documentId: string; isSecondary?: boolean }> = ({
  documentId,
  isSecondary,
}) => {
  const setRoute = useNavigationStore((s) => s.setRoute);
  const openInSplit = useNavigationStore((s) => s.openInSplit);
  const doc = useKnowledgeStore(
    (s) => s.documents.find((d) => d.id === documentId && !d.deletedAt) ?? null
  );
  const documents = useKnowledgeStore((s) => s.documents);
  const spaces = useKnowledgeStore((s) => s.spaces);
  const fav = useKnowledgeStore((s) =>
    s.favorites.some((f) => f.kind === 'document' && f.id === documentId)
  );
  const createDocument = useKnowledgeStore((s) => s.createDocument);
  const openOrCreateDailyNote = useKnowledgeStore((s) => s.openOrCreateDailyNote);
  const importMarkdownDocument = useKnowledgeStore((s) => s.importMarkdownDocument);
  const updateDocument = useKnowledgeStore((s) => s.updateDocument);
  const deleteDocument = useKnowledgeStore((s) => s.deleteDocument);
  const saveDocumentVersion = useKnowledgeStore((s) => s.saveDocumentVersion);
  const restoreDocumentVersion = useKnowledgeStore((s) => s.restoreDocumentVersion);
  const updateSpace = useKnowledgeStore((s) => s.updateSpace);
  const toggleFavorite = useKnowledgeStore((s) => s.toggleFavorite);
  const entities = useDatabaseStore((s) => s.entities);
  const initialized = useWorkspaceSyncStore((s) => s.initialized);
  const defaultWideDocs = useWorkspaceSyncStore((s) => Boolean(s.settings?.defaultWideDocs));
  const dailyNotesSpaceId = useWorkspaceSyncStore((s) => s.settings?.dailyNotesSpaceId);
  const { showConfirm } = useDialog();

  const [wide, setWide] = useState(() => defaultWideDocs);
  const [showToc, setShowToc] = useState(false);
  const [mermaidOpen, setMermaidOpen] = useState<boolean | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const mdInputRef = useRef<HTMLInputElement | null>(null);

  // Extract headings for Table of Contents (always called before any early return)
  const headings = useMemo(() => {
    if (!doc) return [];
    const matches = [...doc.content.matchAll(/<h([1-3])[^>]*>(.*?)<\/h\1>/gi)];
    return matches.map((m, idx) => ({
      id: `h-${idx}`,
      level: Number(m[1]),
      text: m[2].replace(/<[^>]+>/g, '').trim(),
    }));
  }, [doc?.content]);

  if (!initialized) return null;
  if (!doc) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--text-muted)]">
        Documento não encontrado.
      </div>
    );
  }

  const space = doc.spaceId ? spaces.find((s) => s.id === doc.spaceId) : null;
  const spaceChain: Space[] = [];
  if (space) {
    let cur: Space | undefined = space;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      spaceChain.unshift(cur);
      cur = cur.parentSpaceId
        ? spaces.find((s) => s.id === cur!.parentSpaceId)
        : undefined;
    }
  }
  const parentDoc = doc.parentId
    ? documents.find((d) => d.id === doc.parentId && !d.deletedAt)
    : null;
  const childDocs = documents.filter((d) => d.parentId === doc.id && !d.deletedAt);
  const backlinks = getBacklinksForTitle(doc.title, doc.id, {
    documents,
    entities,
  } as WorkspaceState);

  // Collect inheritable property sources: parent document first, then closest Space -> root Space
  const inheritableSources: InheritablePropertySource[] = [];
  if (parentDoc && (parentDoc.properties ?? []).length > 0) {
    inheritableSources.push({
      id: `doc:${parentDoc.id}`,
      label: parentDoc.title || 'Página pai',
      properties: parentDoc.properties ?? [],
    });
  }
  for (let i = spaceChain.length - 1; i >= 0; i--) {
    const sp = spaceChain[i];
    if ((sp.defaultProperties ?? []).length > 0) {
      inheritableSources.push({
        id: `space:${sp.id}`,
        label: sp.name,
        properties: sp.defaultProperties ?? [],
      });
    }
  }

  const handleExportMd = () => {
    const md = htmlToMarkdown(doc.title || 'Untitled', doc.content);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.title || 'zurea-doc').replace(/[^\w\s-]/g, '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportMd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importMarkdownDocument(doc.spaceId, file.name, reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)]">
      {/* Top Bar */}
      <header
        className="h-11 px-4 flex items-center justify-between border-b shrink-0 text-[13px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-[var(--text-secondary)] min-w-0">
          {doc.isPrivate ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] px-2 py-0.5 rounded bg-[var(--bg-subtle)] shrink-0">
              <Lock size={12} />
              Private
            </span>
          ) : spaceChain.length > 0 ? (
            spaceChain.map((sp, idx) => (
              <React.Fragment key={sp.id}>
                {idx > 0 && <span className="text-[var(--text-muted)]">/</span>}
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'space', id: sp.id, parentDocId: null })}
                  className="inline-flex items-center gap-1 text-[12.5px] shrink-0 hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  <span>{sp.icon ?? '📁'}</span>
                  <span className="hidden sm:inline">{sp.name}</span>
                </button>
              </React.Fragment>
            ))
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] shrink-0">
              <span>📁</span>
              <span className="hidden sm:inline">Space</span>
            </span>
          )}
          {parentDoc && (
            <>
              <span className="text-[var(--text-muted)]">/</span>
              <button
                onClick={() =>
                  space
                    ? setRoute({ page: 'space', id: space.id, parentDocId: parentDoc.id })
                    : setRoute({ page: 'document', id: parentDoc.id })
                }
                className="truncate max-w-[140px] hover:underline hover:text-[var(--text-primary)] cursor-pointer"
              >
                {parentDoc.title}
              </button>
            </>
          )}
          <span className="text-[var(--text-muted)]">/</span>
          <span className="truncate font-medium text-[var(--text-primary)]">
            {doc.title || 'Untitled'}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {doc.isDailyNote && doc.dailyDate && (
            <div
              className="inline-flex items-center rounded-lg border overflow-hidden mr-1"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(shiftDateStr(doc.dailyDate!, -1), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Dia Anterior"
                className="px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <ChevronLeft size={13} />
                <span className="hidden sm:inline">Anterior</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(getLocalDateStr(), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Ir para Hoje"
                className="px-2 py-1 text-[11.5px] font-medium border-x text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <CalendarCheck size={12} style={{ color: 'var(--accent)' }} />
                Hoje
              </button>
              <button
                type="button"
                onClick={() =>
                  openOrCreateDailyNote(shiftDateStr(doc.dailyDate!, 1), {
                    preferredSpaceId: dailyNotesSpaceId,
                  })
                }
                title="Próximo Dia"
                className="px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span className="hidden sm:inline">Próximo</span>
                <ChevronRight size={13} />
              </button>
            </div>
          )}
          <span className="hidden xl:inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)] mr-1">
            <Clock size={12} />
            {formatRelativeDate(doc.updatedAt)}
          </span>
          <button
            type="button"
            onClick={() => {
              const list = doc.versions ?? [];
              setSelectedVersionId(list[0]?.id ?? null);
              setHistoryOpen(true);
            }}
            title="Histórico de edições e versões diárias"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer ${
              historyOpen ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-medium' : 'text-[var(--text-secondary)]'
            }`}
          >
            <History size={14} />
            <span className="hidden sm:inline">Histórico</span>
            {(doc.versions?.length ?? 0) > 0 && (
              <span className="text-[10.5px] px-1 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {doc.versions!.length}
              </span>
            )}
          </button>
          <button
            onClick={() => createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id)}
            title="Criar sub-documento (Nested Doc)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <FilePlus2 size={15} />
          </button>
          <button
            onClick={() => {
              const currentlyVisible = mermaidOpen ?? Boolean(doc.mermaidCode?.trim());
              if (!currentlyVisible && !doc.mermaidCode?.trim()) {
                updateDocument(doc.id, {
                  mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]\n  A --> D[Documento]`,
                });
              }
              setMermaidOpen(!currentlyVisible);
            }}
            title="Editor de Diagrama Mermaid"
            className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              (mermaidOpen ?? Boolean(doc.mermaidCode?.trim()))
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Workflow size={15} />
          </button>
          <button
            onClick={() => setShowToc((t) => !t)}
            title="Sumário (Table of Contents)"
            className={`p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
              showToc ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <ListTree size={15} />
          </button>
          <button
            onClick={handleExportMd}
            title="Exportar como Markdown (.md)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Download size={14} />
          </button>
          <button
            onClick={() => mdInputRef.current?.click()}
            title="Importar Markdown (.md)"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Upload size={14} />
          </button>
          <input
            ref={mdInputRef}
            type="file"
            accept=".md,text/markdown,text/plain"
            onChange={handleImportMd}
            className="hidden"
          />
          {!isSecondary && (
            <button
              onClick={() => openInSplit({ page: 'document', id: doc.id })}
              title="Abrir no painel lateral (Multi-Panel)"
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Columns2 size={15} />
            </button>
          )}
          <button
            onClick={() => toggleFavorite({ kind: 'document', id: doc.id })}
            title={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <Star size={15} className={fav ? 'text-amber-500 fill-amber-500' : ''} />
          </button>
          <button
            onClick={() => setWide((w) => !w)}
            title={wide ? 'Largura padrão' : 'Largura expandida'}
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button
            onClick={() => deleteDocument(doc.id)}
            title="Mover para Lixeira"
            className="p-1.5 rounded-md hover:bg-red-500/10 hover:text-red-500 text-[var(--text-secondary)] cursor-pointer"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      {/* Main Editor Canvas + optional TOC sidebar */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          {doc.coverUrl && (
            <CoverBanner
              coverUrl={doc.coverUrl}
              heightClass="h-36 sm:h-44"
              onChangeCover={() => setCoverPickerOpen(true)}
              onRemoveCover={() => updateDocument(doc.id, { coverUrl: undefined })}
            />
          )}
          <div className="px-4 sm:px-10 py-5 sm:py-8">
          <div className={`mx-auto transition-all ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
            {!doc.coverUrl && (
              <div className="mb-1 opacity-60 hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => setCoverPickerOpen(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)] cursor-pointer"
                >
                  <ImageIcon size={13} />
                  Adicionar capa
                </button>
              </div>
            )}
            {/* Title + Emoji Picker */}
            <div className="flex items-center gap-3 mb-4 relative">
              <button
                type="button"
                onClick={() => setEmojiOpen((o) => !o)}
                title="Alterar ícone"
                className="text-3xl leading-none p-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                {doc.icon || '📄'}
              </button>
              {emojiOpen && (
                <div
                  className="absolute top-12 left-0 z-20 p-2 rounded-xl border grid grid-cols-6 gap-1"
                  style={{
                    background: 'var(--toolbar-bg)',
                    borderColor: 'var(--toolbar-border)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        updateDocument(doc.id, { icon: em });
                        setEmojiOpen(false);
                      }}
                      className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-[var(--bg-hover)] text-lg cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
              <input
                type="text"
                value={doc.title}
                onChange={(e) => updateDocument(doc.id, { title: e.target.value })}
                placeholder="Untitled"
                className="flex-1 min-w-0 text-3xl sm:text-[34px] font-bold tracking-tight bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            {/* Notion-style Note Properties */}
            <DocumentPropertiesPanel
              properties={doc.properties ?? []}
              updatedAt={doc.updatedAt}
              onChange={(properties) => updateDocument(doc.id, { properties })}
              inheritableSources={inheritableSources}
              spaceName={space?.name}
              onSaveAsSpaceDefault={
                space
                  ? () => {
                      const schema = (doc.properties ?? []).map((p) => ({
                        ...p,
                        value:
                          p.type === 'multi-select'
                            ? []
                            : p.type === 'checkbox'
                              ? false
                              : null,
                        inheritedFrom: undefined,
                      }));
                      updateSpace(space.id, { defaultProperties: schema });
                    }
                  : undefined
              }
            />

            {/* Nested Sub-documents */}
            {childDocs.length > 0 && (
              <div className="mb-6 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Subpáginas ({childDocs.length})
                  </span>
                  {space && (
                    <button
                      type="button"
                      onClick={() => setRoute({ page: 'space', id: space.id, parentDocId: doc.id })}
                      className="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <LayoutGrid size={12} />
                      Ver em galeria / lista
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {childDocs.map((child) => (
                    <button
                      key={child.id}
                      onClick={() => {
                        const hasGrandChildren = documents.some(
                          (d) => d.parentId === child.id && !d.deletedAt
                        );
                        if (hasGrandChildren && space) {
                          setRoute({ page: 'space', id: space.id, parentDocId: child.id });
                        } else {
                          setRoute({ page: 'document', id: child.id });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span>{child.icon || '📄'}</span>
                      <span>{child.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Fibery-inspired visual concept diagram on Getting Started */}
            {doc.id === 'doc-getting-started' && (
              <div
                className="mb-7 p-6 rounded-xl border flex flex-col sm:flex-row items-center justify-center gap-6"
                style={{
                  background: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="px-5 py-4 rounded-xl border flex flex-col items-center gap-2"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Space
                  </span>
                  <div className="flex items-center gap-5">
                    <div className="flex flex-col items-center gap-1">
                      <FileText size={24} className="text-[var(--text-primary)]" />
                      <span className="text-[11px] font-medium">Document</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Table2 size={24} className="text-[var(--text-primary)]" />
                      <span className="text-[11px] font-medium">7 Views</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <DbIcon size={24} style={{ color: 'var(--accent)' }} />
                      <span className="text-[11px] font-medium">Database</span>
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-col items-center text-[11px] font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>← Connect →</span>
                  <span className="text-[10px] text-[var(--text-muted)] font-normal">
                    Relations · [[Backlinks]]
                  </span>
                </div>

                <div
                  className="px-5 py-4 rounded-xl border flex flex-col items-center gap-2"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Visual & Graph
                  </span>
                  <div className="flex items-center gap-5">
                    <div className="flex flex-col items-center gap-1">
                      <DbIcon size={24} className="text-indigo-500" />
                      <span className="text-[11px] font-medium">Graph</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Kanban size={24} className="text-emerald-500" />
                      <span className="text-[11px] font-medium">Whiteboard</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Live Mermaid Diagram Editor */}
            {(mermaidOpen ?? Boolean(doc.mermaidCode?.trim())) && (
              <MermaidPanel
                code={doc.mermaidCode ?? ''}
                onChange={(mermaidCode) => updateDocument(doc.id, { mermaidCode })}
                onDelete={() => {
                  updateDocument(doc.id, { mermaidCode: '' });
                  setMermaidOpen(false);
                }}
                onClose={() => setMermaidOpen(false)}
              />
            )}

            {/* Rich Text Editor */}
            <RichTextEditor
              docKey={doc.id}
              content={doc.content}
              onChange={(html) => updateDocument(doc.id, { content: html })}
              onOpenMermaid={() => {
                if (!doc.mermaidCode?.trim()) {
                  updateDocument(doc.id, {
                    mermaidCode: `flowchart LR\n  A[Espaço] --> B[Banco de Dados]\n  B --> C[Tabela / Kanban / Calendário]`,
                  });
                }
                setMermaidOpen(true);
              }}
              onCreateSubDocument={() =>
                createDocument(doc.spaceId, 'Sub-documento', '📄', doc.id)
              }
            />

            {/* Backlinks Footer (Fibery "Referenced X times" + Obsidian Backlinks) */}
            <div className="mt-8 pt-5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--text-secondary)] mb-3">
                <Link2 size={14} />
                <span>
                  Referenced {backlinks.length} {backlinks.length === 1 ? 'time' : 'times'} (Backlinks)
                </span>
              </div>
              {backlinks.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Nenhuma referência ainda. Use <code>[[{doc.title}]]</code> em qualquer página para criar um link bidirecional.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {backlinks.map((ref) => (
                    <button
                      key={`${ref.sourceKind}-${ref.sourceId}`}
                      onClick={() => setRoute(ref.route)}
                      className="p-3 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                        <span>{ref.sourceIcon}</span>
                        <span className="truncate">{ref.sourceTitle}</span>
                      </div>
                      {ref.snippet && (
                        <p className="text-[11.5px] text-[var(--text-muted)] mt-1 line-clamp-2">
                          {ref.snippet}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>

        {/* Optional Table of Contents Sidebar */}
        {showToc && (
          <aside
            className="w-56 shrink-0 border-l p-4 overflow-y-auto hidden md:block"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
              Sumário
            </div>
            {headings.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">
                Adicione títulos (H1, H2, H3) com <code>/</code> para gerar o sumário automaticamente.
              </p>
            ) : (
              <div className="space-y-1.5">
                {headings.map((h) => (
                  <div
                    key={h.id}
                    className="text-[12.5px] text-[var(--text-secondary)] truncate"
                    style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                  >
                    {h.text}
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {coverPickerOpen && (
        <CoverPickerPopover
          currentCover={doc.coverUrl}
          onSelect={(coverUrl) => updateDocument(doc.id, { coverUrl })}
          onClose={() => setCoverPickerOpen(false)}
        />
      )}

      {/* Daily Version History Modal / Drawer */}
      {historyOpen && (() => {
        const versions = doc.versions ?? [];
        const activeVer =
          versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setHistoryOpen(false);
            }}
          >
            <div
              className="w-full max-w-4xl h-[80vh] rounded-2xl border overflow-hidden flex flex-col"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              {/* Modal Header */}
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <History size={16} style={{ color: 'var(--accent)' }} />
                  <h2 className="font-semibold text-[14.5px] text-[var(--text-primary)] truncate">
                    Histórico de Versões — {doc.title || 'Sem título'}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => saveDocumentVersion(doc.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <BookmarkPlus size={13} />
                    Salvar versão agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Body: Responsive (Stacked on mobile / Side-by-side on desktop) */}
              <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                {/* Version List */}
                <aside
                  className="w-full md:w-72 max-h-44 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r overflow-y-auto p-2.5 space-y-1"
                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Snapshots diários & manuais ({versions.length})
                  </div>
                  {versions.length === 0 ? (
                    <div className="px-2 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
                      Nenhuma versão salva ainda. Edite a nota ou clique em &quot;Salvar versão agora&quot;.
                    </div>
                  ) : (
                    versions.map((ver) => {
                      const isSelected = activeVer?.id === ver.id;
                      const words = stripHtml(ver.content)
                        .split(/\s+/)
                        .filter(Boolean).length;
                      const dt = new Date(ver.savedAt);
                      const dateLabel = dt.toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      });
                      const timeLabel = dt.toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <button
                          key={ver.id}
                          type="button"
                          onClick={() => setSelectedVersionId(ver.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                              : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[12.5px] font-semibold">
                            <span>{dateLabel}</span>
                            <span className="text-[11px] font-normal opacity-75">{timeLabel}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5 text-[11px] text-[var(--text-muted)]">
                            <span className="truncate">
                              {ver.manual ? ver.label || 'Manual' : 'Versão diária'}
                            </span>
                            <span className="shrink-0">{words} pal.</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </aside>

                {/* Selected Version Preview */}
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                  {activeVer ? (
                    <>
                      <div
                        className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[16px] text-[var(--text-primary)] truncate">
                            {activeVer.title || 'Sem título'}
                          </div>
                          <div className="text-[11.5px] text-[var(--text-muted)]">
                            Salvo em {new Date(activeVer.savedAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await showConfirm({
                              title: 'Restaurar versão',
                              message: `Deseja reverter esta nota para a versão de ${new Date(
                                activeVer.savedAt
                              ).toLocaleString('pt-BR')}? Um backup da versão atual será salvo automaticamente.`,
                              confirmLabel: 'Restaurar versão',
                            });
                            if (ok) {
                              restoreDocumentVersion(doc.id, activeVer.id);
                              setHistoryOpen(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-white cursor-pointer"
                          style={{ background: 'var(--accent)' }}
                        >
                          <RotateCcw size={13} />
                          Restaurar esta versão
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto px-6 py-5">
                        <div
                          className="zurea-editor max-w-2xl mx-auto"
                          style={{ paddingLeft: 0 }}
                          dangerouslySetInnerHTML={{
                            __html: sanitizeHtml(activeVer.content || '<p>Página vazia.</p>'),
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                      Selecione uma versão à esquerda para visualizar.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
