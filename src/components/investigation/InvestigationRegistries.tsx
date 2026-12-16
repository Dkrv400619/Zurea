import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  MapPin,
  Network,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  InvestigationCase,
  InvestigationClassification,
  InvestigationCommRecord,
  InvestigationDiligence,
  InvestigationLinkNode,
  InvestigationLocationRecord,
  InvestigationPersonRecord,
  InvestigationProcedureType,
  InvestigationVehicleRecord,
} from '../../types/workspace';
import { uid } from '../../utils/id';

const CLASSIFICATION_STYLES: Record<
  InvestigationClassification,
  { bg: string; color: string }
> = {
  Ostensivo: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981' },
  Reservado: { bg: 'rgba(245, 158, 11, 0.15)', color: '#d97706' },
  Secreto: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
  'Sigilo Judicial': { bg: 'rgba(124, 58, 237, 0.16)', color: '#8b5cf6' },
};

const RISK_COLORS: Record<InvestigationPersonRecord['riskLevel'], string> = {
  Baixo: '#10b981',
  Médio: '#f59e0b',
  Alto: '#f97316',
  Crítico: '#ef4444',
};

const DILIGENCE_STATUS_COLORS: Record<InvestigationDiligence['status'], string> = {
  Pendente: '#94a3b8',
  'Em execução': '#3b82f6',
  'Aguardando Juízo': '#8b5cf6',
  Cumprida: '#10b981',
  Frustrada: '#ef4444',
};

interface SharedProps {
  activeCase: InvestigationCase;
  onPatchCase: (patch: Partial<InvestigationCase>) => void;
  onSendToLinkBoard: (node: Omit<InvestigationLinkNode, 'id' | 'x' | 'y'>) => void;
}

/* ==================== 1. DOSSIÊ DO PROCEDIMENTO (OVERVIEW) ==================== */
export const InvestigationDossierView: React.FC<{
  activeCase: InvestigationCase;
  onPatchCase: (patch: Partial<InvestigationCase>) => void;
  onJumpTab: (tab: 'cadastros' | 'diligences' | 'links' | 'evidences') => void;
}> = ({ activeCase, onPatchCase, onJumpTab }) => {
  const people = activeCase.people ?? [];
  const vehicles = activeCase.vehicles ?? [];
  const locations = activeCase.locations ?? [];
  const comms = activeCase.comms ?? [];
  const diligences = activeCase.diligences ?? [];
  const doneDil = diligences.filter((d) => d.status === 'Cumprida').length;

  const classification: InvestigationClassification = activeCase.classification ?? 'Reservado';
  const clsStyle = CLASSIFICATION_STYLES[classification];

  const daysRemaining = useMemo(() => {
    if (!activeCase.deadlineAt) return null;
    const diff = Math.ceil(
      (new Date(activeCase.deadlineAt).getTime() - Date.now()) / 86400000
    );
    return diff;
  }, [activeCase.deadlineAt]);

  const inputCls =
    'w-full px-3 py-2 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Top Classification & Procedure Banner */}
      <div
        className="p-4 sm:p-5 rounded-2xl border space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-bold uppercase tracking-wider"
              style={{ background: clsStyle.bg, color: clsStyle.color }}
            >
              <ShieldAlert size={13} />
              {classification}
            </span>
            <span
              className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
              style={{ background: 'var(--bg-active)', color: 'var(--text-active)' }}
            >
              {activeCase.procedureType ?? 'IPL'} · {activeCase.code}
            </span>
            {daysRemaining !== null && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
                style={{
                  background:
                    daysRemaining <= 5
                      ? 'rgba(239, 68, 68, 0.15)'
                      : 'rgba(59, 130, 246, 0.14)',
                  color: daysRemaining <= 5 ? '#ef4444' : '#3b82f6',
                }}
              >
                <Clock size={12} />
                {daysRemaining < 0
                  ? `Prazo vencido há ${Math.abs(daysRemaining)}d`
                  : `Prazo: ${daysRemaining}d restantes`}
              </span>
            )}
          </div>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            Atualizado em {new Date(activeCase.updatedAt).toLocaleString('pt-BR')}
          </span>
        </div>

        {/* Operational KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: 'Pessoas / Alvos', value: people.length, icon: <User size={15} />, tab: 'cadastros' as const },
            { label: 'Veículos', value: vehicles.length, icon: <Car size={15} />, tab: 'cadastros' as const },
            { label: 'Locais', value: locations.length, icon: <MapPin size={15} />, tab: 'cadastros' as const },
            { label: 'Comunicações', value: comms.length, icon: <Phone size={15} />, tab: 'cadastros' as const },
            { label: 'Evidências', value: activeCase.evidences.length, icon: <FileText size={15} />, tab: 'evidences' as const },
            { label: 'Diligências', value: `${doneDil}/${diligences.length}`, icon: <ClipboardCheck size={15} />, tab: 'diligences' as const },
          ].map((k) => (
            <button
              key={k.label}
              type="button"
              onClick={() => onJumpTab(k.tab)}
              className="p-3 rounded-xl border text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-[var(--text-muted)] mb-1">
                {k.icon}
                <span className="text-lg font-bold text-[var(--text-primary)]">{k.value}</span>
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)] truncate">{k.label}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Formal Judicial Police Metadata Form */}
      <div
        className="p-4 sm:p-5 rounded-2xl border space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Scale size={14} /> Dados do Procedimento Policial (PC / PF)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Tipo de Procedimento
            </label>
            <select
              value={activeCase.procedureType ?? 'IPL'}
              onChange={(e) =>
                onPatchCase({ procedureType: e.target.value as InvestigationProcedureType })
              }
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="IPL">IPL — Inquérito Policial</option>
              <option value="VPI">VPI — Verificação Preliminar</option>
              <option value="TCO">TCO — Termo Circunstanciado</option>
              <option value="PIC">PIC — Procedimento Investigatório</option>
              <option value="RELINT">RELINT — Relatório de Inteligência</option>
              <option value="Operação">Operação Policial</option>
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Grau de Sigilo
            </label>
            <select
              value={classification}
              onChange={(e) =>
                onPatchCase({ classification: e.target.value as InvestigationClassification })
              }
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Ostensivo">Ostensivo</option>
              <option value="Reservado">Reservado</option>
              <option value="Secreto">Secreto</option>
              <option value="Sigilo Judicial">Sigilo Judicial</option>
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Situação do Caso
            </label>
            <select
              value={activeCase.status}
              onChange={(e) =>
                onPatchCase({ status: e.target.value as InvestigationCase['status'] })
              }
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Em andamento">Em andamento</option>
              <option value="Em análise">Em análise</option>
              <option value="Concluído">Concluído / Relatado</option>
              <option value="Arquivado">Arquivado</option>
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Tipificação Penal / Crime
            </label>
            <input
              type="text"
              value={activeCase.crimeType ?? ''}
              onChange={(e) => onPatchCase({ crimeType: e.target.value })}
              placeholder="Ex: Art. 155 §4º CP / Lei 12.850/13"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Unidade / Delegacia / SR-PF
            </label>
            <input
              type="text"
              value={activeCase.policeUnit ?? ''}
              onChange={(e) => onPatchCase({ policeUnit: e.target.value })}
              placeholder="Ex: DEIC / 1ª DP / DRCOR-PF"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Autoridade Presidente / Responsável
            </label>
            <input
              type="text"
              value={activeCase.leadOfficer ?? ''}
              onChange={(e) => onPatchCase({ leadOfficer: e.target.value })}
              placeholder="Ex: Del. Fulano de Tal"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Processo Judicial / PJe / Vara
            </label>
            <input
              type="text"
              value={activeCase.courtProcess ?? ''}
              onChange={(e) => onPatchCase({ courtProcess: e.target.value })}
              placeholder="0000000-00.2026.8.00.0000"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Data de Instauração
            </label>
            <input
              type="date"
              value={activeCase.openedAt ?? ''}
              onChange={(e) => onPatchCase({ openedAt: e.target.value })}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--text-muted)] mb-1">
              Prazo Legal / Conclusão
            </label>
            <input
              type="date"
              value={activeCase.deadlineAt ?? ''}
              onChange={(e) => onPatchCase({ deadlineAt: e.target.value })}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
        </div>
      </div>

      {/* Síntese Executiva & Modus Operandi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          className="p-4 sm:p-5 rounded-2xl border space-y-2"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <label className="block text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Síntese Executiva dos Fatos
          </label>
          <textarea
            rows={5}
            value={activeCase.summary}
            onChange={(e) => onPatchCase({ summary: e.target.value })}
            placeholder="Descreva o histórico inicial, notícia-crime, contexto e objetivos da investigação..."
            className={`${inputCls} resize-y`}
            style={{ borderColor: 'var(--border-strong)' }}
          />
        </div>

        <div
          className="p-4 sm:p-5 rounded-2xl border space-y-2"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <label className="block text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Modus Operandi & Padrões Identificados
          </label>
          <textarea
            rows={5}
            value={activeCase.modusOperandi ?? ''}
            onChange={(e) => onPatchCase({ modusOperandi: e.target.value })}
            placeholder="Descreva a forma de atuação, divisão de tarefas, horários recorrentes, rotas e meios empregados..."
            className={`${inputCls} resize-y`}
            style={{ borderColor: 'var(--border-strong)' }}
          />
        </div>
      </div>
    </div>
  );
};

/* ==================== 2. CADASTROS OPERACIONAIS (PESSOAS, VEÍCULOS, LOCAIS, OSINT) ==================== */
export const InvestigationCadastrosView: React.FC<SharedProps> = ({
  activeCase,
  onPatchCase,
  onSendToLinkBoard,
}) => {
  const [subTab, setSubTab] = useState<'people' | 'vehicles' | 'locations' | 'comms'>('people');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  // Person form state
  const [pName, setPName] = useState('');
  const [pAlias, setPAlias] = useState('');
  const [pCpf, setPCpf] = useState('');
  const [pRg, setPRg] = useState('');
  const [pMother, setPMother] = useState('');
  const [pRole, setPRole] = useState<InvestigationPersonRecord['role']>('Investigado');
  const [pRisk, setPRisk] = useState<InvestigationPersonRecord['riskLevel']>('Médio');
  const [pPhone, setPPhone] = useState('');
  const [pNotes, setPNotes] = useState('');

  // Vehicle form state
  const [vPlate, setVPlate] = useState('');
  const [vModel, setVModel] = useState('');
  const [vColor, setVColor] = useState('');
  const [vYear, setVYear] = useState('');
  const [vChassi, setVChassi] = useState('');
  const [vStatus, setVStatus] = useState<InvestigationVehicleRecord['status']>('Monitorado');
  const [vOwner, setVOwner] = useState('');
  const [vNotes, setVNotes] = useState('');

  // Location form state
  const [lLabel, setLLabel] = useState('');
  const [lCat, setLCat] = useState<InvestigationLocationRecord['category']>('Local do Fato');
  const [lAddr, setLAddr] = useState('');
  const [lCity, setLCity] = useState('');
  const [lCoord, setLCoord] = useState('');
  const [lNotes, setLNotes] = useState('');

  // Comm/OSINT form state
  const [cChannel, setCChannel] = useState<InvestigationCommRecord['channel']>('Telefone / IMEI');
  const [cIdent, setCIdent] = useState('');
  const [cHolder, setCHolder] = useState('');
  const [cProv, setCProv] = useState('');
  const [cBreach, setCBreach] = useState<InvestigationCommRecord['breachStatus']>('Não solicitada');
  const [cNotes, setCNotes] = useState('');

  const people = activeCase.people ?? [];
  const vehicles = activeCase.vehicles ?? [];
  const locations = activeCase.locations ?? [];
  const comms = activeCase.comms ?? [];
  const q = search.trim().toLowerCase();

  const inputCls =
    'w-full px-3 py-2 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const item: InvestigationPersonRecord = {
      id: uid('pers'),
      fullName: pName.trim(),
      alias: pAlias.trim() || undefined,
      cpf: pCpf.trim() || undefined,
      rg: pRg.trim() || undefined,
      motherName: pMother.trim() || undefined,
      role: pRole,
      riskLevel: pRisk,
      phone: pPhone.trim() || undefined,
      notes: pNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onPatchCase({ people: [item, ...people] });
    setPName('');
    setPAlias('');
    setPCpf('');
    setPRg('');
    setPMother('');
    setPPhone('');
    setPNotes('');
    setFormOpen(false);
  };

  const handleAddVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vPlate.trim() && !vModel.trim()) return;
    const item: InvestigationVehicleRecord = {
      id: uid('veh'),
      plate: vPlate.trim().toUpperCase() || 'SEM PLACA',
      brandModel: vModel.trim() || 'Veículo não especificado',
      color: vColor.trim() || undefined,
      year: vYear.trim() || undefined,
      renavamOrChassis: vChassi.trim() || undefined,
      status: vStatus,
      ownerOrDriver: vOwner.trim() || undefined,
      notes: vNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onPatchCase({ vehicles: [item, ...vehicles] });
    setVPlate('');
    setVModel('');
    setVColor('');
    setVYear('');
    setVChassi('');
    setVOwner('');
    setVNotes('');
    setFormOpen(false);
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lLabel.trim() && !lAddr.trim()) return;
    const item: InvestigationLocationRecord = {
      id: uid('loc'),
      label: lLabel.trim() || lCat,
      category: lCat,
      address: lAddr.trim() || 'Endereço em levantamento',
      cityState: lCity.trim() || undefined,
      coordinates: lCoord.trim() || undefined,
      notes: lNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onPatchCase({ locations: [item, ...locations] });
    setLLabel('');
    setLAddr('');
    setLCity('');
    setLCoord('');
    setLNotes('');
    setFormOpen(false);
  };

  const handleAddComm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cIdent.trim()) return;
    const item: InvestigationCommRecord = {
      id: uid('comm'),
      channel: cChannel,
      identifier: cIdent.trim(),
      holder: cHolder.trim() || undefined,
      provider: cProv.trim() || undefined,
      breachStatus: cBreach,
      notes: cNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onPatchCase({ comms: [item, ...comms] });
    setCIdent('');
    setCHolder('');
    setCProv('');
    setCNotes('');
    setFormOpen(false);
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-4">
      {/* Sub-navigation + Search + Add */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'people', label: `Pessoas (${people.length})`, icon: <User size={14} /> },
              { id: 'vehicles', label: `Veículos (${vehicles.length})`, icon: <Car size={14} /> },
              { id: 'locations', label: `Locais (${locations.length})`, icon: <MapPin size={14} /> },
              { id: 'comms', label: `Telefones / OSINT (${comms.length})`, icon: <Phone size={14} /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                setFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-medium transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar cadastros..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-white shrink-0 cursor-pointer hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            {formOpen ? <X size={14} /> : <Plus size={14} />}
            <span>{formOpen ? 'Fechar' : 'Novo Cadastro'}</span>
          </button>
        </div>
      </div>

      {/* ADD FORM: PEOPLE */}
      {formOpen && subTab === 'people' && (
        <form
          onSubmit={handleAddPerson}
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
        >
          <div className="font-semibold text-[13.5px] text-[var(--text-primary)]">
            Cadastrar Pessoa / Envolvido
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              required
              type="text"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Nome completo *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={pAlias}
              onChange={(e) => setPAlias(e.target.value)}
              placeholder="Vulgo / Alcunha"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={pCpf}
              onChange={(e) => setPCpf(e.target.value)}
              placeholder="CPF"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={pRg}
              onChange={(e) => setPRg(e.target.value)}
              placeholder="RG / Órgão"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={pMother}
              onChange={(e) => setPMother(e.target.value)}
              placeholder="Nome da mãe (Filiação)"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <select
              value={pRole}
              onChange={(e) => setPRole(e.target.value as InvestigationPersonRecord['role'])}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Alvo Prioritário">Alvo Prioritário</option>
              <option value="Investigado">Investigado</option>
              <option value="Comparsa">Comparsa</option>
              <option value="Vítima">Vítima</option>
              <option value="Testemunha">Testemunha</option>
              <option value="Informante">Informante</option>
              <option value="Advogado">Advogado</option>
            </select>
            <select
              value={pRisk}
              onChange={(e) => setPRisk(e.target.value as InvestigationPersonRecord['riskLevel'])}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Baixo">Risco: Baixo</option>
              <option value="Médio">Risco: Médio</option>
              <option value="Alto">Risco: Alto</option>
              <option value="Crítico">Risco: Crítico</option>
            </select>
            <input
              type="text"
              value={pPhone}
              onChange={(e) => setPPhone(e.target.value)}
              placeholder="Telefone / Contato"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <input
            type="text"
            value={pNotes}
            onChange={(e) => setPNotes(e.target.value)}
            placeholder="Antecedentes, características físicas, observações..."
            className={inputCls}
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Salvar Pessoa
            </button>
          </div>
        </form>
      )}

      {/* ADD FORM: VEHICLES */}
      {formOpen && subTab === 'vehicles' && (
        <form
          onSubmit={handleAddVehicle}
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
        >
          <div className="font-semibold text-[13.5px] text-[var(--text-primary)]">
            Cadastrar Veículo
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              required
              type="text"
              value={vPlate}
              onChange={(e) => setVPlate(e.target.value)}
              placeholder="Placa (ex: ABC1D23) *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              required
              type="text"
              value={vModel}
              onChange={(e) => setVModel(e.target.value)}
              placeholder="Marca / Modelo *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={vColor}
              onChange={(e) => setVColor(e.target.value)}
              placeholder="Cor"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={vYear}
              onChange={(e) => setVYear(e.target.value)}
              placeholder="Ano"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={vChassi}
              onChange={(e) => setVChassi(e.target.value)}
              placeholder="RENAVAM / Chassi"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <select
              value={vStatus}
              onChange={(e) => setVStatus(e.target.value as InvestigationVehicleRecord['status'])}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Monitorado">Situação: Monitorado</option>
              <option value="Regular">Situação: Regular</option>
              <option value="Roubo/Furto">Situação: Roubo/Furto</option>
              <option value="Adulterado">Situação: Adulterado / Clonado</option>
              <option value="Apreendido">Situação: Apreendido</option>
            </select>
            <input
              type="text"
              value={vOwner}
              onChange={(e) => setVOwner(e.target.value)}
              placeholder="Proprietário / Condutor"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={vNotes}
              onChange={(e) => setVNotes(e.target.value)}
              placeholder="Observações / Pontos de leitura OCR"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Salvar Veículo
            </button>
          </div>
        </form>
      )}

      {/* ADD FORM: LOCATIONS */}
      {formOpen && subTab === 'locations' && (
        <form
          onSubmit={handleAddLocation}
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
        >
          <div className="font-semibold text-[13.5px] text-[var(--text-primary)]">
            Cadastrar Local / Endereço
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input
              required
              type="text"
              value={lLabel}
              onChange={(e) => setLLabel(e.target.value)}
              placeholder="Identificação (ex: Casa do Alvo, Galpão) *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <select
              value={lCat}
              onChange={(e) => setLCat(e.target.value as InvestigationLocationRecord['category'])}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Local do Fato">Local do Fato</option>
              <option value="Residência">Residência</option>
              <option value="Empresa/Sede">Empresa / Sede</option>
              <option value="Ponto de Encontro">Ponto de Encontro</option>
              <option value="Cativeiro/Depósito">Depósito / Cativeiro</option>
              <option value="Rota">Rota / Ponto de Passagem</option>
            </select>
            <input
              required
              type="text"
              value={lAddr}
              onChange={(e) => setLAddr(e.target.value)}
              placeholder="Logradouro, nº, bairro *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={lCity}
              onChange={(e) => setLCity(e.target.value)}
              placeholder="Cidade / UF"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={lCoord}
              onChange={(e) => setLCoord(e.target.value)}
              placeholder="Coordenadas (Lat, Lng)"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={lNotes}
              onChange={(e) => setLNotes(e.target.value)}
              placeholder="Observações de campo / câmeras"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Salvar Local
            </button>
          </div>
        </form>
      )}

      {/* ADD FORM: COMMS / OSINT */}
      {formOpen && subTab === 'comms' && (
        <form
          onSubmit={handleAddComm}
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
        >
          <div className="font-semibold text-[13.5px] text-[var(--text-primary)]">
            Cadastrar Telefone, Conta ou Artefato OSINT
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <select
              value={cChannel}
              onChange={(e) => setCChannel(e.target.value as InvestigationCommRecord['channel'])}
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Telefone / IMEI">Telefone / IMEI</option>
              <option value="WhatsApp / Telegram">WhatsApp / Telegram</option>
              <option value="E-mail">E-mail</option>
              <option value="Rede Social">Rede Social (@perfil)</option>
              <option value="IP / Domínio">IP / Domínio</option>
              <option value="Conta / PIX">Conta Bancária / PIX</option>
            </select>
            <input
              required
              type="text"
              value={cIdent}
              onChange={(e) => setCIdent(e.target.value)}
              placeholder="Número, @perfil, IP ou chave PIX *"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={cHolder}
              onChange={(e) => setCHolder(e.target.value)}
              placeholder="Titular / Alvo vinculado"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              value={cProv}
              onChange={(e) => setCProv(e.target.value)}
              placeholder="Operadora / Provedor / Banco"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <select
              value={cBreach}
              onChange={(e) =>
                setCBreach(e.target.value as InvestigationCommRecord['breachStatus'])
              }
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="Não solicitada">Quebra de sigilo: Não solicitada</option>
              <option value="Solicitada">Quebra de sigilo: Solicitada</option>
              <option value="Deferida">Quebra de sigilo: Deferida</option>
              <option value="Em análise">Quebra de sigilo: Em análise</option>
            </select>
            <input
              type="text"
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              placeholder="Observações / ERB / Logs"
              className={inputCls}
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Salvar Registro
            </button>
          </div>
        </form>
      )}

      {/* LIST: PEOPLE */}
      {subTab === 'people' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {people
            .filter(
              (p) =>
                !q ||
                p.fullName.toLowerCase().includes(q) ||
                (p.alias ?? '').toLowerCase().includes(q) ||
                (p.cpf ?? '').includes(q)
            )
            .map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border space-y-2"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[14.5px] text-[var(--text-primary)] truncate">
                      {p.fullName}
                      {p.alias && (
                        <span className="text-[12px] font-normal text-[var(--text-muted)] ml-1.5">
                          (&quot;{p.alias}&quot;)
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ background: 'var(--bg-active)', color: 'var(--text-active)' }}
                      >
                        {p.role}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          background: `${RISK_COLORS[p.riskLevel]}22`,
                          color: RISK_COLORS[p.riskLevel],
                        }}
                      >
                        Risco {p.riskLevel}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToLinkBoard({
                          kind: 'person',
                          label: p.fullName,
                          subtitle: p.cpf ? `CPF: ${p.cpf}` : p.alias ? `Vulgo: ${p.alias}` : p.role,
                          roleBadge: p.role,
                          customIcon: '👤',
                          notes: p.notes,
                        })
                      }
                      title="Enviar para o Quadro de Vínculos"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Network size={12} /> Vínculo
                    </button>
                    <button
                      type="button"
                      onClick={() => onPatchCase({ people: people.filter((x) => x.id !== p.id) })}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                  {p.cpf && <div>CPF: <strong>{p.cpf}</strong></div>}
                  {p.rg && <div>RG: <strong>{p.rg}</strong></div>}
                  {p.phone && <div>Tel: <strong>{p.phone}</strong></div>}
                  {p.motherName && <div className="col-span-2">Mãe: {p.motherName}</div>}
                </div>
                {p.notes && (
                  <p className="text-[12px] text-[var(--text-muted)] border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    {p.notes}
                  </p>
                )}
              </div>
            ))}
          {people.length === 0 && (
            <div className="col-span-full p-8 text-center rounded-xl border border-dashed text-[13px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
              Nenhuma pessoa cadastrada neste procedimento. Clique em <strong>+ Novo Cadastro</strong> para incluir alvos, investigados, vítimas ou testemunhas.
            </div>
          )}
        </div>
      )}

      {/* LIST: VEHICLES */}
      {subTab === 'vehicles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {vehicles
            .filter(
              (v) =>
                !q ||
                v.plate.toLowerCase().includes(q) ||
                v.brandModel.toLowerCase().includes(q) ||
                (v.ownerOrDriver ?? '').toLowerCase().includes(q)
            )
            .map((v) => (
              <div
                key={v.id}
                className="p-4 rounded-xl border space-y-2"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[13px] border bg-[var(--bg-canvas)] text-[var(--text-primary)]" style={{ borderColor: 'var(--border-strong)' }}>
                        {v.plate}
                      </span>
                      <span className="font-semibold text-[14px] text-[var(--text-primary)]">
                        {v.brandModel}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] mt-1">
                      {[v.color, v.year, v.status].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToLinkBoard({
                          kind: 'vehicle',
                          label: `${v.brandModel} (${v.plate})`,
                          subtitle: v.ownerOrDriver ? `Condutor: ${v.ownerOrDriver}` : v.status,
                          roleBadge: v.status,
                          customIcon: '🚗',
                          notes: v.notes,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Network size={12} /> Vínculo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onPatchCase({ vehicles: vehicles.filter((x) => x.id !== v.id) })
                      }
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                {v.ownerOrDriver && (
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    Proprietário/Condutor: <strong>{v.ownerOrDriver}</strong>
                  </div>
                )}
                {v.renavamOrChassis && (
                  <div className="text-[11.5px] font-mono text-[var(--text-muted)]">
                    RENAVAM/Chassi: {v.renavamOrChassis}
                  </div>
                )}
                {v.notes && <p className="text-[12px] text-[var(--text-muted)]">{v.notes}</p>}
              </div>
            ))}
          {vehicles.length === 0 && (
            <div className="col-span-full p-8 text-center rounded-xl border border-dashed text-[13px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
              Nenhum veículo cadastrado ainda.
            </div>
          )}
        </div>
      )}

      {/* LIST: LOCATIONS */}
      {subTab === 'locations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {locations
            .filter(
              (l) =>
                !q ||
                l.label.toLowerCase().includes(q) ||
                l.address.toLowerCase().includes(q) ||
                (l.cityState ?? '').toLowerCase().includes(q)
            )
            .map((l) => (
              <div
                key={l.id}
                className="p-4 rounded-xl border space-y-1.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[14px] text-[var(--text-primary)]">
                      {l.label}
                    </div>
                    <span className="inline-block text-[11px] px-2 py-0.5 rounded-full mt-0.5" style={{ background: 'var(--bg-active)', color: 'var(--text-active)' }}>
                      {l.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToLinkBoard({
                          kind: 'location',
                          label: l.label,
                          subtitle: l.address,
                          roleBadge: l.category,
                          customIcon: '📍',
                          notes: l.notes,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Network size={12} /> Vínculo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onPatchCase({ locations: locations.filter((x) => x.id !== l.id) })
                      }
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="text-[12.5px] text-[var(--text-secondary)]">
                  {l.address}
                  {l.cityState ? ` — ${l.cityState}` : ''}
                </div>
                {l.coordinates && (
                  <div className="text-[11.5px] font-mono text-[var(--text-muted)]">
                    GPS: {l.coordinates}
                  </div>
                )}
                {l.notes && <p className="text-[12px] text-[var(--text-muted)]">{l.notes}</p>}
              </div>
            ))}
          {locations.length === 0 && (
            <div className="col-span-full p-8 text-center rounded-xl border border-dashed text-[13px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
              Nenhum endereço ou local cadastrado ainda.
            </div>
          )}
        </div>
      )}

      {/* LIST: COMMS / OSINT */}
      {subTab === 'comms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {comms
            .filter(
              (c) =>
                !q ||
                c.identifier.toLowerCase().includes(q) ||
                (c.holder ?? '').toLowerCase().includes(q) ||
                c.channel.toLowerCase().includes(q)
            )
            .map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border space-y-1.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                      {c.identifier}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        {c.channel}
                      </span>
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                        style={{ background: 'var(--bg-active)', color: 'var(--text-active)' }}
                      >
                        Sigilo: {c.breachStatus}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToLinkBoard({
                          kind: c.channel === 'IP / Domínio' ? 'domain' : c.channel === 'Conta / PIX' ? 'finance' : 'phone',
                          label: c.identifier,
                          subtitle: c.holder || c.channel,
                          roleBadge: c.channel,
                          customIcon: c.channel === 'Conta / PIX' ? '💰' : '📱',
                          notes: c.notes,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Network size={12} /> Vínculo
                    </button>
                    <button
                      type="button"
                      onClick={() => onPatchCase({ comms: comms.filter((x) => x.id !== c.id) })}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                {(c.holder || c.provider) && (
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    {[c.holder && `Titular: ${c.holder}`, c.provider && `Provedor: ${c.provider}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
                {c.notes && <p className="text-[12px] text-[var(--text-muted)]">{c.notes}</p>}
              </div>
            ))}
          {comms.length === 0 && (
            <div className="col-span-full p-8 text-center rounded-xl border border-dashed text-[13px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
              Nenhum telefone, rede social, IP ou conta bancária cadastrada ainda.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ==================== 3. DILIGÊNCIAS & ORDENS DE MISSÃO ==================== */
export const InvestigationDiligencesView: React.FC<{
  activeCase: InvestigationCase;
  onPatchCase: (patch: Partial<InvestigationCase>) => void;
}> = ({ activeCase, onPatchCase }) => {
  const diligences = activeCase.diligences ?? [];
  const [statusFilter, setStatusFilter] = useState<'all' | InvestigationDiligence['status']>('all');
  const [kind, setKind] = useState<InvestigationDiligence['kind']>('Oitiva / Depoimento');
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<InvestigationDiligence['priority']>('Alta');

  const doneCount = diligences.filter((d) => d.status === 'Cumprida').length;
  const pct = diligences.length > 0 ? Math.round((doneCount / diligences.length) * 100) : 0;

  const inputCls =
    'w-full px-3 py-2 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: InvestigationDiligence = {
      id: uid('dil'),
      kind,
      title: title.trim(),
      assignee: assignee.trim() || undefined,
      dueDate: dueDate || undefined,
      priority,
      status: 'Pendente',
      createdAt: new Date().toISOString(),
    };
    onPatchCase({ diligences: [item, ...diligences] });
    setTitle('');
    setAssignee('');
    setDueDate('');
  };

  const filtered =
    statusFilter === 'all' ? diligences : diligences.filter((d) => d.status === statusFilter);

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      {/* Progress Header */}
      <div
        className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1 flex-1 min-w-[200px]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-semibold text-[var(--text-primary)]">
              Progresso das Diligências & Ordens de Missão
            </span>
            <span className="font-bold" style={{ color: 'var(--accent)' }}>
              {doneCount}/{diligences.length} ({pct}%)
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${pct}%`, background: 'var(--accent)' }}
            />
          </div>
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | InvestigationDiligence['status'])
          }
          className="px-3 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <option value="all">Todos os status</option>
          <option value="Pendente">Pendente</option>
          <option value="Em execução">Em execução</option>
          <option value="Aguardando Juízo">Aguardando Juízo</option>
          <option value="Cumprida">Cumprida</option>
          <option value="Frustrada">Frustrada</option>
        </select>
      </div>

      {/* New Diligence Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-2xl border space-y-3"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Nova Diligência / Ordem de Missão
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InvestigationDiligence['kind'])}
            className={inputCls}
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <option value="Oitiva / Depoimento">Oitiva / Depoimento</option>
            <option value="Mandado de Busca">Mandado de Busca e Apreensão</option>
            <option value="Mandado de Prisão">Mandado de Prisão</option>
            <option value="Quebra de Sigilo">Quebra de Sigilo (Tel/Bancário)</option>
            <option value="Perícia / Laudo">Perícia / Laudo Técnico</option>
            <option value="Vigilância / Campo">Vigilância / Levantamento de Campo</option>
            <option value="Ofício / Requisição">Ofício / Requisição</option>
          </select>
          <input
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Descrição da diligência *"
            className={`${inputCls} sm:col-span-2 lg:col-span-3`}
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <input
            type="text"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            placeholder="Responsável (Agente / Escrivão)"
            className={inputCls}
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={inputCls}
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as InvestigationDiligence['priority'])}
            className={inputCls}
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <option value="Normal">Prioridade: Normal</option>
            <option value="Alta">Prioridade: Alta</option>
            <option value="Urgente">Prioridade: Urgente</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </form>

      {/* Diligence List */}
      <div className="space-y-2.5">
        {filtered.map((d) => (
          <div
            key={d.id}
            className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    background: `${DILIGENCE_STATUS_COLORS[d.status]}22`,
                    color: DILIGENCE_STATUS_COLORS[d.status],
                  }}
                >
                  {d.kind}
                </span>
                {d.priority === 'Urgente' && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-red-500">
                    <AlertTriangle size={11} /> Urgente
                  </span>
                )}
                {d.status === 'Cumprida' && (
                  <CheckCircle2 size={14} className="text-emerald-500" />
                )}
              </div>
              <div
                className={`font-medium text-[14px] ${
                  d.status === 'Cumprida'
                    ? 'line-through text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {d.title}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--text-muted)]">
                {d.assignee && <span>Responsável: {d.assignee}</span>}
                {d.dueDate && <span>Prazo: {d.dueDate}</span>}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={d.status}
                onChange={(e) =>
                  onPatchCase({
                    diligences: diligences.map((x) =>
                      x.id === d.id
                        ? { ...x, status: e.target.value as InvestigationDiligence['status'] }
                        : x
                    ),
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border text-[12px] font-medium bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <option value="Pendente">Pendente</option>
                <option value="Em execução">Em execução</option>
                <option value="Aguardando Juízo">Aguardando Juízo</option>
                <option value="Cumprida">Cumprida</option>
                <option value="Frustrada">Frustrada</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  onPatchCase({ diligences: diligences.filter((x) => x.id !== d.id) })
                }
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="p-8 text-center rounded-xl border border-dashed text-[13px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
            Nenhuma diligência cadastrada neste filtro.
          </div>
        )}
      </div>
    </div>
  );
};
