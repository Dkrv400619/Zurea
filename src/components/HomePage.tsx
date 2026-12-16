import React, { useRef, useState } from 'react';
import {
  FileText,
  Database as DbIcon,
  Kanban,
  Table2,
  List,
  Star,
  Plus,
  Search,
  Clock,
  Package,
  FolderInput,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { formatRelativeDate } from '../utils/id';

export const HomePage: React.FC = () => {
  const {
    state,
    setRoute,
    setSearchOpen,
    createDocument,
    exportObsidianVault,
    importObsidianVault,
  } = useWorkspace();
  const { showAlert } = useDialog();
  const [vaultMenuOpen, setVaultMenuOpen] = useState(false);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  if (!state) return null;

  const handleImportZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importObsidianVault(file);
    e.target.value = '';
    setVaultMenuOpen(false);
    await showAlert({
      title: res.documents + res.whiteboards > 0 ? 'Vault Obsidian importado!' : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} canvas e ${res.spaces} novos Spaces foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado no arquivo .zip.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const handleImportFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = await importObsidianVault(files);
    e.target.value = '';
    setVaultMenuOpen(false);
    await showAlert({
      title: res.documents + res.whiteboards > 0 ? 'Pasta do Obsidian importada!' : 'Nenhum arquivo encontrado',
      message:
        res.documents + res.whiteboards > 0
          ? `${res.documents} notas, ${res.whiteboards} canvas e ${res.spaces} novos Spaces foram adicionados ao seu workspace.`
          : 'Nenhum arquivo .md ou .canvas foi encontrado na pasta selecionada.',
      variant: res.documents + res.whiteboards > 0 ? 'success' : 'error',
    });
  };

  const recentDocs = [...state.documents]
    .filter((d) => !d.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const recentEntities = [...state.entities]
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] px-6 sm:px-10 py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Bem-vindo ao {state.workspaceName}
            </h1>
            <p className="text-[13.5px] text-[var(--text-secondary)] mt-1">
              {state.spaces.length} Spaces · {state.databases.length} Databases ·{' '}
              {state.documents.filter((d) => !d.deletedAt).length} Documentos ·{' '}
              {state.entities.filter((e) => !e.deletedAt).length} Registros (salvo localmente)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Search size={14} />
              <span>Buscar</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-mono">
                Ctrl K
              </kbd>
            </button>
            <div className="relative">
              <button
                onClick={() => setVaultMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FolderInput size={14} className="text-purple-500" />
                <span>Importar Obsidian</span>
              </button>
              {vaultMenuOpen && (
                <div
                  className="absolute right-0 top-11 z-30 w-56 p-1.5 rounded-xl border shadow-lg space-y-0.5"
                  style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--toolbar-border)' }}
                >
                  <button
                    onClick={() => zipInputRef.current?.click()}
                    className="w-full text-left px-3 py-2 rounded-lg text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    📦 Importar Vault (.zip)
                  </button>
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className="w-full text-left px-3 py-2 rounded-lg text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    📁 Importar Pasta do Vault
                  </button>
                </div>
              )}
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={handleImportZip}
                className="hidden"
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                onChange={handleImportFolder}
                className="hidden"
              />
            </div>
            <button
              onClick={() => exportObsidianVault()}
              title="Exportar workspace inteiro como Vault do Obsidian (.zip com .md + .canvas)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Package size={14} className="text-purple-500" />
              <span>Exportar Vault</span>
            </button>
            <button
              onClick={() => createDocument(state.spaces[0]?.id ?? null, 'New document')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white cursor-pointer whitespace-nowrap"
              style={{ background: 'var(--accent)' }}
            >
              <Plus size={15} />
              <span>Novo Documento</span>
            </button>
          </div>
        </div>

        {/* Favorites */}
        {state.favorites.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Star size={13} className="text-amber-500 fill-amber-500" />
              Favoritos
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.favorites.map((fav) => {
                if (fav.kind === 'document') {
                  const doc = state.documents.find((d) => d.id === fav.id);
                  if (!doc) return null;
                  return (
                    <button
                      key={`doc-${doc.id}`}
                      onClick={() => setRoute({ page: 'document', id: doc.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="text-xl">{doc.icon || '📄'}</span>
                      <div className="min-w-0">
                        <div className="font-medium text-[13.5px] text-[var(--text-primary)] truncate">
                          {doc.title}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)]">Document</div>
                      </div>
                    </button>
                  );
                }
                if (fav.kind === 'view') {
                  const v = state.views.find((x) => x.id === fav.id);
                  if (!v) return null;
                  const Icon = v.type === 'board' ? Kanban : v.type === 'list' ? List : Table2;
                  return (
                    <button
                      key={`view-${v.id}`}
                      onClick={() => setRoute({ page: 'view', id: v.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--accent)]">
                        <Icon size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-[13.5px] text-[var(--text-primary)] truncate">
                          {v.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] capitalize">
                          {v.type} View
                        </div>
                      </div>
                    </button>
                  );
                }
                if (fav.kind === 'entity') {
                  const e = state.entities.find((x) => x.id === fav.id);
                  if (!e) return null;
                  return (
                    <button
                      key={`ent-${e.id}`}
                      onClick={() => setRoute({ page: 'entity', id: e.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        <FileText size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-[13.5px] text-[var(--text-primary)] truncate">
                          {e.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)]">Entity</div>
                      </div>
                    </button>
                  );
                }
                return null;
              })}
            </div>
          </section>
        )}

        {/* Recent Documents & Entities */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Clock size={13} />
              Documentos Recentes
            </h2>
            <div
              className="rounded-xl border divide-y"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {recentDocs.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => setRoute({ page: 'document', id: doc.id })}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span>{doc.icon || '📄'}</span>
                    <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {doc.title}
                    </span>
                  </span>
                  <span className="text-[11.5px] text-[var(--text-muted)] shrink-0 ml-2">
                    {formatRelativeDate(doc.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <DbIcon size={13} />
              Registros Recentes
            </h2>
            <div
              className="rounded-xl border divide-y"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {recentEntities.map((ent) => {
                const db = state.databases.find((d) => d.id === ent.databaseId);
                return (
                  <button
                    key={ent.id}
                    onClick={() => setRoute({ page: 'entity', id: ent.id })}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: db?.color ?? '#94A3B8' }}
                      />
                      <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                        {ent.name}
                      </span>
                    </span>
                    <span className="text-[11.5px] text-[var(--text-muted)] shrink-0 ml-2">
                      {db?.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Spaces Grid */}
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Spaces
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {state.spaces.map((sp) => {
              const dbs = state.databases.filter((d) => d.spaceId === sp.id);
              const docs = state.documents.filter((d) => d.spaceId === sp.id);
              const views = state.views.filter((v) => v.spaceId === sp.id);
              return (
                <div
                  key={sp.id}
                  onClick={() => {
                    if (views[0]) setRoute({ page: 'view', id: views[0].id });
                    else if (docs[0]) setRoute({ page: 'document', id: docs[0].id });
                    else if (dbs[0]) setRoute({ page: 'database', id: dbs[0].id, tab: 'fields' });
                  }}
                  className="p-4 rounded-xl border hover:border-[var(--accent)] transition-colors cursor-pointer space-y-2"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{sp.icon}</span>
                    <span className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                      {sp.name}
                    </span>
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">
                    {dbs.length} DBs · {views.length} Views · {docs.length} Docs
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
