import React, { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  GitMerge,
  HardDrive,
  Loader2,
  Lock,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  SyncHandshakeDecision,
  SyncResolutionChoice,
  WorkspaceContentSummary,
} from '../core/sync/syncHandshake';
import { getServerDisplayHost } from '../core/config/apiConfig';

export interface WorkspaceSyncChoiceModalProps {
  decision: SyncHandshakeDecision;
  onResolve: (choice: SyncResolutionChoice) => Promise<void>;
  onCancelLocal: () => void;
}

function formatDatePt(iso: string | null): string {
  if (!iso) return 'Sem edições registradas';
  try {
    return new Date(iso).toLocaleString('pt-BR');
  } catch {
    return iso;
  }
}

const SummaryCard: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  summary: WorkspaceContentSummary;
}> = ({ title, subtitle, icon, summary }) => (
  <div
    className="p-4 rounded-xl border space-y-2.5"
    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
  >
    <div className="flex items-center gap-2">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">{title}</div>
        <div className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</div>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-1.5 text-[12px] text-[var(--text-secondary)]">
      <div>
        Espaços: <strong className="text-[var(--text-primary)]">{summary.spacesCount}</strong>
      </div>
      <div>
        Notas: <strong className="text-[var(--text-primary)]">{summary.documentsCount}</strong>
      </div>
      <div>
        Bases: <strong className="text-[var(--text-primary)]">{summary.databasesCount}</strong>
      </div>
      <div>
        Registros: <strong className="text-[var(--text-primary)]">{summary.entitiesCount}</strong>
      </div>
      {summary.attachmentsCount > 0 && (
        <div className="col-span-2">
          Anexos: <strong className="text-[var(--text-primary)]">{summary.attachmentsCount}</strong>
        </div>
      )}
    </div>

    <div className="text-[11px] text-[var(--text-muted)] pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
      Última edição: {formatDatePt(summary.lastUpdatedAt)}
      {summary.hasVault && (
        <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium">
          · <Lock size={10} /> Cofre ativo
        </span>
      )}
    </div>
  </div>
);

export const WorkspaceSyncChoiceModal: React.FC<WorkspaceSyncChoiceModalProps> = ({
  decision,
  onResolve,
  onCancelLocal,
}) => {
  const [busyChoice, setBusyChoice] = useState<SyncResolutionChoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const serverHost = getServerDisplayHost();
  const isAccountSwitch = decision.action === 'prompt-account-switch';
  const hasVaultConflict = decision.vaultConflict;

  const handleChoose = async (choice: SyncResolutionChoice) => {
    setBusyChoice(choice);
    setError(null);
    try {
      await onResolve(choice);
    } catch (err) {
      setError((err as Error)?.message || 'Falha ao aplicar escolha de sincronização.');
      setBusyChoice(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div
        className="w-full max-w-xl rounded-2xl border p-6 space-y-4 my-auto"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={20} className="text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[16.5px] font-bold text-[var(--text-primary)]">
                {isAccountSwitch
                  ? 'Este dispositivo tinha dados de outra conta'
                  : hasVaultConflict
                    ? 'Conflito de Cofre Criptografado detectado'
                    : 'Escolha como sincronizar seus dados'}
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                {isAccountSwitch
                  ? 'Para evitar misturar contas acidentalmente, escolha se deseja baixar apenas a nova conta (salvando um backup de segurança local antes) ou mesclar conscientemente.'
                  : hasVaultConflict
                    ? 'O Cofre local e o Cofre do servidor possuem chaves (salt) diferentes. Escolha qual Cofre manter — um snapshot completo do outro lado será salvo antes.'
                    : 'Encontramos dados reais neste dispositivo e também na sua conta no servidor. Nenhum dado foi sobrescrito.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busyChoice !== null}
            onClick={onCancelLocal}
            title="Cancelar e continuar em modo local"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {hasVaultConflict && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-[12px] text-red-600 dark:text-red-400 flex items-start gap-2">
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
            <span>
              <strong>Atenção:</strong> mesclar payloads AES-256-GCM de cofres com chaves diferentes
              está bloqueado automaticamente para evitar corrupção. Escolha manter os dados do
              <strong> Servidor</strong> ou os dados <strong>Locais</strong>.
            </span>
          </div>
        )}

        {/* Side-by-side comparison cards */}
        <div className="grid sm:grid-cols-2 gap-3">
          <SummaryCard
            title="Neste dispositivo (Local)"
            subtitle="Dados salvos no IndexedDB"
            icon={<HardDrive size={16} />}
            summary={decision.localSummary}
          />
          <SummaryCard
            title="No servidor"
            subtitle={serverHost}
            icon={<Cloud size={16} />}
            summary={decision.serverSummary}
          />
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[12px] text-red-500">
            {error}
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-2 pt-1">
          {!hasVaultConflict && (
            <button
              type="button"
              disabled={busyChoice !== null}
              onClick={() => handleChoose('merge')}
              className="w-full p-3 rounded-xl text-left flex items-center justify-between gap-3 text-white cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-95"
              style={{ background: 'var(--accent)' }}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {busyChoice === 'merge' ? (
                  <Loader2 size={16} className="animate-spin shrink-0 mt-0.5" />
                ) : (
                  <GitMerge size={16} className="shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-[13px] font-semibold">
                    {isAccountSwitch
                      ? 'Mesclar conscientemente (Local + Nova conta)'
                      : 'Mesclar os dois (Recomendado · Zero perda)'}
                  </div>
                  <div className="text-[11.5px] opacity-90">
                    Combina espaços, notas e bases. Se uma mesma nota divergir nos dois lados, cria cópia segura automaticamente.
                  </div>
                </div>
              </div>
            </button>
          )}

          <button
            type="button"
            disabled={busyChoice !== null}
            onClick={() => handleChoose('keep-server')}
            className="w-full p-3 rounded-xl border text-left flex items-start gap-2.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60 transition-colors"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            {busyChoice === 'keep-server' ? (
              <Loader2 size={16} className="animate-spin shrink-0 mt-0.5" />
            ) : (
              <Cloud size={16} className="shrink-0 mt-0.5 text-emerald-500" />
            )}
            <div>
              <div className="text-[13px] font-semibold">
                {isAccountSwitch ? 'Baixar apenas a nova conta' : 'Manter dados do Servidor'}
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                Salva um <strong>snapshot de segurança</strong> do workspace local antes e adota o estado do servidor.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busyChoice !== null}
            onClick={() => handleChoose('keep-local')}
            className="w-full p-3 rounded-xl border text-left flex items-start gap-2.5 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-60 transition-colors"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            {busyChoice === 'keep-local' ? (
              <Loader2 size={16} className="animate-spin shrink-0 mt-0.5" />
            ) : (
              <Upload size={16} className="shrink-0 mt-0.5 text-amber-500" />
            )}
            <div>
              <div className="text-[13px] font-semibold">
                Manter dados Locais (substituir Servidor)
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                Salva um <strong>snapshot de segurança</strong> do servidor antes e envia este dispositivo como versão oficial.
              </div>
            </div>
          </button>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={busyChoice !== null}
            onClick={onCancelLocal}
            className="px-3.5 py-1.5 rounded-lg text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
          >
            Cancelar e continuar local
          </button>
        </div>
      </div>
    </div>
  );
};
