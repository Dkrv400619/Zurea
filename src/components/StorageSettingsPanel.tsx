import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { useWorkspace } from '../store/WorkspaceContext';
import { useWorkspaceSyncStore } from '../store/stores/useWorkspaceSyncStore';
import { useDialog } from '../store/DialogContext';
import { CardHelpTip } from './CardHelpTip';
import {
  deleteSafetyBackup,
  downloadSafetyBackupJson,
  listSafetyBackups,
  loadSafetyBackupState,
  SafetyBackupMeta,
} from '../core/storage/desktopMirror';
import {
  canOffloadAttachments,
  getOfflineAttachmentsMode,
  OfflineAttachmentsMode,
  offloadSyncedAttachments,
  setOfflineAttachmentsMode,
} from '../store/attachmentsDb';
import {
  ensurePersistentStorage,
  getPersistentStorageStatus,
  PersistentStorageStatus,
} from '../store/db';
import {
  collectLocalStorageStats,
  formatStorageBytes,
  LocalStorageBreakdown,
} from '../core/storage/storageStats';
import {
  getPlatformRuntimeInfo,
  openNativeDataLocation,
  PlatformRuntimeInfo,
} from '../core/platform/runtime';
import { getServerDisplayHost } from '../core/config/apiConfig';
import { toAppFailure } from '../core/errors/AppFailure';

export const StorageSettingsPanel: React.FC = () => {
  const { state, exportFullBackup, exportObsidianVault, syncStatus, syncVersion } = useWorkspace();
  const hasPendingUpload = useWorkspaceSyncStore((s) => s.hasPendingUpload);
  const restoreSafetySnapshot = useWorkspaceSyncStore((s) => s.restoreSafetySnapshot);
  const { user, accessToken, connectionMode, isLocalMode, openConnectionModal, openAuthModal } =
    useAuth();
  const { showAlert, showConfirm } = useDialog();

  const [stats, setStats] = useState<LocalStorageBreakdown | null>(null);
  const [safetyBackups, setSafetyBackups] = useState<SafetyBackupMeta[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [persistStatus, setPersistStatus] = useState<PersistentStorageStatus>('unsupported');
  const [requestingPersist, setRequestingPersist] = useState(false);
  const [offloading, setOffloading] = useState(false);
  const [offlineMode, setOfflineMode] = useState<OfflineAttachmentsMode>(() =>
    getOfflineAttachmentsMode()
  );
  const [runtimeInfo, setRuntimeInfo] = useState<PlatformRuntimeInfo | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [exportingMd, setExportingMd] = useState(false);

  const refreshStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [breakdown, pStatus, rt, sBackups] = await Promise.all([
        collectLocalStorageStats(),
        getPersistentStorageStatus(),
        getPlatformRuntimeInfo(),
        listSafetyBackups(),
      ]);
      setStats(breakdown);
      setPersistStatus(pStatus);
      setRuntimeInfo(rt);
      setSafetyBackups(sBackups);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const workspaceName = state?.workspaceName || 'Meu Workspace';
  const isAuthenticatedServer = Boolean(
    !isLocalMode && connectionMode === 'server' && user && !user.isLocalOnly && accessToken
  );
  const offloadAllowed = canOffloadAttachments({
    connectionMode,
    isAuthenticated: isAuthenticatedServer,
  });

  const handleRequestPersistence = async () => {
    setRequestingPersist(true);
    try {
      const granted = await ensurePersistentStorage();
      const next: PersistentStorageStatus = granted ? 'granted' : await getPersistentStorageStatus();
      setPersistStatus(next);
      if (next === 'granted') {
        await showAlert({
          title: 'Armazenamento persistente ativado',
          message:
            'O navegador concedeu proteção contra remoção automática dos dados locais do Zurea.',
        });
      } else {
        await showAlert({
          title: 'Permissão pendente',
          message:
            'O navegador ainda não concedeu persistência automática. Instalar o Zurea como PWA ou adicionar aos favoritos costuma liberar esta proteção.',
        });
      }
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleOffloadFiles = async () => {
    if (!offloadAllowed) return;
    const count = stats?.attachmentsOffloadableCount ?? 0;
    const bytes = stats?.attachmentsOffloadableBytes ?? 0;

    if (count === 0) {
      await showAlert({
        title: 'Nenhum arquivo elegível para descarregar',
        message:
          'Apenas anexos já sincronizados com o servidor podem ser descarregados do cache local.',
      });
      return;
    }

    const confirmed = await showConfirm({
      title: 'Descarregar arquivos sincronizados',
      message: `Isso removerá ${count} anexo(s) (${formatStorageBytes(
        bytes
      )}) do cache local deste dispositivo. Todos já estão salvos no servidor e serão baixados novamente sob demanda ao abrir a nota. Anexos ainda não sincronizados não serão tocados.`,
      confirmLabel: 'Descarregar agora',
    });
    if (!confirmed) return;

    setOffloading(true);
    try {
      const res = await offloadSyncedAttachments({
        connectionMode,
        isAuthenticated: isAuthenticatedServer,
      });
      await refreshStats();
      await showAlert({
        title: 'Arquivos descarregados',
        message: `${res.offloadedCount} arquivo(s) removido(s) do cache local (${formatStorageBytes(
          res.freedBytes
        )} liberados).${
          res.skippedCount > 0
            ? ` ${res.skippedCount} arquivo(s) pendente(s) de upload foram preservados.`
            : ''
        }`,
      });
    } catch (err) {
      await showAlert({
        title: 'Falha ao descarregar arquivos',
        message: toAppFailure(err).userMessage,
      });
    } finally {
      setOffloading(false);
    }
  };

  const handleOfflineModeChange = (next: OfflineAttachmentsMode) => {
    setOfflineMode(next);
    setOfflineAttachmentsMode(next);
  };

  const handleExportFullBackup = async () => {
    setExportingBackup(true);
    try {
      const res = await exportFullBackup();
      if (res) {
        await showAlert({
          title: 'Backup completo exportado!',
          message: `Arquivo "${res.fileName}" gerado (${formatStorageBytes(
            res.sizeBytes
          )}, ${res.attachmentsCount} anexos incluídos).`,
        });
      }
    } catch (err) {
      await showAlert({
        title: 'Erro ao exportar backup',
        message: toAppFailure(err).userMessage,
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleExportMarkdownZip = async () => {
    setExportingMd(true);
    try {
      await exportObsidianVault();
    } catch (err) {
      await showAlert({
        title: 'Erro ao exportar Markdown',
        message: toAppFailure(err).userMessage,
      });
    } finally {
      setExportingMd(false);
    }
  };

  const handleDataLocationAction = async () => {
    if (runtimeInfo?.env === 'tauri-desktop' && runtimeInfo.canOpenNativeFolder) {
      const opened = await openNativeDataLocation(runtimeInfo.dataLocationLabel);
      if (opened) return;
    }
    await showAlert({
      title: 'Detalhes do Armazenamento Local',
      message: [
        `Ambiente: ${runtimeInfo?.label ?? 'Web / PWA'}`,
        `Origem: ${runtimeInfo?.dataLocationLabel ?? window.location.origin}`,
        `Bancos IndexedDB: zurea-workspace-db, zurea-attachments-db, zurea-history-db`,
        `Uso calculado: ${formatStorageBytes(stats?.totalBytes ?? 0)}`,
        stats?.browserEstimateQuotaBytes
          ? `Cota do navegador: ${formatStorageBytes(stats.browserEstimateQuotaBytes)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Armazenamento Local</h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            Controle seus dados offline, cache de anexos, sincronização com servidor próprio e backups completos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStats()}
          disabled={loadingStats}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer disabled:opacity-60"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <RefreshCw size={13} className={loadingStats ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* 1. Sync Status Banner (Local-Only vs Connected Server) */}
      {isLocalMode ? (
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-4"
          style={{
            background: 'color-mix(in srgb, var(--accent) 6%, var(--bg-elevated))',
            borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
            <div className="flex items-center justify-between gap-3 min-w-0 sm:flex-1">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <HardDrive size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                    {workspaceName} está salvo localmente
                  </h2>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Modo 100% Local neste dispositivo
                  </p>
                </div>
              </div>
              <CardHelpTip text="Você está operando em Modo 100% Local. Dados armazenados no navegador permanecem apenas neste dispositivo e podem ser removidos pelo sistema caso o espaço em disco fique crítico. Faça backups periódicos ou conecte-se ao seu servidor Zurea Sync." />
            </div>
            <button
              type="button"
              onClick={() => openConnectionModal('server')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white shrink-0 cursor-pointer transition-opacity hover:opacity-90"
              style={{ background: 'var(--accent)' }}
            >
              <Cloud size={14} />
              Ativar Zurea Sync
            </button>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[12px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 text-[var(--text-secondary)]">
              {persistStatus === 'granted' ? (
                <>
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span>
                    Armazenamento Persistente: <strong className="text-emerald-600 dark:text-emerald-400">Protegido</strong>
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={14} className="text-amber-500 shrink-0" />
                  <span>
                    Armazenamento Persistente:{' '}
                    <strong>{persistStatus === 'denied' ? 'Não protegido' : 'Indisponível'}</strong>
                  </span>
                </>
              )}
            </div>
            {persistStatus === 'denied' && (
              <button
                type="button"
                disabled={requestingPersist}
                onClick={handleRequestPersistence}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <ShieldCheck size={13} />
                {requestingPersist ? 'Solicitando...' : 'Solicitar proteção persistente'}
              </button>
            )}
          </div>
        </section>
      ) : (
        <section
          className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Server size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                Zurea Sync conectado · {getServerDisplayHost()}
              </div>
              <div className="text-[12px] text-[var(--text-secondary)]">
                {syncStatus === 'synced'
                  ? `Sincronizado (v${syncVersion})`
                  : syncStatus === 'syncing'
                    ? 'Sincronizando alterações...'
                    : 'Modo offline temporário'}
                {hasPendingUpload && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    Envio pendente
                  </span>
                )}
                {' · '}
                Persistência:{' '}
                {persistStatus === 'granted' ? 'Protegida' : 'Padrão do navegador'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {persistStatus === 'denied' && (
              <button
                type="button"
                disabled={requestingPersist}
                onClick={handleRequestPersistence}
                className="px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Proteger cache
              </button>
            )}
            <button
              type="button"
              onClick={() => openConnectionModal('server')}
              className="px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Trocar servidor
            </button>
            {!accessToken && (
              <button
                type="button"
                onClick={() => openAuthModal('login', 'auth')}
                className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                Entrar
              </button>
            )}
          </div>
        </section>
      )}

      {/* 2. Cartão "Arquivos locais" + Descarregar arquivos (Offload Seguro) */}
      <section
        className="p-4 sm:p-5 rounded-2xl border space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Arquivos locais
            </div>
            <div className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
              {loadingStats && !stats
                ? 'Calculando...'
                : `${formatStorageBytes(stats?.totalBytes ?? 0)} utilizado`}
            </div>
            {stats && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                <span>Notas: {formatStorageBytes(stats.notesBytes)}</span>
                <span>·</span>
                <span>
                  Anexos: {formatStorageBytes(stats.attachmentsBytes)} ({stats.attachmentsCachedCount} em cache
                  {stats.attachmentsOffloadedCount > 0
                    ? `, ${stats.attachmentsOffloadedCount} na nuvem`
                    : ''}
                  )
                </span>
                <span>·</span>
                <span>Histórico: {formatStorageBytes(stats.historyBytes)}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!offloadAllowed || offloading || (stats?.attachmentsOffloadableCount ?? 0) === 0}
              onClick={handleOffloadFiles}
              title={
                !offloadAllowed
                  ? 'Disponível apenas com Zurea Sync ativo para evitar perda de arquivos'
                  : (stats?.attachmentsOffloadableCount ?? 0) === 0
                    ? 'Nenhum anexo sincronizado em cache local para descarregar'
                    : `Liberar ${formatStorageBytes(stats?.attachmentsOffloadableBytes ?? 0)} do cache local`
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
            >
              {offloading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Trash2 size={14} />
              )}
              Descarregar arquivos
            </button>
            {!offloadAllowed ? (
              <span className="text-[11px] text-[var(--text-muted)] text-left sm:text-right sm:max-w-[260px]">
                Disponível apenas com Zurea Sync ativo para evitar perda de arquivos.
              </span>
            ) : (stats?.attachmentsPendingCount ?? 0) > 0 ? (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 text-left sm:text-right">
                {stats?.attachmentsPendingCount} anexo(s) pendente(s) de upload serão mantidos.
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* 3. Cartão "Acesso offline" */}
      <section
        className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-start gap-3 min-w-0 sm:flex-1">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            <Wifi size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">Acesso offline</div>
            <div className="text-[12.5px] text-[var(--text-secondary)]">
              Sincronização automática de arquivos para acesso offline
            </div>
          </div>
        </div>

        <select
          aria-label="Política de acesso offline de anexos"
          value={offlineMode}
          onChange={(e) => handleOfflineModeChange(e.target.value as OfflineAttachmentsMode)}
          className="w-full sm:w-auto sm:min-w-[210px] px-3 py-2 rounded-xl border text-[12.5px] font-medium outline-none cursor-pointer shrink-0"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="off">Desativado (sob demanda)</option>
          <option value="wifi">Apenas em Wi-Fi</option>
          <option value="all">Ativado (todos)</option>
        </select>
      </section>

      {/* 4. Cartão "Localização dos dados" */}
      <section
        className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-start gap-3 min-w-0 sm:flex-1">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            <FolderOpen size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              Localização dos dados
            </div>
            <div className="text-[12.5px] text-[var(--text-secondary)] break-all">
              {runtimeInfo?.dataLocationLabel || `IndexedDB · ${window.location.origin}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDataLocationAction}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
          style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
        >
          <ExternalLink size={13.5} />
          {runtimeInfo?.env === 'tauri-desktop' && runtimeInfo.canOpenNativeFolder
            ? 'Abrir'
            : 'Ver detalhes'}
        </button>
      </section>

      {/* 5. Cartão "Backup Completo" */}
      <section
        className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-3 min-w-0 sm:flex-1">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Archive size={17} />
            </div>
            <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
              Backup Completo
            </div>
          </div>
          <CardHelpTip text="Exporte um backup completo do espaço de trabalho (notas, bases de dados, anexos e cofre cifrado) ou exporte tudo em Markdown (.zip)." />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            disabled={exportingMd}
            onClick={handleExportMarkdownZip}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
          >
            {exportingMd ? <Loader2 size={14} className="animate-spin" /> : <Package size={14} />}
            Markdown (.zip)
          </button>
          <button
            type="button"
            disabled={exportingBackup}
            onClick={handleExportFullBackup}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ background: 'var(--accent)' }}
          >
            {exportingBackup ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            Exportar Backup
          </button>
        </div>
      </section>

      {/* 6. Snapshots de Segurança (criados automaticamente antes de substituições/trocas de sync) */}
      <section
        className="p-5 rounded-2xl border space-y-3"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[14px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <ShieldCheck size={15} style={{ color: 'var(--accent)' }} />
              Snapshots de Segurança ({safetyBackups.length})
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              Cópias automáticas salvas localmente antes de substituições ou trocas de conta no sync.
            </div>
          </div>
        </div>

        {safetyBackups.length === 0 ? (
          <div className="text-[12px] text-[var(--text-muted)]">
            Nenhum snapshot de segurança registrado ainda. Eles são criados automaticamente sempre que você escolhe substituir dados locais ou do servidor.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {safetyBackups.map((bk) => (
              <div
                key={bk.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-[12px]"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[var(--text-primary)] truncate">{bk.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatStorageBytes(bk.sizeBytes)} ·{' '}
                    {new Date(bk.createdAt).toLocaleString('pt-BR')} ·{' '}
                    {bk.source === 'desktop' ? 'Pasta local' : 'IndexedDB'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void downloadSafetyBackupJson(bk.id, bk.label)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Download size={12} /> Baixar JSON
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await showConfirm({
                        title: 'Restaurar snapshot de segurança',
                        message: `Restaurar "${bk.label}"? O workspace atual será substituído por esta cópia.`,
                        confirmLabel: 'Restaurar',
                      });
                      if (!ok) return;
                      const snapState = await loadSafetyBackupState(bk.id);
                      if (!snapState) {
                        await showAlert({
                          title: 'Snapshot indisponível',
                          message: 'Não foi possível ler os dados deste snapshot.',
                        });
                        return;
                      }
                      await restoreSafetySnapshot(snapState);
                      await showAlert({
                        title: 'Snapshot restaurado!',
                        message: 'Seu workspace foi restaurado com sucesso.',
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <RotateCcw size={12} /> Restaurar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSafetyBackup(bk.id);
                      await refreshStats();
                    }}
                    title="Excluir snapshot"
                    className="p-1 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
