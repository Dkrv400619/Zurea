import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Car,
  Check,
  Clock,
  Copy,
  Download,
  FileAudio,
  FileText,
  FileVideo,
  FolderLock,
  Globe,
  Image as ImageIcon,
  Landmark,
  Link2,
  MapPin,
  Network,
  Phone,
  Plus,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  Siren,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  User,
  X,
  ZoomIn,
  ZoomOut,
  Camera,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  LayoutGrid,
  Radar,
} from 'lucide-react';
import {
  InvestigationCadastrosView,
  InvestigationDiligencesView,
  InvestigationDossierView,
} from './investigation/InvestigationRegistries';
import { InvestigationIntelTools } from './investigation/InvestigationIntelTools';
import { useWorkspace } from '../store/WorkspaceContext';
import { useDialog } from '../store/DialogContext';
import {
  AchScore,
  InvestigationCase,
  InvestigationEvidence,
  InvestigationLinkEdge,
  InvestigationLinkNode,
  InvestigationNodeKind,
  InvestigationTimelineItem,
  ReliabilityRating,
} from '../types/workspace';
import {
  deleteAttachmentBlob,
  getOrFetchAttachmentBlob,
  saveAttachmentBlob,
} from '../store/attachmentsDb';
import { uid } from '../utils/id';

type InvTab = 'overview' | 'cadastros' | 'diligences' | 'links' | 'timeline' | 'evidences' | 'ach' | 'intel';

const NODE_KIND_META: Record<
  InvestigationNodeKind,
  { label: string; short: string; emoji: string; color: string; bg: string; icon: React.ReactNode }
> = {
  occurrence: { label: 'Ocorrência / BO', short: 'Ocorrência', emoji: '🚨', color: '#e11d48', bg: 'rgba(225,29,72,0.14)', icon: <Siren size={15} /> },
  person: { label: 'Pessoa / Envolvido', short: 'Pessoa', emoji: '👤', color: '#dc2626', bg: 'rgba(220,38,38,0.12)', icon: <User size={15} /> },
  vehicle: { label: 'Veículo / Placa', short: 'Veículo', emoji: '🚗', color: '#d97706', bg: 'rgba(217,119,6,0.12)', icon: <Car size={15} /> },
  location: { label: 'Endereço / Local', short: 'Endereço', emoji: '📍', color: '#059669', bg: 'rgba(5,150,105,0.12)', icon: <MapPin size={15} /> },
  organization: { label: 'Empresa / CNPJ', short: 'Empresa', emoji: '🏢', color: '#2563eb', bg: 'rgba(37,99,235,0.12)', icon: <Building2 size={15} /> },
  phone: { label: 'Telefone / Conta', short: 'Telefone', emoji: '📱', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)', icon: <Phone size={15} /> },
  domain: { label: 'Domínio / IP / Rede', short: 'Rede/IP', emoji: '🌐', color: '#0891b2', bg: 'rgba(8,145,178,0.12)', icon: <Globe size={15} /> },
  document: { label: 'Documento / PDF', short: 'Doc/PDF', emoji: '📄', color: '#4f46e5', bg: 'rgba(79,70,229,0.12)', icon: <FileText size={15} /> },
  finance: { label: 'Conta / Transação', short: 'Financeiro', emoji: '💰', color: '#16a34a', bg: 'rgba(22,163,74,0.12)', icon: <Landmark size={15} /> },
  event: { label: 'Fato / Processo', short: 'Fato', emoji: '⚖️', color: '#db2777', bg: 'rgba(219,39,119,0.12)', icon: <Scale size={15} /> },
};

const QUICK_ICONS = ['🚨', '🕵️', '👤', '🧑', '🚗', '🏍️', '🚚', '📍', '🏠', '🏢', '📱', '💻', '📄', '💰', '⚖️', '🔑'];

const ROLE_PRESETS = [
  'Ocorrência',
  'Suspeito',
  'Alvo',
  'Vítima',
  'Testemunha',
  'Sócio',
  'Proprietário',
  'Local do Fato',
  'Veículo Envolvido',
];

const EDGE_LABEL_PRESETS = [
  'Envolvido na Ocorrência',
  'Proprietário do Veículo',
  'Conduzia Veículo',
  'Reside em',
  'Visto no Local',
  'Sócio da Empresa',
  'Ligou para',
  'Transferiu para',
];

function resizeImageToAvatarDataUrl(file: File, maxDim = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(reader.result || ''));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const RATING_LABELS: Record<ReliabilityRating, { label: string; color: string }> = {
  A1: { label: 'A1 — Confirmado', color: '#16a34a' },
  B2: { label: 'B2 — Provável', color: '#2563eb' },
  C3: { label: 'C3 — Em verificação', color: '#d97706' },
  D4: { label: 'D4 — Não confiável', color: '#dc2626' },
};

const ACH_CYCLE: AchScore[] = ['0', '+', '++', '-', '--'];
const ACH_NUMERIC: Record<AchScore, number> = { '++': 2, '+': 1, '0': 0, '-': -1, '--': -2 };

function createDemoCase(): InvestigationCase {
  const now = new Date().toISOString();
  return {
    id: 'inv-demo-case',
    title: 'Caso Modelo — Operação Horizonte (Análise de Vínculos & IPL)',
    code: 'IPL-2026/0418',
    status: 'Em andamento',
    procedureType: 'IPL',
    classification: 'Sigilo Judicial',
    crimeType: 'Lei 12.850/13 (Org. Criminosa) c/c Art. 155 §4º CP',
    policeUnit: 'DEIC / Polícia Judiciária',
    leadOfficer: 'Del. Titular — Equipe de Inteligência',
    openedAt: '2026-11-10',
    deadlineAt: '2026-12-30',
    modusOperandi:
      'Utilização de empresas de fachada e veículos registrados em nome de terceiros para deslocamento noturno em rodovias federais.',
    summary:
      'Exemplo prático padrão Polícia Civil / Polícia Federal demonstrando Dossiê de IPL, Cadastros Operacionais (Pessoas, Veículos, Locais, OSINT), Diligências, Quadro de Vínculos (Maltego/i2), Linha do Tempo (A1–D4), Cofre de Evidências (SHA-256) e Matriz ACH.',
    people: [
      {
        id: 'pers-demo-1',
        fullName: 'Alvo Alfa da Silva',
        alias: 'Alfa',
        cpf: '000.111.222-33',
        role: 'Alvo Prioritário',
        riskLevel: 'Alto',
        phone: '(11) 99999-0001',
        notes: 'Sócio administrador identificado via fonte aberta; histórico de deslocamentos noturnos na BR-101.',
        createdAt: now,
      },
    ],
    vehicles: [
      {
        id: 'veh-demo-1',
        plate: 'ABC-1D23',
        brandModel: 'Toyota Hilux Prata',
        color: 'Prata',
        year: '2024',
        status: 'Monitorado',
        ownerOrDriver: 'Empresa Beta Ltda',
        notes: 'Passagem registrada por OCR na BR-101 Km 214 às 22:15.',
        createdAt: now,
      },
    ],
    locations: [
      {
        id: 'loc-demo-1',
        label: 'Rodovia BR-101 · Km 214',
        category: 'Local do Fato',
        address: 'BR-101, Km 214 — Sentido Sul',
        cityState: 'Região Metropolitana',
        notes: 'Ponto de abordagem e registro fotográfico de passagem.',
        createdAt: now,
      },
    ],
    comms: [
      {
        id: 'comm-demo-1',
        channel: 'Telefone / IMEI',
        identifier: '(11) 99999-0001',
        holder: 'Alvo Alfa da Silva',
        provider: 'Operadora Nacional',
        breachStatus: 'Solicitada',
        notes: 'Requerimento de ERBs e extrato de chamadas protocolado.',
        createdAt: now,
      },
    ],
    diligences: [
      {
        id: 'dil-demo-1',
        kind: 'Quebra de Sigilo',
        title: 'Representação por quebra de sigilo telefônico e telemático (ERB) do terminal do Alvo Alfa',
        assignee: 'Equipe de Inteligência',
        dueDate: '2026-12-20',
        priority: 'Urgente',
        status: 'Aguardando Juízo',
        createdAt: now,
      },
      {
        id: 'dil-demo-2',
        kind: 'Oitiva / Depoimento',
        title: 'Oitiva formal de testemunha presencial da abordagem na BR-101',
        assignee: 'Escrivão Plantonista',
        dueDate: '2026-12-18',
        priority: 'Alta',
        status: 'Pendente',
        createdAt: now,
      },
    ],
    nodes: [
      { id: 'n0', kind: 'occurrence', label: 'BO #2026-0418 — Abordagem BR-101', subtitle: '25/11/2026 · 22:15', roleBadge: 'Ocorrência', customIcon: '🚨', x: 370, y: 190, notes: 'Ocorrência principal que originou o levantamento de vínculos.' },
      { id: 'n1', kind: 'person', label: 'Alvo Alfa', subtitle: 'CPF: 000.xxx.xxx-00', roleBadge: 'Suspeito', customIcon: '🕵️', x: 90, y: 80, notes: 'Sócio administrador identificado via fonte aberta.' },
      { id: 'n2', kind: 'organization', label: 'Empresa Beta Ltda', subtitle: 'CNPJ: 12.345.678/0001-90', roleBadge: 'Empresa', customIcon: '🏢', x: 670, y: 80, notes: 'Sede fiscal em endereço comercial compartilhado.' },
      { id: 'n3', kind: 'location', label: 'Rodovia BR-101 · Km 214', subtitle: 'Ponto de passagem', roleBadge: 'Local do Fato', customIcon: '📍', x: 670, y: 310, notes: 'Registro fotográfico de passagem às 22:15.' },
      { id: 'n4', kind: 'vehicle', label: 'Veículo Prata', subtitle: 'Placa: ABC-1D23', roleBadge: 'Veículo Envolvido', customIcon: '🚗', x: 90, y: 310, notes: 'Registrado em nome da Empresa Beta.' },
    ],
    edges: [
      { id: 'e0', fromId: 'n1', toId: 'n0', label: 'Envolvido na Ocorrência', confidence: 'alert' },
      { id: 'e1', fromId: 'n1', toId: 'n2', label: 'Sócio da Empresa', confidence: 'confirmed' },
      { id: 'e2', fromId: 'n4', toId: 'n0', label: 'Veículo da Ocorrência', confidence: 'alert' },
      { id: 'e3', fromId: 'n4', toId: 'n3', label: 'Visto no Local', confidence: 'probable' },
      { id: 'e4', fromId: 'n2', toId: 'n3', label: 'Sede próxima', confidence: 'hypothesis' },
    ],
    timeline: [
      {
        id: 't1',
        dateTime: '2026-11-10T09:00',
        title: 'Abertura da Empresa Beta Ltda',
        description: 'Constituição societária registrada na Junta Comercial com capital inicial elevado.',
        location: 'Junta Comercial',
        actors: 'Alvo Alfa',
        source: 'Consulta Pública CNPJ',
        rating: 'A1',
      },
      {
        id: 't2',
        dateTime: '2026-11-25T22:15',
        title: 'Passagem registrada na BR-101 Km 214',
        description: 'Veículo vinculado à empresa avistado em sentido sul fora do horário comercial.',
        location: 'BR-101 Km 214',
        actors: 'Veículo ABC-1D23',
        source: 'Relatório de Campo',
        rating: 'B2',
      },
    ],
    evidences: [],
    hypotheses: [
      { id: 'h1', title: 'H1 — Empresa de fachada ligada ao Alvo Alfa' },
      { id: 'h2', title: 'H2 — Operação logística regular terceirizada' },
    ],
    achMatrix: {},
    createdAt: now,
    updatedAt: now,
  };
}

function detectCategory(file: File): InvestigationEvidence['category'] {
  const t = file.type.toLowerCase();
  const n = file.name.toLowerCase();
  if (t === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(n)) return 'image';
  if (t.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/.test(n)) return 'audio';
  if (t.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/.test(n)) return 'video';
  return 'document';
}

export const InvestigationPage: React.FC = () => {
  const {
    state,
    createInvestigationCase,
    updateInvestigationCase,
    deleteInvestigationCase,
    createDocument,
    updateDocument,
    setRoute,
  } = useWorkspace();
  const { showPrompt, showConfirm, showAlert } = useDialog();

  const [tab, setTab] = useState<InvTab>('overview');
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    fromId: string;
    toId: string;
    label: string;
    confidence: InvestigationLinkEdge['confidence'];
  } | null>(null);
  const [boardZoom, setBoardZoom] = useState<number>(1);
  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const avatarUploadRef = useRef<HTMLInputElement | null>(null);

  // Timeline form state
  const [tlDate, setTlDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [tlTitle, setTlTitle] = useState('');
  const [tlDesc, setTlDesc] = useState('');
  const [tlLoc, setTlLoc] = useState('');
  const [tlActors, setTlActors] = useState('');
  const [tlSource, setTlSource] = useState('');
  const [tlRating, setTlRating] = useState<ReliabilityRating>('B2');
  const [tlFilter, setTlFilter] = useState<'ALL' | ReliabilityRating>('ALL');

  // Evidence Vault state
  const [evSearch, setEvSearch] = useState('');
  const [evCatFilter, setEvCatFilter] = useState<'all' | InvestigationEvidence['category']>('all');
  const [previewEvidence, setPreviewEvidence] = useState<{
    ev: InvestigationEvidence;
    objectUrl: string;
  } | null>(null);
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Ensure at least 1 demo case exists on first visit
  const cases = state?.investigations ?? [];
  useEffect(() => {
    if (state && (!state.investigations || state.investigations.length === 0)) {
      const demo = createDemoCase();
      updateInvestigationCase(demo.id, demo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCases = useMemo(() => {
    if (cases.length > 0) return cases;
    return [createDemoCase()];
  }, [cases]);

  const activeCase = useMemo(() => {
    return activeCases.find((c) => c.id === selectedCaseId) ?? activeCases[0];
  }, [activeCases, selectedCaseId]);

  useEffect(() => {
    if (!selectedCaseId && activeCase) {
      setSelectedCaseId(activeCase.id);
    }
  }, [activeCase, selectedCaseId]);

  // Revoke object URL on preview close/unmount
  useEffect(() => {
    return () => {
      if (previewEvidence?.objectUrl) {
        URL.revokeObjectURL(previewEvidence.objectUrl);
      }
    };
  }, [previewEvidence]);

  if (!state || !activeCase) return null;

  const persistCase = (patch: Partial<InvestigationCase>) => {
    // If still using synthetic demo not yet persisted, persist full case first
    const existsInState = (state.investigations ?? []).some((c) => c.id === activeCase.id);
    if (!existsInState) {
      const created = createInvestigationCase(activeCase.title, activeCase.code);
      updateInvestigationCase(created.id, { ...activeCase, ...patch, id: created.id });
      setSelectedCaseId(created.id);
    } else {
      updateInvestigationCase(activeCase.id, patch);
    }
  };

  // ==================== LINK BOARD HANDLERS ====================
  const handleAddNode = async (kind: InvestigationNodeKind) => {
    const label = await showPrompt({
      title: `Adicionar ${NODE_KIND_META[kind].label} ao Mural`,
      placeholder:
        kind === 'occurrence'
          ? 'Ex: BO #2026-0512 — Furto de Veículo'
          : kind === 'person'
            ? 'Ex: João da Silva'
            : kind === 'vehicle'
              ? 'Ex: Honda Civic Preto · ABC-1D23'
              : kind === 'location'
                ? 'Ex: Av. Paulista, 1000 — SP'
                : kind === 'organization'
                  ? 'Ex: Transportadora Gama Ltda'
                  : 'Nome, CPF/CNPJ, placa, domínio, telefone...',
      confirmLabel: 'Adicionar ao Mural',
    });
    if (!label || !label.trim()) return;
    const count = activeCase.nodes.length;
    const newNode: InvestigationLinkNode = {
      id: uid('node'),
      kind,
      label: label.trim(),
      subtitle: '',
      roleBadge: kind === 'occurrence' ? 'Ocorrência' : NODE_KIND_META[kind].short,
      customIcon: NODE_KIND_META[kind].emoji,
      x: 90 + (count % 4) * 230,
      y: 70 + Math.floor(count / 4) * 165,
      notes: '',
    };
    persistCase({ nodes: [...activeCase.nodes, newNode] });
    setSelectedNodeId(newNode.id);
  };

  const handleNodeClick = (nodeId: string) => {
    if (connectFromId) {
      if (connectFromId === nodeId) {
        setConnectFromId(null);
        return;
      }
      setPendingLinkModal({
        fromId: connectFromId,
        toId: nodeId,
        label: 'Envolvido na Ocorrência',
        confidence: 'alert',
      });
      setConnectFromId(null);
      return;
    }
    setSelectedNodeId(nodeId);
  };

  const handleConfirmLinkModal = () => {
    if (!pendingLinkModal) return;
    const edge: InvestigationLinkEdge = {
      id: uid('edge'),
      fromId: pendingLinkModal.fromId,
      toId: pendingLinkModal.toId,
      label: pendingLinkModal.label.trim() || 'Vinculado a',
      confidence: pendingLinkModal.confidence,
    };
    persistCase({ edges: [...activeCase.edges, edge] });
    setPendingLinkModal(null);
  };

  const handleArrangeStarLayout = () => {
    if (activeCase.nodes.length === 0) return;
    const centerNode =
      activeCase.nodes.find((n) => n.kind === 'occurrence') ?? activeCase.nodes[0];
    const others = activeCase.nodes.filter((n) => n.id !== centerNode.id);
    const cx = 420;
    const cy = 240;
    const radiusX = Math.max(250, Math.min(360, others.length * 46));
    const radiusY = Math.max(170, Math.min(250, others.length * 32));

    const arranged = activeCase.nodes.map((n) => {
      if (n.id === centerNode.id) return { ...n, x: cx, y: cy };
      const idx = others.findIndex((o) => o.id === n.id);
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        ...n,
        x: Math.max(24, Math.round(cx + Math.cos(angle) * radiusX)),
        y: Math.max(24, Math.round(cy + Math.sin(angle) * radiusY)),
      };
    });
    persistCase({ nodes: arranged });
  };

  const handleArrangeGridLayout = () => {
    if (activeCase.nodes.length === 0) return;
    const kindOrder: InvestigationNodeKind[] = [
      'occurrence',
      'person',
      'organization',
      'vehicle',
      'location',
      'phone',
      'domain',
      'finance',
      'document',
      'event',
    ];
    const sorted = [...activeCase.nodes].sort((a, b) => {
      const ka = kindOrder.indexOf(a.kind);
      const kb = kindOrder.indexOf(b.kind);
      if (ka !== kb) return ka - kb;
      return a.label.localeCompare(b.label, 'pt-BR');
    });
    const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(sorted.length))));
    const arrangedMap = new Map<string, { x: number; y: number }>();
    sorted.forEach((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      arrangedMap.set(n.id, {
        x: 40 + col * 260,
        y: 44 + row * 155,
      });
    });
    const arranged = activeCase.nodes.map((n) => {
      const pos = arrangedMap.get(n.id);
      return pos ? { ...n, x: pos.x, y: pos.y } : n;
    });
    persistCase({ nodes: arranged });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!draggingNode || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(
      10,
      Math.round((e.clientX - rect.left + canvasRef.current.scrollLeft) / boardZoom - draggingNode.offsetX)
    );
    const y = Math.max(
      10,
      Math.round((e.clientY - rect.top + canvasRef.current.scrollTop) / boardZoom - draggingNode.offsetY)
    );
    persistCase({
      nodes: activeCase.nodes.map((n) => (n.id === draggingNode.id ? { ...n, x, y } : n)),
    });
  };

  const selectedNode = activeCase.nodes.find((n) => n.id === selectedNodeId) ?? null;

  // ==================== TIMELINE HANDLERS ====================
  const handleAddTimeline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tlTitle.trim()) return;
    const item: InvestigationTimelineItem = {
      id: uid('tl'),
      dateTime: tlDate || new Date().toISOString().slice(0, 16),
      title: tlTitle.trim(),
      description: tlDesc.trim(),
      location: tlLoc.trim() || undefined,
      actors: tlActors.trim() || undefined,
      source: tlSource.trim() || undefined,
      rating: tlRating,
    };
    persistCase({ timeline: [...activeCase.timeline, item] });
    setTlTitle('');
    setTlDesc('');
    setTlLoc('');
    setTlActors('');
    setTlSource('');
  };

  const sortedTimeline = [...activeCase.timeline]
    .filter((t) => tlFilter === 'ALL' || t.rating === tlFilter)
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime));

  // ==================== EVIDENCE VAULT HANDLERS ====================
  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const added: InvestigationEvidence[] = [];
    for (const file of Array.from(files)) {
      const id = uid('ev');
      const meta = await saveAttachmentBlob(id, file);
      added.push({
        id,
        title: file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        sha256: meta.sha256,
        category: detectCategory(file),
        tags: [],
        notes: '',
        pageNotes: '',
        collectedAt: new Date().toISOString(),
        hasLocalBlob: true,
      });
    }

    persistCase({ evidences: [...added, ...activeCase.evidences] });
    e.target.value = '';
  };

  const handleOpenPreview = async (ev: InvestigationEvidence) => {
    const stored = await getOrFetchAttachmentBlob(ev.id, {
      name: ev.fileName,
      mimeType: ev.mimeType,
    });
    if (!stored || !stored.blob) {
      await showAlert({
        title: 'Arquivo não encontrado neste dispositivo',
        message:
          'Os metadados e hash SHA-256 estão sincronizados, mas o binário original não pôde ser baixado do servidor. Verifique sua conexão e sessão.',
      });
      return;
    }
    if (previewEvidence?.objectUrl) URL.revokeObjectURL(previewEvidence.objectUrl);
    const objectUrl = URL.createObjectURL(stored.blob);
    setPreviewEvidence({ ev, objectUrl });
  };

  const handleDownloadEvidence = async (ev: InvestigationEvidence) => {
    const stored = await getOrFetchAttachmentBlob(ev.id, {
      name: ev.fileName,
      mimeType: ev.mimeType,
    });
    if (!stored || !stored.blob) {
      await showAlert({
        title: 'Indisponível localmente',
        message: 'O arquivo original não está salvo localmente nem disponível no servidor.',
      });
      return;
    }
    const url = URL.createObjectURL(stored.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = ev.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreateNoteFromEvidence = (ev: InvestigationEvidence) => {
    const doc = createDocument(null, `Evidência — ${ev.title}`, ev.category === 'pdf' ? '📄' : '🖼️');
    updateDocument(doc.id, {
      content: `<h2>Evidência: ${ev.title}</h2>
<p><strong>Caso:</strong> ${activeCase.code} — ${activeCase.title}</p>
<p><strong>Arquivo:</strong> <code>${ev.fileName}</code> (${Math.max(1, Math.round(ev.sizeBytes / 1024))} KB)</p>
<p><strong>SHA-256 (Integridade):</strong> <code>${ev.sha256}</code></p>
<p><strong>Coletado em:</strong> ${new Date(ev.collectedAt).toLocaleString('pt-BR')}</p>
<h3>Anotações & Trechos</h3>
<p>${ev.notes || 'Escreva sua análise jurídica/investigativa aqui...'}</p>`,
    });
    setRoute({ page: 'document', id: doc.id });
  };

  // ==================== ACH MATRIX HANDLERS ====================
  const handleAddHypothesis = async () => {
    const title = await showPrompt({
      title: 'Nova Hipótese (ACH)',
      placeholder: 'Ex: H3 — Participação de terceiro intermediário',
      confirmLabel: 'Adicionar',
    });
    if (!title || !title.trim()) return;
    persistCase({
      hypotheses: [...activeCase.hypotheses, { id: uid('hyp'), title: title.trim() }],
    });
  };

  const cycleAchCell = (rowId: string, hypId: string) => {
    const cur = activeCase.achMatrix[rowId]?.[hypId] ?? '0';
    const next = ACH_CYCLE[(ACH_CYCLE.indexOf(cur) + 1) % ACH_CYCLE.length];
    persistCase({
      achMatrix: {
        ...activeCase.achMatrix,
        [rowId]: {
          ...(activeCase.achMatrix[rowId] ?? {}),
          [hypId]: next,
        },
      },
    });
  };

  const achRows = [
    ...activeCase.evidences.map((e) => ({ id: e.id, label: `📎 ${e.title}` })),
    ...activeCase.timeline.map((t) => ({ id: t.id, label: `🕒 ${t.title}` })),
  ];

  // ==================== EXPORT DOSSIER (PRINT / PDF) ====================
  const handleExportDossier = () => {
    const win = window.open('', '_blank', 'width=900,height=800');
    if (!win) return;
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" />
<title>Dossiê ${esc(activeCase.code)} — ${esc(activeCase.title)}</title>
<style>
  body { font-family: Inter, Arial, sans-serif; color: #1f2937; padding: 32px; max-width: 860px; margin: 0 auto; line-height: 1.5; }
  h1 { border-bottom: 2px solid #c86d20; padding-bottom: 8px; }
  h2 { margin-top: 28px; color: #9a3412; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; }
  code { font-size: 11px; background: #f3f4f6; padding: 2px 4px; border-radius: 4px; word-break: break-all; }
</style></head><body>
<h1>Dossiê Investigativo: ${esc(activeCase.code)} — ${esc(activeCase.title)}</h1>
<p><strong>Status:</strong> ${esc(activeCase.status)} | <strong>Gerado em:</strong> ${new Date().toLocaleString('pt-BR')}</p>
<p>${esc(activeCase.summary || 'Sem resumo.')}</p>
<h2>1. Nós e Vínculos (${activeCase.nodes.length} nós · ${activeCase.edges.length} conexões)</h2>
<ul>${activeCase.nodes.map((n) => `<li><strong>${esc(n.label)}</strong> (${NODE_KIND_META[n.kind].label})${n.subtitle ? ` — ${esc(n.subtitle)}` : ''}${n.notes ? `: ${esc(n.notes)}` : ''}</li>`).join('')}</ul>
<ul>${activeCase.edges.map((e) => {
      const a = activeCase.nodes.find((n) => n.id === e.fromId)?.label ?? '?';
      const b = activeCase.nodes.find((n) => n.id === e.toId)?.label ?? '?';
      return `<li>${esc(a)} <strong>→ ${esc(e.label)} →</strong> ${esc(b)} (${e.confidence})</li>`;
    }).join('')}</ul>
<h2>2. Linha do Tempo Cronológica (${activeCase.timeline.length} fatos)</h2>
<table><thead><tr><th>Data/Hora</th><th>Fato</th><th>Local / Envolvidos</th><th>Fonte / Grau</th></tr></thead><tbody>
${sortedTimeline.map((t) => `<tr><td>${esc(t.dateTime.replace('T', ' '))}</td><td><strong>${esc(t.title)}</strong><br/>${esc(t.description)}</td><td>${esc(t.location || '—')} / ${esc(t.actors || '—')}</td><td>${esc(t.source || '—')} (${t.rating})</td></tr>`).join('')}
</tbody></table>
<h2>3. Cofre de Evidências & Cadeia de Custódia SHA-256 (${activeCase.evidences.length} arquivos)</h2>
<table><thead><tr><th>Arquivo</th><th>Categoria</th><th>SHA-256</th><th>Anotações</th></tr></thead><tbody>
${activeCase.evidences.map((ev) => `<tr><td>${esc(ev.fileName)}</td><td>${ev.category.toUpperCase()}</td><td><code>${esc(ev.sha256)}</code></td><td>${esc(ev.notes || ev.pageNotes || '—')}</td></tr>`).join('')}
</tbody></table>
<script>window.print();</script>
</body></html>`;
    win.document.write(html);
    win.document.close();
  };

  const filteredEvidences = activeCase.evidences.filter((ev) => {
    if (evCatFilter !== 'all' && ev.category !== evCatFilter) return false;
    const q = evSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.fileName.toLowerCase().includes(q) ||
      ev.notes.toLowerCase().includes(q) ||
      ev.sha256.toLowerCase().includes(q)
    );
  });

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Top Investigation Header */}
      <div
        className="px-4 md:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto sm:flex-1">
          <span
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: 'var(--accent)' }}
          >
            <FolderLock size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <select
                aria-label="Selecionar caso de investigação"
                value={activeCase.id}
                onChange={(e) => {
                  setSelectedCaseId(e.target.value);
                  setSelectedNodeId(null);
                }}
                className="w-full max-w-full sm:w-auto sm:max-w-[380px] min-h-[44px] sm:min-h-0 font-bold text-[1rem] sm:text-[15px] bg-transparent text-[var(--text-primary)] outline-none cursor-pointer truncate pr-2"
              >
                {activeCases.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                    [{c.code}] {c.title}
                  </option>
                ))}
              </select>
              <span
                className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold"
                style={{ background: 'var(--accent-soft)', color: 'var(--text-active)' }}
              >
                {activeCase.status}
              </span>
            </div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              {activeCase.nodes.length} nós · {activeCase.edges.length} vínculos · {activeCase.timeline.length} fatos · {activeCase.evidences.length} evidências
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={async () => {
              const title = await showPrompt({
                title: 'Novo Caso / Investigação',
                placeholder: 'Ex: Operação Horizonte / Estudo de Caso Inquérito 04',
                confirmLabel: 'Criar Caso',
              });
              if (!title || !title.trim()) return;
              const created = createInvestigationCase(title.trim());
              setSelectedCaseId(created.id);
            }}
            className="flex-1 sm:flex-none min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-lg text-[0.875rem] sm:text-[12px] font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Plus size={15} /> Novo Caso
          </button>
          <button
            type="button"
            onClick={handleExportDossier}
            className="min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border text-[0.875rem] sm:text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <Printer size={15} /> Dossiê (PDF)
          </button>
          {cases.length > 1 && (
            <button
              type="button"
              onClick={async () => {
                const ok = await showConfirm({
                  title: 'Excluir Caso',
                  message: `Excluir "${activeCase.title}" permanentemente?`,
                  confirmLabel: 'Excluir',
                  danger: true,
                });
                if (ok) {
                  deleteInvestigationCase(activeCase.id);
                  setSelectedCaseId('');
                }
              }}
              className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10 cursor-pointer"
              title="Excluir caso"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs (Dropdown on mobile / Clean bar on desktop) */}
      <div
        className="sm:hidden px-4 py-2 border-b shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <select
          value={tab}
          onChange={(e) => setTab(e.target.value as InvTab)}
          className="w-full px-3 py-2 rounded-lg border text-[13.5px] font-medium bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <option value="overview">Dossiê / IPL</option>
          <option value="cadastros">Cadastros (Pessoas, Veículos, Locais, OSINT)</option>
          <option value="diligences">Diligências & Ordens de Missão</option>
          <option value="links">Quadro de Vínculos</option>
          <option value="timeline">Linha do Tempo (4×4)</option>
          <option value="evidences">Evidências & SHA-256</option>
          <option value="ach">Matriz de Hipóteses (ACH)</option>
          <option value="intel">Inteligência, Rede & OSINT</option>
        </select>
      </div>

      <div
        className="hidden sm:flex px-4 md:px-6 border-b items-center gap-1 overflow-x-auto no-scrollbar shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            { id: 'overview' as const, label: 'Dossiê / IPL', icon: <LayoutDashboard size={14} /> },
            { id: 'cadastros' as const, label: 'Cadastros', icon: <Database size={14} /> },
            { id: 'diligences' as const, label: 'Diligências', icon: <ClipboardCheck size={14} /> },
            { id: 'links' as const, label: 'Vínculos', icon: <Network size={14} /> },
            { id: 'timeline' as const, label: 'Cronologia', icon: <Clock size={14} /> },
            { id: 'evidences' as const, label: 'Evidências (SHA-256)', icon: <ShieldCheck size={14} /> },
            { id: 'ach' as const, label: 'Matriz ACH', icon: <Table2 size={14} /> },
            { id: 'intel' as const, label: 'Inteligência & OSINT', icon: <Radar size={14} /> },
          ]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-[12.5px] whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-[var(--accent)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ==================== TAB 0A: DOSSIÊ / IPL ==================== */}
      {tab === 'overview' && (
        <div className="flex-1 overflow-y-auto">
          <InvestigationDossierView
            activeCase={activeCase}
            onPatchCase={(patch) => persistCase(patch)}
            onJumpTab={(target) => setTab(target)}
          />
        </div>
      )}

      {/* ==================== TAB 0B: CADASTROS OPERACIONAIS ==================== */}
      {tab === 'cadastros' && (
        <div className="flex-1 overflow-y-auto">
          <InvestigationCadastrosView
            activeCase={activeCase}
            onPatchCase={(patch) => persistCase(patch)}
            onSendToLinkBoard={(nodeSpec) => {
              const idx = activeCase.nodes.length;
              const newNode: InvestigationLinkNode = {
                ...nodeSpec,
                id: uid('node'),
                x: 120 + (idx % 4) * 210,
                y: 90 + Math.floor(idx / 4) * 140,
              };
              persistCase({ nodes: [...activeCase.nodes, newNode] });
              setSelectedNodeId(newNode.id);
              setTab('links');
            }}
          />
        </div>
      )}

      {/* ==================== TAB 0C: DILIGÊNCIAS & ORDENS DE MISSÃO ==================== */}
      {tab === 'diligences' && (
        <div className="flex-1 overflow-y-auto">
          <InvestigationDiligencesView
            activeCase={activeCase}
            onPatchCase={(patch) => persistCase(patch)}
          />
        </div>
      )}

      {/* ==================== TAB 1: MURAL DE OCORRÊNCIAS & VÍNCULOS ==================== */}
      {tab === 'links' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Entity Palette Bar */}
          <div
            className="px-4 py-2 border-b flex flex-wrap items-center gap-1.5 shrink-0"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1">
              Mural:
            </span>
            {(Object.keys(NODE_KIND_META) as InvestigationNodeKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => handleAddNode(kind)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer ${
                  kind === 'occurrence' ? 'font-bold' : ''
                }`}
                style={{
                  borderColor: kind === 'occurrence' ? NODE_KIND_META[kind].color : 'var(--border-subtle)',
                  background: kind === 'occurrence' ? NODE_KIND_META[kind].bg : 'transparent',
                  color: NODE_KIND_META[kind].color,
                }}
              >
                {NODE_KIND_META[kind].icon}
                <span className="text-[var(--text-primary)]">{NODE_KIND_META[kind].short}</span>
              </button>
            ))}

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleArrangeStarLayout}
                title="Layout Radial: centraliza a Ocorrência e distribui os nós ao redor"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Sparkles size={12} /> Radial
              </button>
              <button
                type="button"
                onClick={handleArrangeGridLayout}
                title="Layout em Grade: agrupa os nós por categoria (Ocorrência, Pessoas, Empresas, Veículos...)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <LayoutGrid size={12} /> Grade
              </button>
              <div className="inline-flex items-center rounded-md border overflow-hidden text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setBoardZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
                  className="p-1 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                  title="Diminuir zoom"
                >
                  <ZoomOut size={12} />
                </button>
                <span className="px-1.5 font-mono text-[var(--text-muted)]">{Math.round(boardZoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setBoardZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
                  className="p-1 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                  title="Aumentar zoom"
                >
                  <ZoomIn size={12} />
                </button>
              </div>
              {connectFromId ? (
                <button
                  type="button"
                  onClick={() => setConnectFromId(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-semibold bg-red-500/15 text-red-500 cursor-pointer"
                >
                  Clique no nó destino (Cancelar)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedNodeId}
                  onClick={() => selectedNodeId && setConnectFromId(selectedNodeId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[12px] font-medium disabled:opacity-40 hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <Link2 size={13} /> Ligar Nós
                </button>
              )}
            </div>
          </div>

          {/* Interactive Mural Canvas + Selected Node Inspector */}
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
            <div
              ref={canvasRef}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={() => setDraggingNode(null)}
              onMouseLeave={() => setDraggingNode(null)}
              className="flex-1 relative overflow-auto min-h-[380px]"
              style={{
                backgroundImage:
                  'radial-gradient(var(--border-strong) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }}
            >
              <div
                className="relative min-w-[1150px] min-h-[700px] origin-top-left"
                style={{ transform: `scale(${boardZoom})` }}
              >
                {/* SVG Edges with Directional Arrowheads & Red-String Styling */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  <defs>
                    {(
                      [
                        ['alert', '#e11d48'],
                        ['confirmed', '#16a34a'],
                        ['probable', '#2563eb'],
                        ['hypothesis', '#9ca3af'],
                      ] as const
                    ).map(([key, color]) => (
                      <marker
                        key={key}
                        id={`arrow-${key}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
                      </marker>
                    ))}
                  </defs>
                  {activeCase.edges.map((edge) => {
                    const a = activeCase.nodes.find((n) => n.id === edge.fromId);
                    const b = activeCase.nodes.find((n) => n.id === edge.toId);
                    if (!a || !b) return null;
                    const x1 = a.x + 108;
                    const y1 = a.y + 42;
                    const x2 = b.x + 108;
                    const y2 = b.y + 42;
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;
                    const conf = edge.confidence || 'probable';
                    const stroke =
                      conf === 'alert'
                        ? '#e11d48'
                        : conf === 'confirmed'
                          ? '#16a34a'
                          : conf === 'probable'
                            ? '#2563eb'
                            : '#9ca3af';
                    const labelWidth = Math.min(180, Math.max(96, edge.label.length * 6.8 + 16));
                    return (
                      <g key={edge.id}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={stroke}
                          strokeWidth={conf === 'alert' ? 2.5 : 2}
                          strokeDasharray={
                            conf === 'hypothesis'
                              ? '5 4'
                              : conf === 'probable'
                                ? '8 3'
                                : undefined
                          }
                          markerEnd={`url(#arrow-${conf})`}
                        />
                        <rect
                          x={mx - labelWidth / 2}
                          y={my - 11}
                          width={labelWidth}
                          height={22}
                          rx={6}
                          fill="var(--bg-elevated)"
                          stroke={stroke}
                          strokeWidth={1.2}
                        />
                        <text
                          x={mx}
                          y={my + 4}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="600"
                          fill="var(--text-primary)"
                        >
                          {edge.label.slice(0, 24)}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Draggable Mural Cards with Profile Photo, Pin, Role Badge & Quick Link */}
                {activeCase.nodes.map((node) => {
                  const meta = NODE_KIND_META[node.kind] ?? NODE_KIND_META.person;
                  const isSelected = selectedNodeId === node.id;
                  const isConnectSource = connectFromId === node.id;
                  return (
                    <div
                      key={node.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        setDraggingNode({
                          id: node.id,
                          offsetX: (e.clientX - rect.left) / boardZoom,
                          offsetY: (e.clientY - rect.top) / boardZoom,
                        });
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeClick(node.id);
                      }}
                      className={`group absolute w-[216px] rounded-xl border p-2.5 pt-3 select-none cursor-grab active:cursor-grabbing transition-shadow ${
                        isSelected || isConnectSource ? 'ring-2 shadow-lg' : 'shadow-sm hover:shadow-md'
                      }`}
                      style={{
                        left: node.x,
                        top: node.y,
                        background: 'var(--bg-elevated)',
                        borderColor: isConnectSource
                          ? '#e11d48'
                          : isSelected
                            ? meta.color
                            : 'var(--border-strong)',
                        boxShadow: isSelected ? `0 0 0 2px ${meta.color}40` : undefined,
                      }}
                    >
                      {/* Mural Pushpin Dot */}
                      <span
                        className="absolute -top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-[var(--bg-canvas)] shadow-xs"
                        style={{ background: meta.color }}
                      />

                      {/* Quick Connect Button on Card */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConnectFromId(node.id);
                        }}
                        title="Puxar vínculo a partir deste nó"
                        className="absolute top-1.5 right-1.5 p-1 rounded-md opacity-70 group-hover:opacity-100 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Link2 size={12} />
                      </button>

                      <div className="flex items-center gap-2.5">
                        {node.avatarDataUrl ? (
                          <img
                            src={node.avatarDataUrl}
                            alt={node.label}
                            className="w-11 h-11 rounded-full object-cover border-2 shrink-0"
                            style={{ borderColor: meta.color }}
                          />
                        ) : (
                          <span
                            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-[20px] border"
                            style={{ background: meta.bg, borderColor: `${meta.color}44`, color: meta.color }}
                          >
                            {node.customIcon || meta.emoji}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 pr-4">
                          <span
                            className="inline-block px-1.5 py-0.2 rounded text-[9.5px] font-bold uppercase tracking-wider mb-0.5"
                            style={{ background: meta.bg, color: meta.color }}
                          >
                            {node.roleBadge || meta.short}
                          </span>
                          <div className="text-[12.5px] font-bold text-[var(--text-primary)] leading-tight truncate">
                            {node.label}
                          </div>
                          <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
                            {node.subtitle || meta.label}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Inspector Panel for Selected Node (Photo, Icon, Role, Details, Edges) */}
            {selectedNode && (
              <div
                className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l p-4 space-y-3.5 overflow-y-auto shrink-0"
                style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Editar Card no Mural
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Profile Photo / Thumbnail Upload */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                  {selectedNode.avatarDataUrl ? (
                    <img
                      src={selectedNode.avatarDataUrl}
                      alt={selectedNode.label}
                      className="w-14 h-14 rounded-full object-cover border-2 shrink-0"
                      style={{ borderColor: (NODE_KIND_META[selectedNode.kind] ?? NODE_KIND_META.person).color }}
                    />
                  ) : (
                    <span
                      className="w-14 h-14 rounded-full flex items-center justify-center text-[24px] shrink-0"
                      style={{
                        background: (NODE_KIND_META[selectedNode.kind] ?? NODE_KIND_META.person).bg,
                      }}
                    >
                      {selectedNode.customIcon || (NODE_KIND_META[selectedNode.kind] ?? NODE_KIND_META.person).emoji}
                    </span>
                  )}
                  <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => avatarUploadRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Camera size={13} /> Foto de Perfil / Veículo
                    </button>
                    {selectedNode.avatarDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          persistCase({
                            nodes: activeCase.nodes.map((n) =>
                              n.id === selectedNode.id ? { ...n, avatarDataUrl: undefined } : n
                            ),
                          })
                        }
                        className="text-[11px] text-red-500 hover:underline cursor-pointer text-left"
                      >
                        Remover foto
                      </button>
                    )}
                    <input
                      ref={avatarUploadRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await resizeImageToAvatarDataUrl(file);
                          persistCase({
                            nodes: activeCase.nodes.map((n) =>
                              n.id === selectedNode.id ? { ...n, avatarDataUrl: dataUrl } : n
                            ),
                          });
                        } catch {
                          await showAlert({
                            title: 'Erro na imagem',
                            message: 'Não foi possível processar esta foto.',
                          });
                        }
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                {/* Quick Icon / Emoji Picker */}
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Ícone do Card
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_ICONS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() =>
                          persistCase({
                            nodes: activeCase.nodes.map((n) =>
                              n.id === selectedNode.id ? { ...n, customIcon: em } : n
                            ),
                          })
                        }
                        className={`w-7 h-7 rounded-md text-[15px] flex items-center justify-center cursor-pointer border ${
                          selectedNode.customIcon === em
                            ? 'bg-[var(--bg-active)] border-[var(--accent)]'
                            : 'border-transparent hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Type, Role Badge, Name, Identifier, Notes */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={selectedNode.kind}
                      onChange={(e) =>
                        persistCase({
                          nodes: activeCase.nodes.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, kind: e.target.value as InvestigationNodeKind }
                              : n
                          ),
                        })
                      }
                      className="px-2 py-1.5 rounded-lg border text-[11.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      {(Object.keys(NODE_KIND_META) as InvestigationNodeKind[]).map((k) => (
                        <option key={k} value={k}>
                          {NODE_KIND_META[k].emoji} {NODE_KIND_META[k].short}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedNode.roleBadge || ''}
                      onChange={(e) =>
                        persistCase({
                          nodes: activeCase.nodes.map((n) =>
                            n.id === selectedNode.id ? { ...n, roleBadge: e.target.value } : n
                          ),
                        })
                      }
                      className="px-2 py-1.5 rounded-lg border text-[11.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <option value="">Papel / Etiqueta...</option>
                      {ROLE_PRESETS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) =>
                      persistCase({
                        nodes: activeCase.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                        ),
                      })
                    }
                    placeholder="Nome / Título da Ocorrência"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-[13px] font-semibold bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                  <input
                    type="text"
                    value={selectedNode.subtitle || ''}
                    placeholder="Nº BO, CPF, CNPJ, placa, endereço, telefone..."
                    onChange={(e) =>
                      persistCase({
                        nodes: activeCase.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, subtitle: e.target.value } : n
                        ),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                  <textarea
                    rows={3}
                    value={selectedNode.notes || ''}
                    placeholder="Anotações investigativas, histórico, observações..."
                    onChange={(e) =>
                      persistCase({
                        nodes: activeCase.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, notes: e.target.value } : n
                        ),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                </div>

                {/* Connections of this node */}
                <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Vínculos ({activeCase.edges.filter((e) => e.fromId === selectedNode.id || e.toId === selectedNode.id).length})
                  </div>
                  {activeCase.edges
                    .filter((e) => e.fromId === selectedNode.id || e.toId === selectedNode.id)
                    .map((edge) => {
                      const otherId = edge.fromId === selectedNode.id ? edge.toId : edge.fromId;
                      const other = activeCase.nodes.find((n) => n.id === otherId);
                      return (
                        <div
                          key={edge.id}
                          className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11.5px] border"
                          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="truncate">
                            <strong>{edge.label}</strong> → {other?.label ?? '?'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              persistCase({ edges: activeCase.edges.filter((x) => x.id !== edge.id) })
                            }
                            className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      );
                    })}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConnectFromId(selectedNode.id)}
                    className="flex-1 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    🔗 Ligar a outro nó
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      persistCase({
                        nodes: activeCase.nodes.filter((n) => n.id !== selectedNode.id),
                        edges: activeCase.edges.filter(
                          (e) => e.fromId !== selectedNode.id && e.toId !== selectedNode.id
                        ),
                      });
                      setSelectedNodeId(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-red-500/35 text-red-500 hover:bg-red-500/10 text-[12px] cursor-pointer"
                    title="Remover nó"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CHRONOLOGICAL TIMELINE ==================== */}
      {tab === 'timeline' && (
        <div className="flex-1 overflow-y-auto p-5 md:p-7">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Add Event Form */}
            <form
              onSubmit={handleAddTimeline}
              className="p-4 rounded-2xl border space-y-3"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Registrar Fato na Linha do Tempo
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5">
                <input
                  type="datetime-local"
                  value={tlDate}
                  onChange={(e) => setTlDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                  required
                />
                <input
                  type="text"
                  value={tlTitle}
                  onChange={(e) => setTlTitle(e.target.value)}
                  placeholder="Título do fato / evento..."
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                  required
                />
              </div>
              <textarea
                rows={2}
                value={tlDesc}
                onChange={(e) => setTlDesc(e.target.value)}
                placeholder="Descrição detalhada, evidências observadas..."
                className="w-full px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <div className="grid sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={tlLoc}
                  onChange={(e) => setTlLoc(e.target.value)}
                  placeholder="Local"
                  className="px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <input
                  type="text"
                  value={tlActors}
                  onChange={(e) => setTlActors(e.target.value)}
                  placeholder="Envolvidos"
                  className="px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <input
                  type="text"
                  value={tlSource}
                  onChange={(e) => setTlSource(e.target.value)}
                  placeholder="Fonte (ex: PDF p.12)"
                  className="px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <select
                  value={tlRating}
                  onChange={(e) => setTlRating(e.target.value as ReliabilityRating)}
                  className="px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  {(Object.keys(RATING_LABELS) as ReliabilityRating[]).map((r) => (
                    <option key={r} value={r}>
                      {RATING_LABELS[r].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <Plus size={14} /> Adicionar à Linha do Tempo
                </button>
              </div>
            </form>

            {/* Filter pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'A1', 'B2', 'C3', 'D4'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTlFilter(f)}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium border cursor-pointer ${
                    tlFilter === f
                      ? 'bg-[var(--bg-active)] text-[var(--text-active)] border-transparent'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {f === 'ALL' ? `Todos (${activeCase.timeline.length})` : RATING_LABELS[f].label}
                </button>
              ))}
            </div>

            {/* Vertical Timeline */}
            <div className="relative pl-6 border-l-2 space-y-4" style={{ borderColor: 'var(--border-strong)' }}>
              {sortedTimeline.map((item) => (
                <div
                  key={item.id}
                  className="relative p-4 rounded-xl border"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <span
                    className="absolute -left-[31px] top-5 w-3 h-3 rounded-full border-2 border-[var(--bg-canvas)]"
                    style={{ background: RATING_LABELS[item.rating].color }}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[11.5px] font-mono text-[var(--text-muted)]">
                        {item.dateTime.replace('T', ' · ')}
                      </div>
                      <h3 className="text-[14.5px] font-bold text-[var(--text-primary)]">{item.title}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-white"
                        style={{ background: RATING_LABELS[item.rating].color }}
                      >
                        {RATING_LABELS[item.rating].label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          persistCase({ timeline: activeCase.timeline.filter((x) => x.id !== item.id) })
                        }
                        className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-[13px] text-[var(--text-secondary)] mt-1.5">{item.description}</p>
                  )}
                  <div className="flex flex-wrap gap-3 mt-2 text-[11.5px] text-[var(--text-muted)]">
                    {item.location && <span>📍 {item.location}</span>}
                    {item.actors && <span>👤 {item.actors}</span>}
                    {item.source && <span>📄 Fonte: {item.source}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: EVIDENCE VAULT (PDF, IMAGES, AUDIO, SHA-256) ==================== */}
      {tab === 'evidences' && (
        <div className="flex-1 overflow-y-auto p-5 md:p-7">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* Upload Dropzone Bar */}
            <div
              className="p-5 rounded-2xl border-2 border-dashed flex flex-wrap items-center justify-between gap-4"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
            >
              <div className="space-y-1">
                <div className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
                  Anexar Evidências & Material de Estudo (PDF, Imagens, Áudio, Vídeo, Docs)
                </div>
                <div className="text-[12.5px] text-[var(--text-secondary)]">
                  Cada arquivo gera automaticamente um <strong>Hash SHA-256</strong> para cadeia de custódia e abre no visualizador embutido.
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Upload size={15} /> Enviar PDF / Imagem / Arquivo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,image/*,audio/*,video/*,.doc,.docx,.xls,.xlsx,.csv,.txt,.md"
                className="hidden"
                onChange={handleUploadFiles}
              />
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border flex-1 min-w-[220px]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              >
                <Search size={14} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={evSearch}
                  onChange={(e) => setEvSearch(e.target.value)}
                  placeholder="Filtrar por nome, anotação ou hash SHA-256..."
                  className="flex-1 bg-transparent outline-none text-[13px] text-[var(--text-primary)]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(['all', 'pdf', 'image', 'audio', 'video', 'document'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEvCatFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer ${
                      evCatFilter === cat
                        ? 'bg-[var(--bg-active)] text-[var(--text-active)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {cat === 'all' ? 'Todos' : cat.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* Evidences Grid */}
            {filteredEvidences.length === 0 ? (
              <div
                className="p-10 rounded-2xl border text-center text-[13px] text-[var(--text-muted)]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                Nenhuma evidência anexada ainda. Clique em <strong>Enviar PDF / Imagem / Arquivo</strong> acima para começar.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filteredEvidences.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-2xl border space-y-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {ev.category === 'pdf' && <FileText size={18} />}
                          {ev.category === 'image' && <ImageIcon size={18} />}
                          {ev.category === 'audio' && <FileAudio size={18} />}
                          {ev.category === 'video' && <FileVideo size={18} />}
                          {ev.category === 'document' && <FileText size={18} />}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-[13.5px] text-[var(--text-primary)] truncate">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {ev.fileName} · {Math.max(1, Math.round(ev.sizeBytes / 1024))} KB ·{' '}
                            {new Date(ev.collectedAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAttachmentBlob(ev.id).catch(() => {});
                          persistCase({
                            evidences: activeCase.evidences.filter((x) => x.id !== ev.id),
                          });
                        }}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        title="Remover evidência"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {/* SHA-256 Chain of Custody */}
                    <div
                      className="px-2.5 py-1.5 rounded-lg text-[10.5px] font-mono flex items-center justify-between gap-2"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <span className="truncate">SHA-256: {ev.sha256}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(ev.sha256).catch(() => {});
                          setCopiedHashId(ev.id);
                          setTimeout(() => setCopiedHashId(null), 1500);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 text-[var(--accent)] cursor-pointer"
                      >
                        {copiedHashId === ev.id ? <Check size={11} /> : <Copy size={11} />}
                        {copiedHashId === ev.id ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>

                    {/* Page / Study / Investigation Notes */}
                    <textarea
                      rows={2}
                      value={ev.notes}
                      onChange={(e) =>
                        persistCase({
                          evidences: activeCase.evidences.map((x) =>
                            x.id === ev.id ? { ...x, notes: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Anotações (ex: pág. 12 — Art. 5º / Contradição no depoimento)..."
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[12px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(ev)}
                        className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        Visualizar {ev.category.toUpperCase()}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCreateNoteFromEvidence(ev)}
                        className="px-2.5 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Criar Nota
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadEvidence(ev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Download size={12} /> Baixar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: ACH HYPOTHESIS MATRIX ==================== */}
      {tab === 'ach' && (
        <div className="flex-1 overflow-y-auto p-5 md:p-7">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
                  Matriz de Hipóteses Concorrentes (ACH)
                </h2>
                <p className="text-[12.5px] text-[var(--text-secondary)]">
                  Método analítico de inteligência: clique nas células para avaliar se cada fato/evidência confirma (<code>++</code>/<code>+</code>) ou refuta (<code>-</code>/<code>--</code>) cada hipótese.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddHypothesis}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus size={13} /> Nova Hipótese
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-[12.5px] border-collapse">
                <thead>
                  <tr style={{ background: 'var(--bg-subtle)' }}>
                    <th className="p-3 text-left border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      Evidência / Fato
                    </th>
                    {activeCase.hypotheses.map((h) => (
                      <th
                        key={h.id}
                        className="p-3 text-center border-b border-l min-w-[150px]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>{h.title}</span>
                          {activeCase.hypotheses.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                persistCase({
                                  hypotheses: activeCase.hypotheses.filter((x) => x.id !== h.id),
                                })
                              }
                              className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {achRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeCase.hypotheses.length + 1}
                        className="p-6 text-center text-[var(--text-muted)]"
                      >
                        Adicione fatos na Linha do Tempo ou arquivos no Cofre de Evidências para cruzar na matriz ACH.
                      </td>
                    </tr>
                  ) : (
                    achRows.map((row) => (
                      <tr key={row.id} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="p-2.5 font-medium text-[var(--text-primary)]">{row.label}</td>
                        {activeCase.hypotheses.map((h) => {
                          const val = activeCase.achMatrix[row.id]?.[h.id] ?? '0';
                          const style =
                            val === '++'
                              ? { background: 'rgba(22,163,74,0.22)', color: '#15803d' }
                              : val === '+'
                                ? { background: 'rgba(34,197,94,0.12)', color: '#16a34a' }
                                : val === '-'
                                  ? { background: 'rgba(249,115,22,0.15)', color: '#ea580c' }
                                  : val === '--'
                                    ? { background: 'rgba(220,38,38,0.2)', color: '#dc2626' }
                                    : { background: 'transparent', color: 'var(--text-muted)' };
                          return (
                            <td
                              key={h.id}
                              onClick={() => cycleAchCell(row.id, h.id)}
                              className="p-2 text-center border-l font-mono font-bold cursor-pointer select-none hover:opacity-80"
                              style={{ ...style, borderColor: 'var(--border-subtle)' }}
                              title="Clique para alternar: 0 → + → ++ → - → --"
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 font-bold" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-strong)' }}>
                    <td className="p-3">Pontuação Total (Suporte)</td>
                    {activeCase.hypotheses.map((h) => {
                      const total = achRows.reduce(
                        (sum, r) => sum + ACH_NUMERIC[activeCase.achMatrix[r.id]?.[h.id] ?? '0'],
                        0
                      );
                      return (
                        <td
                          key={h.id}
                          className="p-3 text-center border-l font-mono"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: total > 0 ? '#16a34a' : total < 0 ? '#dc2626' : 'var(--text-secondary)',
                          }}
                        >
                          {total > 0 ? `+${total}` : total}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 8: INTELIGÊNCIA, REDE & OSINT ==================== */}
      {tab === 'intel' && (
        <InvestigationIntelTools
          activeCase={activeCase}
          allCases={activeCases}
          onSelectCase={(caseId) => {
            setSelectedCaseId(caseId);
            setSelectedNodeId(null);
            setTab('overview');
          }}
          onFocusNodeInBoard={(nodeId) => {
            setSelectedNodeId(nodeId);
            setTab('links');
          }}
          onJumpTab={(nextTab) => setTab(nextTab)}
          onSaveReportAsNote={(title, htmlContent) => {
            const doc = createDocument(null, title, '🕵️');
            updateDocument(doc.id, { content: htmlContent });
            setRoute({ page: 'document', id: doc.id });
          }}
        />
      )}

      {/* ==================== BUILT-IN PDF / IMAGE / AUDIO / VIDEO VIEWER MODAL ==================== */}
      {previewEvidence && (
        <div
          className="fixed inset-0 z-[9995] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
          onMouseDown={() => {
            URL.revokeObjectURL(previewEvidence.objectUrl);
            setPreviewEvidence(null);
          }}
        >
          <div
            className="w-full max-w-5xl h-[88vh] rounded-2xl border overflow-hidden flex flex-col"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <div className="font-bold text-[14px] text-[var(--text-primary)] truncate">
                  {previewEvidence.ev.fileName}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  SHA-256: {previewEvidence.ev.sha256}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadEvidence(previewEvidence.ev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <Download size={13} /> Baixar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewEvidence.objectUrl);
                    setPreviewEvidence(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-center justify-center bg-black/20 p-3">
              {previewEvidence.ev.category === 'pdf' && (
                <iframe
                  src={previewEvidence.objectUrl}
                  title={previewEvidence.ev.fileName}
                  className="w-full h-full rounded-lg bg-white"
                />
              )}
              {previewEvidence.ev.category === 'image' && (
                <img
                  src={previewEvidence.objectUrl}
                  alt={previewEvidence.ev.fileName}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                />
              )}
              {previewEvidence.ev.category === 'audio' && (
                <audio controls src={previewEvidence.objectUrl} className="w-full max-w-lg" />
              )}
              {previewEvidence.ev.category === 'video' && (
                <video controls src={previewEvidence.objectUrl} className="max-w-full max-h-full rounded-lg" />
              )}
              {previewEvidence.ev.category === 'document' && (
                <div className="text-center space-y-3 p-6">
                  <FileText size={40} className="mx-auto text-[var(--text-muted)]" />
                  <div className="text-[13.5px] text-[var(--text-primary)]">
                    Pré-visualização direta indisponível para este formato. Clique em <strong>Baixar</strong> para abrir no dispositivo.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK LINK / CONNECTION MODAL ==================== */}
      {pendingLinkModal && (
        <div
          className="fixed inset-0 z-[9996] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={() => setPendingLinkModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Link2 size={16} style={{ color: 'var(--accent)' }} /> Criar Vínculo no Mural
              </h3>
              <button
                type="button"
                onClick={() => setPendingLinkModal(null)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="text-[12px] text-[var(--text-secondary)]">
              De{' '}
              <strong className="text-[var(--text-primary)]">
                {activeCase.nodes.find((n) => n.id === pendingLinkModal.fromId)?.label}
              </strong>{' '}
              → para{' '}
              <strong className="text-[var(--text-primary)]">
                {activeCase.nodes.find((n) => n.id === pendingLinkModal.toId)?.label}
              </strong>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Tipo de Relação
              </label>
              <input
                type="text"
                value={pendingLinkModal.label}
                onChange={(e) =>
                  setPendingLinkModal((p) => (p ? { ...p, label: e.target.value } : p))
                }
                placeholder="Ex: Envolvido na Ocorrência, Proprietário..."
                className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
                autoFocus
              />
              <div className="flex flex-wrap gap-1 pt-1">
                {EDGE_LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setPendingLinkModal((p) => (p ? { ...p, label: preset } : p))
                    }
                    className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer ${
                      pendingLinkModal.label === preset
                        ? 'bg-[var(--bg-active)] text-[var(--text-active)] border-transparent font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Estilo / Confiança do Fio
              </label>
              <div className="grid grid-cols-2 gap-1.5 text-[12px]">
                {(
                  [
                    { id: 'alert' as const, label: 'Fio Vermelho (Alerta)', color: '#e11d48' },
                    { id: 'confirmed' as const, label: 'Confirmado (Verde)', color: '#16a34a' },
                    { id: 'probable' as const, label: 'Provável (Azul)', color: '#2563eb' },
                    { id: 'hypothesis' as const, label: 'Hipótese (Tracejado)', color: '#6b7280' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setPendingLinkModal((p) => (p ? { ...p, confidence: opt.id } : p))
                    }
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                      pendingLinkModal.confidence === opt.id
                        ? 'ring-2 ring-[var(--accent)] font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: opt.color }} />
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingLinkModal(null)}
                className="px-3.5 py-1.5 rounded-lg border text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmLinkModal}
                className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                Criar Vínculo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
