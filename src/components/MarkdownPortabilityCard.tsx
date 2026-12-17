import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  FolderArchive,
  FolderOpen,
  Loader2,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import { exportWorkspaceToMarkdownZip } from '../core/export/workspaceExporter';
import {
  executeMarkdownImport,
  inspectMarkdownImport,
  MarkdownImportPreview,
} from '../core/export/markdownImporter';

export const MarkdownPortabilityCard: React.FC = () => {
  const { state } = useWorkspace();
  const { showAlert } = useDialog();

  // Export state
  const [scope, setScope] = useState<'workspace' | 'space'>('workspace');
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('');
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [includeDatabases, setIncludeDatabases] = useState(true);
  const [includeTutorials, setIncludeTutorials] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');

  // Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<MarkdownImportPreview | null>(null);
  const [importMode, setImportMode] = useState<'preserve-folders' | 'single-space'>('preserve-folders');
  const [importTargetSpaceId, setImportTargetSpaceId] = useState<string>('');
  const [conflictPolicy, setConflictPolicy] = useState<'copy' | 'update'>('copy');
  const [importing, setImporting] = useState(false);

  if (!state) return null;

  const spaces = state.spaces;

  const handleExport = async () => {
    if (scope === 'space' && !selectedSpaceId) {
      await showAlert({
        title: 'Selecione um espaço',
        message: 'Escolha qual espaço deseja exportar em Markdown (.zip).',
      });
      return;
    }
    setExporting(true);
    setProgressPct(0);
    setProgressMsg('Iniciando exportação...');
    try {
      const res = await exportWorkspaceToMarkdownZip(state, {
        scope,
        spaceId: scope === 'space' ? selectedSpaceId : undefined,
        includeAttachments,
        includeDatabases,
        includeTutorials,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressMsg(msg);
        },
      });
      await showAlert({
        title: 'Exportação Markdown concluída!',
        message: `Arquivo "${res.fileName}" gerado com ${res.documentsCount} notas, ${res.entitiesCount} entidades e ${res.attachmentsCount} anexos (${(res.sizeBytes / 1024).toFixed(1)} KB).`,
      });
    } catch (err) {
      await showAlert({
        title: 'Erro ao exportar Markdown',
        message: err instanceof Error ? err.message : 'Falha inesperada na exportação.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handlePickImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    try {
      const preview = await inspectMarkdownImport(Array.from(list));
      if (preview.documents.length === 0 && preview.attachments.length === 0) {
        await showAlert({
          title: 'Nenhum arquivo compatível',
          message: 'Selecione arquivos .md ou um arquivo .zip contendo notas em Markdown.',
        });
      } else {
        setImportMode(preview.detectedFolders.length > 0 ? 'preserve-folders' : 'single-space');
        setImportTargetSpaceId(spaces[0]?.id ?? '');
        setConflictPolicy('copy');
        setImportPreview(preview);
      }
    } catch (err) {
      await showAlert({
        title: 'Erro ao ler arquivos',
        message: err instanceof Error ? err.message : 'Não foi possível analisar o arquivo selecionado.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      const res = await executeMarkdownImport(importPreview, {
        mode: importMode,
        targetSpaceId: importMode === 'single-space' ? importTargetSpaceId || null : null,
        conflictPolicy,
      });
      setImportPreview(null);
      await showAlert({
        title: 'Importação concluída!',
        message: `${res.documentsCreated} notas criadas, ${res.documentsUpdated} atualizadas, ${res.spacesCreated} novos espaços e ${res.attachmentsSaved} anexos restaurados com links [[...]] vinculados.`,
      });
    } catch (err) {
      await showAlert({
        title: 'Erro na importação',
        message: err instanceof Error ? err.message : 'Falha ao importar notas.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <section
      className="p-5 rounded-2xl border space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[13.5px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <FolderArchive size={15} style={{ color: 'var(--accent)' }} />
            Portabilidade em Markdown (.md / .zip)
          </div>
          <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
            Exporte suas notas com YAML, Callouts Obsidian, Toggles, Marca-texto, Bases (.csv/.md) e anexos — ou importe vaults `.zip` / arquivos `.md` reconstruindo links `[[...]]` por ID.
          </p>
        </div>
      </div>

      {/* Export Controls */}
      <div
        className="p-3.5 rounded-xl border space-y-3"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg border text-[12px]" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setScope('workspace')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                scope === 'workspace'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Workspace completo
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('space');
                if (!selectedSpaceId && spaces[0]) setSelectedSpaceId(spaces[0].id);
              }}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                scope === 'space'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Espaço específico
            </button>
          </div>

          {scope === 'space' && (
            <select
              value={selectedSpaceId}
              onChange={(e) => setSelectedSpaceId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              {spaces.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.icon} {sp.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[var(--text-secondary)]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAttachments}
              onChange={(e) => setIncludeAttachments(e.target.checked)}
            />
            <span>Incluir anexos binários</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDatabases}
              onChange={(e) => setIncludeDatabases(e.target.checked)}
            />
            <span>Incluir Bases de Dados (.md + .csv)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeTutorials}
              onChange={(e) => setIncludeTutorials(e.target.checked)}
            />
            <span>Incluir espaço Tutoriais</span>
          </label>
        </div>

        {exporting && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--text-secondary)]">
              <span>{progressMsg}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
              <div
                className="h-full transition-all duration-200"
                style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-foreground, #ffffff)',
            }}
          >
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            <span>
              {scope === 'workspace'
                ? 'Exportar Workspace em Markdown (.zip)'
                : 'Exportar Espaço (.zip)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
          >
            <Upload size={14} style={{ color: 'var(--accent)' }} />
            <span>Importar Markdown / Vault (.md ou .zip)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.zip,text/markdown,application/zip"
            multiple
            className="hidden"
            onChange={handlePickImportFiles}
          />
        </div>
      </div>

      {/* Import Preview Modal */}
      {importPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !importing) setImportPreview(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[14.5px] font-bold text-[var(--text-primary)]">
                Prévia da Importação Markdown
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="text-[12px] text-[var(--text-secondary)]">
              Origem: <strong>{importPreview.sourceLabel}</strong>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl border text-center" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <FolderOpen size={15} className="mx-auto mb-1" style={{ color: 'var(--accent)' }} />
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {importPreview.detectedFolders.length}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Pastas/Espaços</div>
              </div>
              <div className="p-2.5 rounded-xl border text-center" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <FileText size={15} className="mx-auto mb-1" style={{ color: 'var(--accent)' }} />
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {importPreview.documents.length}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Notas .md</div>
              </div>
              <div className="p-2.5 rounded-xl border text-center" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <Paperclip size={15} className="mx-auto mb-1" style={{ color: 'var(--accent)' }} />
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {importPreview.attachments.length}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Anexos</div>
              </div>
            </div>

            {/* Destination Mode */}
            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--text-primary)]">Destino</div>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'preserve-folders'}
                  onChange={() => setImportMode('preserve-folders')}
                />
                <span>Preservar pastas como Espaços</span>
              </label>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'single-space'}
                  onChange={() => setImportMode('single-space')}
                />
                <span>Importar tudo para um Espaço específico</span>
              </label>
              {importMode === 'single-space' && (
                <select
                  value={importTargetSpaceId}
                  onChange={(e) => setImportTargetSpaceId(e.target.value)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <option value="">Privado (sem espaço)</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.icon} {sp.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Conflict Policy */}
            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                Quando já existir nota com o mesmo título/ID
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="radio"
                  name="conflict-policy"
                  checked={conflictPolicy === 'copy'}
                  onChange={() => setConflictPolicy('copy')}
                />
                <span>Criar cópia (não sobrescrever — recomendado)</span>
              </label>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="radio"
                  name="conflict-policy"
                  checked={conflictPolicy === 'update'}
                  onChange={() => setConflictPolicy('update')}
                />
                <span>Atualizar nota existente</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="px-3 py-1.5 rounded-lg text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--accent-foreground, #ffffff)',
                }}
              >
                {importing ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>{importing ? 'Importando...' : 'Confirmar Importação'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
