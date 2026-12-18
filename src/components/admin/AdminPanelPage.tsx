import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  HardDrive,
  History,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ServerCog,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../store/AuthContext';
import { useDialog } from '../../store/DialogContext';
import { httpBinaryRequest, httpRequest } from '../../core/http/httpClient';
import { toAppFailure } from '../../core/errors/AppFailure';
import { formatStorageBytes } from '../../core/storage/storageStats';

type AdminSubTab = 'health' | 'maintenance' | 'users' | 'policies';

interface AdminOverviewResponse {
  server: {
    appVersion: string;
    nodeVersion: string;
    platform: string;
    release: string;
    arch: string;
    processUptimeSec: number;
    systemUptimeSec: number;
    memory: {
      processRssBytes: number;
      processHeapUsedBytes: number;
      hostTotalBytes: number;
      hostFreeBytes: number;
    };
    cpus: number;
    loadAvg: number[];
    nodeEnv: string;
    corsOrigins: string[];
    maxAttachmentBytes: number;
    settings: {
      allowRegistration: boolean;
      serverName: string;
      maxStorageMbPerUser: number;
    };
  };
  storage: {
    dataDirLabel: string;
    journalMode: string;
    dbBytes: number;
    walBytes: number;
    shmBytes: number;
    attachmentsCount: number;
    attachmentsBytes: number;
    orphanAttachmentsCount: number;
    orphanAttachmentsBytes: number;
    backupsCount: number;
    backupsBytes: number;
    lastBackupAt: string | null;
    diskFreeBytes: number | null;
    diskTotalBytes: number | null;
  };
  aggregates: {
    users: {
      total: number;
      admins: number;
      active: number;
      disabled: number;
    };
    spacesCount: number;
    documentsCount: number;
    lockedDocumentsCount: number;
    databasesCount: number;
    entitiesCount: number;
    dailyVersionsCount: number;
  };
}

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  status: 'active' | 'disabled';
  createdAt: string;
  lastLoginAt: number | null;
  lastSyncAt: number | null;
  workspaceBytes: number;
  spacesCount: number;
  documentsCount: number;
  lockedDocumentsCount: number;
  databasesCount: number;
  attachmentsCount: number;
  attachmentsBytes: number;
  hasVault: boolean;
}

interface AdminBackupFile {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

interface AdminAuditLog {
  id: number;
  adminUserId: string;
  adminEmail: string;
  action: string;
  target: string | null;
  details: string | null;
  createdAt: number;
}

function formatUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 60) return `${Math.max(0, Math.round(sec))}s`;
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

function formatDateTime(val: string | number | null | undefined): string {
  if (!val) return 'Nunca';
  try {
    return new Date(val).toLocaleString('pt-BR');
  } catch {
    return '—';
  }
}

export const AdminPanelPage: React.FC = () => {
  const { user, accessToken, refreshSession, isServerAdmin } = useAuth();
  const { showAlert, showConfirm, showPrompt } = useDialog();

  const [subTab, setSubTab] = useState<AdminSubTab>('health');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [backups, setBackups] = useState<AdminBackupFile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Policies form state
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [serverName, setServerName] = useState('Zurea Server');
  const [maxStorageMb, setMaxStorageMb] = useState(0);
  const [savingPolicies, setSavingPolicies] = useState(false);

  // Create user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [creatingUser, setCreatingUser] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!isServerAdmin || !accessToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const opts = { accessToken, onUnauthorized: refreshSession, maxRetries: 0 };
      const [ov, usr, bks, logs] = await Promise.all([
        httpRequest<AdminOverviewResponse>('/admin/overview', opts),
        httpRequest<{ users: AdminUserRow[] }>('/admin/users', opts),
        httpRequest<{ backups: AdminBackupFile[] }>('/admin/maintenance/backups', opts),
        httpRequest<{ logs: AdminAuditLog[] }>('/admin/audit-logs', opts),
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setBackups(bks.backups);
      setAuditLogs(logs.logs);
      setAllowRegistration(ov.server.settings.allowRegistration);
      setServerName(ov.server.settings.serverName);
      setMaxStorageMb(ov.server.settings.maxStorageMbPerUser);
    } catch (err) {
      setErrorMsg(toAppFailure(err).userMessage);
    } finally {
      setLoading(false);
    }
  }, [isServerAdmin, accessToken, refreshSession]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  if (!isServerAdmin) {
    return (
      <div className="p-6 rounded-2xl border text-center space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <ShieldAlert size={24} className="mx-auto text-amber-500" />
        <div className="text-[14px] font-semibold text-[var(--text-primary)]">
          Acesso restrito ao Administrador Master
        </div>
        <p className="text-[12.5px] text-[var(--text-secondary)]">
          Conecte-se ao seu servidor com uma conta de administrador para gerenciar esta instância.
        </p>
      </div>
    );
  }

  const reqOpts = { accessToken, onUnauthorized: refreshSession, maxRetries: 0 };

  const handleGenerateBackup = async () => {
    setBusyAction('backup');
    try {
      const res = await httpRequest<{ backup: AdminBackupFile }>('/admin/maintenance/backup', {
        ...reqOpts,
        method: 'POST',
      });
      await fetchAll();
      await showAlert({
        title: 'Backup SQLite gerado!',
        message: `Arquivo "${res.backup.filename}" criado (${formatStorageBytes(res.backup.sizeBytes)}).`,
      });
    } catch (err) {
      await showAlert({ title: 'Erro no backup', message: toAppFailure(err).userMessage });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadBackup = async (filename: string) => {
    setBusyAction(`dl:${filename}`);
    try {
      const res = await httpBinaryRequest(
        `/admin/maintenance/backups/${encodeURIComponent(filename)}`,
        { method: 'GET', accessToken, onUnauthorized: refreshSession }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      await showAlert({ title: 'Erro ao baixar backup', message: toAppFailure(err).userMessage });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckpoint = async () => {
    setBusyAction('checkpoint');
    try {
      const res = await httpRequest<{
        walBytesBefore: number;
        walBytesAfter: number;
        freedBytes: number;
      }>('/admin/maintenance/checkpoint', { ...reqOpts, method: 'POST' });
      await fetchAll();
      await showAlert({
        title: 'Checkpoint WAL concluído',
        message: `WAL antes: ${formatStorageBytes(res.walBytesBefore)} → depois: ${formatStorageBytes(
          res.walBytesAfter
        )} (${formatStorageBytes(res.freedBytes)} consolidados).`,
      });
    } catch (err) {
      await showAlert({ title: 'Erro no checkpoint', message: toAppFailure(err).userMessage });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanupOrphans = async () => {
    setBusyAction('orphans');
    try {
      const dry = await httpRequest<{
        dryRun: true;
        orphanCount: number;
        reclaimableBytes: number;
      }>('/admin/maintenance/cleanup-orphans', {
        ...reqOpts,
        method: 'POST',
        body: { dryRun: true },
      });

      if (dry.orphanCount === 0) {
        await showAlert({
          title: 'Nenhum anexo órfão encontrado',
          message: 'Todos os arquivos em disco estão referenciados (ou possuem menos de 1 hora).',
        });
        return;
      }

      const ok = await showConfirm({
        title: 'Remover anexos órfãos do disco',
        message: `Foram encontrados ${dry.orphanCount} arquivo(s) órfão(s) ocupando ${formatStorageBytes(
          dry.reclaimableBytes
        )}. Deseja removê-los permanentemente?`,
        confirmLabel: 'Remover órfãos',
        danger: true,
      });
      if (!ok) return;

      const execRes = await httpRequest<{ removedCount: number; freedBytes: number }>(
        '/admin/maintenance/cleanup-orphans',
        { ...reqOpts, method: 'POST', body: { dryRun: false } }
      );
      await fetchAll();
      await showAlert({
        title: 'Limpeza concluída',
        message: `${execRes.removedCount} arquivo(s) removido(s) (${formatStorageBytes(
          execRes.freedBytes
        )} liberados).`,
      });
    } catch (err) {
      await showAlert({ title: 'Erro na limpeza', message: toAppFailure(err).userMessage });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      await httpRequest('/admin/users', {
        ...reqOpts,
        method: 'POST',
        body: {
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
          role: newRole,
        },
      });
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('user');
      await fetchAll();
    } catch (err) {
      await showAlert({ title: 'Erro ao criar usuário', message: toAppFailure(err).userMessage });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleRole = async (u: AdminUserRow) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    const ok = await showConfirm({
      title: nextRole === 'admin' ? 'Promover a Administrador Master' : 'Rebaixar para Usuário',
      message: `Alterar papel de ${u.email} para "${nextRole === 'admin' ? 'Admin' : 'Usuário'}"?`,
      confirmLabel: 'Confirmar',
    });
    if (!ok) return;
    try {
      await httpRequest(`/admin/users/${encodeURIComponent(u.id)}`, {
        ...reqOpts,
        method: 'PATCH',
        body: { role: nextRole },
      });
      await fetchAll();
    } catch (err) {
      await showAlert({ title: 'Ação bloqueada', message: toAppFailure(err).userMessage });
    }
  };

  const handleToggleStatus = async (u: AdminUserRow) => {
    const nextStatus = u.status === 'active' ? 'disabled' : 'active';
    const ok = await showConfirm({
      title: nextStatus === 'disabled' ? 'Desativar conta' : 'Reativar conta',
      message:
        nextStatus === 'disabled'
          ? `Desativar ${u.email}? O acesso e a sincronização serão bloqueados imediatamente.`
          : `Reativar o acesso de ${u.email}?`,
      confirmLabel: nextStatus === 'disabled' ? 'Desativar' : 'Reativar',
      danger: nextStatus === 'disabled',
    });
    if (!ok) return;
    try {
      await httpRequest(`/admin/users/${encodeURIComponent(u.id)}`, {
        ...reqOpts,
        method: 'PATCH',
        body: { status: nextStatus },
      });
      await fetchAll();
    } catch (err) {
      await showAlert({ title: 'Ação bloqueada', message: toAppFailure(err).userMessage });
    }
  };

  const handleResetPassword = async (u: AdminUserRow) => {
    const pw = await showPrompt({
      title: `Redefinir senha de ${u.name}`,
      message: `Digite a nova senha temporária para ${u.email} (mín. 6 caracteres):`,
      placeholder: 'Nova senha temporária',
      confirmLabel: 'Salvar senha',
    });
    if (!pw) return;
    try {
      await httpRequest(`/admin/users/${encodeURIComponent(u.id)}/reset-password`, {
        ...reqOpts,
        method: 'POST',
        body: { newPassword: pw },
      });
      await showAlert({
        title: 'Senha redefinida',
        message: `A senha de ${u.email} foi alterada e as sessões antigas foram revogadas.`,
      });
    } catch (err) {
      await showAlert({ title: 'Erro ao redefinir senha', message: toAppFailure(err).userMessage });
    }
  };

  const handleDeleteUser = async (u: AdminUserRow) => {
    const typed = await showPrompt({
      title: 'Excluir usuário permanentemente',
      message: `Esta ação apaga a conta, o workspace, versões diárias e anexos exclusivos de ${u.email}. Digite o e-mail exato do usuário para confirmar:`,
      placeholder: u.email,
      confirmLabel: 'Excluir definitivamente',
    });
    if (!typed) return;
    if (typed.trim().toLowerCase() !== u.email.toLowerCase()) {
      await showAlert({
        title: 'Confirmação incorreta',
        message: 'O e-mail digitado não confere. Nenhum dado foi excluído.',
      });
      return;
    }
    try {
      await httpRequest(`/admin/users/${encodeURIComponent(u.id)}`, {
        ...reqOpts,
        method: 'DELETE',
      });
      await fetchAll();
    } catch (err) {
      await showAlert({ title: 'Erro ao excluir', message: toAppFailure(err).userMessage });
    }
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicies(true);
    try {
      await httpRequest('/admin/settings', {
        ...reqOpts,
        method: 'PATCH',
        body: {
          allowRegistration,
          serverName: serverName.trim() || 'Zurea Server',
          maxStorageMbPerUser: Math.max(0, Number(maxStorageMb) || 0),
        },
      });
      await fetchAll();
      await showAlert({
        title: 'Políticas salvas!',
        message: 'As configurações do servidor foram atualizadas com sucesso.',
      });
    } catch (err) {
      await showAlert({ title: 'Erro ao salvar', message: toAppFailure(err).userMessage });
    } finally {
      setSavingPolicies(false);
    }
  };

  const hostUsedRam = overview
    ? Math.max(0, overview.server.memory.hostTotalBytes - overview.server.memory.hostFreeBytes)
    : 0;
  const hostRamPct =
    overview && overview.server.memory.hostTotalBytes > 0
      ? Math.min(100, Math.round((hostUsedRam / overview.server.memory.hostTotalBytes) * 100))
      : 0;
  const totalStorageBytes = overview
    ? overview.storage.dbBytes +
      overview.storage.walBytes +
      overview.storage.attachmentsBytes +
      overview.storage.backupsBytes
    : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">Painel Admin</h1>
            <span
              className="px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              Master
            </span>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            Saúde do servidor, backups SQLite a quente, manutenção, usuários e políticas (Zero-Knowledge preservado).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Atualizar agora
        </button>
      </div>

      {/* Sub-tabs */}
      <div
        className="flex flex-wrap gap-1.5 p-1 rounded-2xl border"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            { id: 'health', label: 'Servidor & Saúde', icon: <Activity size={14} /> },
            { id: 'maintenance', label: 'Dados & Manutenção', icon: <HardDrive size={14} /> },
            { id: 'users', label: `Usuários (${users.length})`, icon: <Users size={14} /> },
            { id: 'policies', label: 'Políticas & Auditoria', icon: <Sliders size={14} /> },
          ] as Array<{ id: AdminSubTab; label: string; icon: React.ReactNode }>
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              style={active ? { color: 'var(--accent)' } : undefined}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-[12.5px] text-red-500">
          {errorMsg}
        </div>
      )}

      {loading && !overview ? (
        <div className="py-12 flex items-center justify-center gap-2 text-[13px] text-[var(--text-muted)]">
          <Loader2 size={16} className="animate-spin" /> Carregando telemetria do servidor...
        </div>
      ) : null}

      {/* ==================== 1. SERVIDOR & SAÚDE ==================== */}
      {subTab === 'health' && overview && (
        <div className="space-y-4">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className="p-4 rounded-2xl border space-y-1"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                <CheckCircle2 size={12} className="text-emerald-500" /> Status & Uptime
              </div>
              <div className="text-[18px] font-bold text-emerald-600 dark:text-emerald-400">
                Online
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                App: {formatUptime(overview.server.processUptimeSec)} · Host:{' '}
                {formatUptime(overview.server.systemUptimeSec)}
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border space-y-1"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                <Users size={12} style={{ color: 'var(--accent)' }} /> Usuários
              </div>
              <div className="text-[18px] font-bold text-[var(--text-primary)]">
                {overview.aggregates.users.active} / {overview.aggregates.users.total}
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                {overview.aggregates.users.admins} admin(s) · {overview.aggregates.users.disabled} desativado(s)
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border space-y-1"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                <Database size={12} style={{ color: 'var(--accent)' }} /> Itens Sincronizados
              </div>
              <div className="text-[18px] font-bold text-[var(--text-primary)]">
                {overview.aggregates.documentsCount} notas
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                {overview.aggregates.spacesCount} espaços · {overview.aggregates.databasesCount} bases · {overview.aggregates.entitiesCount} registros
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border space-y-1"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                <HardDrive size={12} style={{ color: 'var(--accent)' }} /> Armazenamento Total
              </div>
              <div className="text-[18px] font-bold text-[var(--text-primary)]">
                {formatStorageBytes(totalStorageBytes)}
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                DB: {formatStorageBytes(overview.storage.dbBytes + overview.storage.walBytes)} · Anexos: {formatStorageBytes(overview.storage.attachmentsBytes)}
              </div>
            </div>
          </div>

          {/* Server Info Card */}
          <section
            className="p-5 rounded-2xl border space-y-4"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 text-[14px] font-bold text-[var(--text-primary)]">
              <ServerCog size={16} style={{ color: 'var(--accent)' }} />
              Informações do Servidor ({overview.server.settings.serverName})
            </div>

            {/* Host RAM bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[12px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu size={13} /> Memória RAM do Host ({hostRamPct}%)
                </span>
                <span>
                  {formatStorageBytes(hostUsedRam)} / {formatStorageBytes(overview.server.memory.hostTotalBytes)} · Processo RSS:{' '}
                  <strong>{formatStorageBytes(overview.server.memory.processRssBytes)}</strong>
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${hostRamPct}%`,
                    background: hostRamPct > 85 ? '#ef4444' : 'var(--accent)',
                  }}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 text-[12.5px]">
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] text-[var(--text-muted)]">Versão & Runtime</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  Zurea v{overview.server.appVersion} · Node {overview.server.nodeVersion} ({overview.server.nodeEnv})
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] text-[var(--text-muted)]">Sistema Operacional</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {overview.server.platform} {overview.server.release} ({overview.server.arch}) · {overview.server.cpus} vCPUs
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] text-[var(--text-muted)]">SQLite Journal & Espaço</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  Modo {overview.storage.journalMode} · DB {formatStorageBytes(overview.storage.dbBytes)} · WAL {formatStorageBytes(overview.storage.walBytes)}
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] text-[var(--text-muted)]">Disco & Limite por Anexo</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {overview.storage.diskFreeBytes !== null
                    ? `${formatStorageBytes(overview.storage.diskFreeBytes)} livres`
                    : 'Disco n/d'}{' '}
                  · Máx/anexo: {formatStorageBytes(overview.server.maxAttachmentBytes)}
                </div>
              </div>
              <div className="sm:col-span-2 p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] text-[var(--text-muted)]">CORS_ORIGIN configurado</div>
                <div className="font-mono text-[11.5px] text-[var(--text-primary)] break-all">
                  {overview.server.corsOrigins.join(', ')}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== 2. DADOS & MANUTENÇÃO ==================== */}
      {subTab === 'maintenance' && overview && (
        <div className="space-y-4">
          {/* Breakdown Card */}
          <section
            className="p-5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[14px] font-bold text-[var(--text-primary)]">
              Detalhamento de Dados & Privacidade Zero-Knowledge
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[var(--text-muted)]">zurea.db</div>
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {formatStorageBytes(overview.storage.dbBytes)}
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[var(--text-muted)]">WAL / SHM</div>
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {formatStorageBytes(overview.storage.walBytes + overview.storage.shmBytes)}
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[var(--text-muted)]">Anexos ({overview.storage.attachmentsCount})</div>
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {formatStorageBytes(overview.storage.attachmentsBytes)}
                </div>
              </div>
              <div className="p-3 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[var(--text-muted)]">Backups ({overview.storage.backupsCount})</div>
                <div className="text-[15px] font-bold text-[var(--text-primary)]">
                  {formatStorageBytes(overview.storage.backupsBytes)}
                </div>
              </div>
            </div>
            <div className="text-[12px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
              <span>
                Notas normais: <strong>{overview.aggregates.documentsCount - overview.aggregates.lockedDocumentsCount}</strong>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Lock size={11.5} /> Protegidas no Cofre (AES-256-GCM):{' '}
                <strong>{overview.aggregates.lockedDocumentsCount}</strong>
              </span>
              <span>·</span>
              <span>
                Versões diárias (15d): <strong>{overview.aggregates.dailyVersionsCount}</strong>
              </span>
            </div>
          </section>

          {/* Maintenance Actions */}
          <section
            className="p-5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[14px] font-bold text-[var(--text-primary)]">
              Ações de Manutenção
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
                style={{ background: 'var(--accent)' }}
              >
                {busyAction === 'backup' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Database size={14} />
                )}
                Gerar Backup SQLite agora
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCheckpoint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
              >
                {busyAction === 'checkpoint' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                Executar Checkpoint WAL
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCleanupOrphans}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
              >
                {busyAction === 'orphans' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                Verificar / Limpar Anexos Órfãos ({overview.storage.orphanAttachmentsCount})
              </button>
            </div>
          </section>

          {/* Hot SQLite Backups List */}
          <section
            className="p-5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[14px] font-bold text-[var(--text-primary)]">
              Backups SQLite em Disco ({backups.length})
            </div>
            {backups.length === 0 ? (
              <div className="text-[12.5px] text-[var(--text-muted)]">
                Nenhum backup gerado ainda. Clique em "Gerar Backup SQLite agora" acima.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {backups.map((bk) => (
                  <div
                    key={bk.filename}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-[12.5px]"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-medium text-[var(--text-primary)] truncate">
                        {bk.filename}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatStorageBytes(bk.sizeBytes)} · {formatDateTime(bk.createdAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `dl:${bk.filename}`}
                      onClick={() => handleDownloadBackup(bk.filename)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      {busyAction === `dl:${bk.filename}` ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                      Baixar .db
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== 3. USUÁRIOS ==================== */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              className="flex-1 min-w-[220px] flex items-center gap-2 px-3 py-2 rounded-xl border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
            >
              <Search size={14} className="text-[var(--text-muted)]" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar por nome ou e-mail..."
                className="flex-1 bg-transparent outline-none text-[13px] text-[var(--text-primary)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Plus size={14} /> Novo Usuário
            </button>
          </div>

          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const isSelf = u.id === user?.id;
              return (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl border space-y-3"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                          {u.name}
                        </span>
                        {isSelf && (
                          <span className="text-[10.5px] text-[var(--text-muted)]">(você)</span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
                          style={
                            u.role === 'admin'
                              ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                              : { background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                          }
                        >
                          {u.role === 'admin' ? 'Admin' : 'Usuário'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            u.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-red-500/15 text-red-500'
                          }`}
                        >
                          {u.status === 'active' ? 'Ativo' : 'Desativado'}
                        </span>
                        {u.hasVault && (
                          <span
                            title="Cofre privado AES-256-GCM ativo"
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          >
                            <Lock size={10} /> Cofre
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)] truncate">
                        {u.email}
                      </div>
                    </div>

                    <div className="text-[11.5px] text-[var(--text-muted)] text-right">
                      <div>Último sync: {formatDateTime(u.lastSyncAt)}</div>
                      <div>Último login: {formatDateTime(u.lastLoginAt)}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                    <span>{u.spacesCount} espaços</span>
                    <span>·</span>
                    <span>{u.documentsCount} notas</span>
                    <span>·</span>
                    <span>{u.databasesCount} bases</span>
                    <span>·</span>
                    <span>{u.attachmentsCount} anexos</span>
                    <span>·</span>
                    <strong>
                      {formatStorageBytes(u.workspaceBytes + u.attachmentsBytes)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleRole(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <Shield size={12} />
                      {u.role === 'admin' ? 'Rebaixar para Usuário' : 'Promover a Admin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      {u.status === 'active' ? <UserMinus size={12} /> : <UserCheck size={12} />}
                      {u.status === 'active' ? 'Desativar' : 'Reativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetPassword(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <KeyRound size={12} /> Redefinir senha
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/35 text-[11.5px] font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={12} /> Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== 4. POLÍTICAS & AUDITORIA ==================== */}
      {subTab === 'policies' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSavePolicies}
            className="p-5 rounded-2xl border space-y-4"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[14px] font-bold text-[var(--text-primary)] flex items-center gap-2">
              <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
              Políticas do Servidor
            </div>

            <div
              className="flex items-center justify-between gap-3 p-3.5 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Permitir novos cadastros públicos
                </div>
                <div className="text-[12px] text-[var(--text-secondary)]">
                  Desative após criar sua conta para tornar seu servidor privado. Você ainda poderá criar contas pelo Painel Admin.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={allowRegistration}
                onClick={() => setAllowRegistration((v) => !v)}
                className="w-10 h-5.5 rounded-full transition-colors relative shrink-0 cursor-pointer"
                style={{ background: allowRegistration ? 'var(--accent)' : 'var(--border-strong)' }}
              >
                <span
                  className="block w-4 h-4 rounded-full bg-white shadow-xs transition-transform"
                  style={{ transform: allowRegistration ? 'translateX(20px)' : 'translateX(3px)' }}
                />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Nome do Servidor
                </label>
                <input
                  type="text"
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  maxLength={80}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Limite de anexos por usuário (MB · 0 = ilimitado)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={maxStorageMb}
                  onChange={(e) => setMaxStorageMb(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPolicies}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
                style={{ background: 'var(--accent)' }}
              >
                {savingPolicies && <Loader2 size={14} className="animate-spin" />}
                Salvar políticas
              </button>
            </div>
          </form>

          {/* Audit Logs */}
          <section
            className="p-5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[14px] font-bold text-[var(--text-primary)] flex items-center gap-2">
              <History size={16} style={{ color: 'var(--accent)' }} />
              Log de Auditoria Admin (últimas 50 ações)
            </div>
            {auditLogs.length === 0 ? (
              <div className="text-[12.5px] text-[var(--text-muted)]">
                Nenhuma ação administrativa registrada ainda.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[12px]"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {log.action}
                      </span>
                      {log.target && (
                        <span className="text-[var(--text-secondary)]"> · {log.target}</span>
                      )}
                      {log.details && (
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {log.details}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] text-right shrink-0">
                      <div>{log.adminEmail}</div>
                      <div>{formatDateTime(log.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9992] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateUser}
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                Criar Novo Usuário
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">Nome</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">E-mail</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Senha inicial (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">Papel</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
                  className="w-full px-3 py-2 rounded-xl border text-[13px] text-[var(--text-primary)] outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="user">Usuário</option>
                  <option value="admin">Administrador (Master)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-xl text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creatingUser}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
                style={{ background: 'var(--accent)' }}
              >
                {creatingUser && <Loader2 size={14} className="animate-spin" />}
                Criar conta
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
