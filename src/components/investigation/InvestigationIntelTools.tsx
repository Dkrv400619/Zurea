import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  Link2,
  Network,
  Printer,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AchScore,
  InvestigationCase,
  InvestigationLinkEdge,
  InvestigationLinkNode,
} from '../../types/workspace';

const ACH_NUMERIC: Record<AchScore, number> = {
  '++': 2,
  '+': 1,
  '0': 0,
  '-': -1,
  '--': -2,
};

export interface InvestigationIntelToolsProps {
  activeCase: InvestigationCase;
  allCases: InvestigationCase[];
  onSelectCase: (caseId: string) => void;
  onFocusNodeInBoard: (nodeId: string) => void;
  onJumpTab: (
    tab: 'overview' | 'cadastros' | 'diligences' | 'links' | 'timeline' | 'evidences' | 'ach'
  ) => void;
  onSaveReportAsNote?: (title: string, htmlContent: string) => void;
}

interface PathStep {
  node: InvestigationLinkNode;
  viaEdge?: InvestigationLinkEdge;
}

/**
 * BFS Shortest Path between two nodes in the undirected link graph (IBM i2 / Maltego style).
 */
function findShortestPath(
  nodes: InvestigationLinkNode[],
  edges: InvestigationLinkEdge[],
  startId: string,
  endId: string
): PathStep[] | null {
  if (!startId || !endId) return null;
  if (startId === endId) {
    const n = nodes.find((x) => x.id === startId);
    return n ? [{ node: n }] : null;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, Array<{ to: string; edge: InvestigationLinkEdge }>>();
  for (const e of edges) {
    if (!adj.has(e.fromId)) adj.set(e.fromId, []);
    if (!adj.has(e.toId)) adj.set(e.toId, []);
    adj.get(e.fromId)!.push({ to: e.toId, edge: e });
    adj.get(e.toId)!.push({ to: e.fromId, edge: e });
  }

  const visited = new Set<string>([startId]);
  const parent = new Map<string, { prev: string; edge: InvestigationLinkEdge }>();
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === endId) break;
    for (const neighbor of adj.get(cur) ?? []) {
      if (visited.has(neighbor.to)) continue;
      visited.add(neighbor.to);
      parent.set(neighbor.to, { prev: cur, edge: neighbor.edge });
      queue.push(neighbor.to);
    }
  }

  if (!visited.has(endId)) return null;

  const steps: PathStep[] = [];
  let cursor: string | undefined = endId;
  while (cursor) {
    const node = nodeMap.get(cursor);
    const link = parent.get(cursor);
    if (node) {
      steps.push({ node, viaEdge: link?.edge });
    }
    cursor = link?.prev;
  }
  return steps.reverse();
}

interface CrossCaseMatch {
  key: string;
  kind: 'Pessoa / CPF' | 'Veículo / Placa' | 'Telefone' | 'Local / Endereço' | 'Entidade Mural';
  value: string;
  otherCaseId: string;
  otherCaseCode: string;
  otherCaseTitle: string;
}

function normalizeMatchToken(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function findCrossCaseConnections(
  activeCase: InvestigationCase,
  allCases: InvestigationCase[]
): CrossCaseMatch[] {
  const matches: CrossCaseMatch[] = [];
  const seen = new Set<string>();

  const activeTokens = new Map<string, { kind: CrossCaseMatch['kind']; display: string }>();
  const register = (raw: string | undefined, kind: CrossCaseMatch['kind'], minLen = 5) => {
    const norm = normalizeMatchToken(raw);
    if (norm.length >= minLen && !activeTokens.has(`${kind}:${norm}`)) {
      activeTokens.set(`${kind}:${norm}`, { kind, display: (raw || '').trim() });
    }
  };

  for (const p of activeCase.people ?? []) {
    register(p.cpf, 'Pessoa / CPF', 6);
    register(p.fullName, 'Pessoa / CPF', 6);
    register(p.phone, 'Telefone', 8);
  }
  for (const v of activeCase.vehicles ?? []) {
    register(v.plate, 'Veículo / Placa', 6);
  }
  for (const l of activeCase.locations ?? []) {
    register(l.address, 'Local / Endereço', 8);
  }
  for (const n of activeCase.nodes ?? []) {
    register(n.label, 'Entidade Mural', 6);
    register(n.subtitle, 'Entidade Mural', 6);
  }

  for (const other of allCases) {
    if (other.id === activeCase.id) continue;
    const check = (raw: string | undefined, kind: CrossCaseMatch['kind'], minLen = 5) => {
      const norm = normalizeMatchToken(raw);
      if (norm.length < minLen) return;
      const hit = activeTokens.get(`${kind}:${norm}`);
      if (!hit) return;
      const dedupeKey = `${other.id}:${kind}:${norm}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      matches.push({
        key: dedupeKey,
        kind,
        value: hit.display,
        otherCaseId: other.id,
        otherCaseCode: other.code || 'SEM-COD',
        otherCaseTitle: other.title,
      });
    };

    for (const p of other.people ?? []) {
      check(p.cpf, 'Pessoa / CPF', 6);
      check(p.fullName, 'Pessoa / CPF', 6);
      check(p.phone, 'Telefone', 8);
    }
    for (const v of other.vehicles ?? []) {
      check(v.plate, 'Veículo / Placa', 6);
    }
    for (const l of other.locations ?? []) {
      check(l.address, 'Local / Endereço', 8);
    }
    for (const n of other.nodes ?? []) {
      check(n.label, 'Entidade Mural', 6);
      check(n.subtitle, 'Entidade Mural', 6);
    }
  }

  return matches;
}

interface OsintTransform {
  label: string;
  desc: string;
  url: string;
}

function buildOsintTransforms(
  kind: 'person' | 'company' | 'vehicle' | 'domain' | 'address' | 'phone',
  rawQuery: string
): OsintTransform[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const enc = encodeURIComponent(q);
  const digits = q.replace(/\D/g, '');

  switch (kind) {
    case 'person':
      return [
        {
          label: 'Google Dork (Exato)',
          desc: 'Busca por correspondência exata em páginas indexadas',
          url: `https://www.google.com/search?q=%22${enc}%22`,
        },
        {
          label: 'Google Dork (PDF / Diários)',
          desc: 'Busca menções em PDFs, DOU e documentos públicos',
          url: `https://www.google.com/search?q=%22${enc}%22+filetype%3Apdf`,
        },
        {
          label: 'Jusbrasil',
          desc: 'Processos judiciais e publicações em diários oficiais',
          url: `https://www.jusbrasil.com.br/busca?q=${enc}`,
        },
        {
          label: 'Escavador',
          desc: 'Vínculos societários, processos e registros públicos',
          url: `https://www.escavador.com/busca?q=${enc}`,
        },
      ];
    case 'company':
      return [
        {
          label: 'CNPJa / Receita',
          desc: 'Quadro societário (QSA), CNAE e situação cadastral',
          url: digits.length === 14
            ? `https://cnpja.com/office/${digits}`
            : `https://www.google.com/search?q=%22${enc}%22+CNPJ`,
        },
        {
          label: 'Portal da Transparência',
          desc: 'Contratos públicos, sanções CEIS/CNEP e convênios',
          url: `https://portaldatransparencia.gov.br/busca?termo=${enc}`,
        },
        {
          label: 'Jusbrasil (Empresa)',
          desc: 'Processos trabalhistas, cíveis e execuções fiscais',
          url: `https://www.jusbrasil.com.br/busca?q=${enc}`,
        },
      ];
    case 'domain':
      return [
        {
          label: 'crt.sh (Certificados SSL)',
          desc: 'Subdomínios e histórico de certificados TLS',
          url: `https://crt.sh/?q=${enc}`,
        },
        {
          label: 'Shodan',
          desc: 'Portas abertas, banners e infraestrutura exposta',
          url: `https://www.shodan.io/search?query=${enc}`,
        },
        {
          label: 'VirusTotal',
          desc: 'Reputação de domínio/IP, DNS passivo e ameaças',
          url: `https://www.virustotal.com/gui/search/${enc}`,
        },
        {
          label: 'Wayback Machine',
          desc: 'Capturas históricas do site ao longo do tempo',
          url: `https://web.archive.org/web/*/${enc}`,
        },
      ];
    case 'address':
      return [
        {
          label: 'Google Maps',
          desc: 'Visualização de satélite, rotas e pontos próximos',
          url: `https://www.google.com/maps/search/?api=1&query=${enc}`,
        },
        {
          label: 'OpenStreetMap',
          desc: 'Mapa aberto com coordenadas e logradouros',
          url: `https://www.openstreetmap.org/search?query=${enc}`,
        },
        {
          label: 'Google Dork (Endereço)',
          desc: 'Empresas ou registros vinculados ao endereço',
          url: `https://www.google.com/search?q=%22${enc}%22`,
        },
      ];
    case 'vehicle':
      return [
        {
          label: 'Consulta Placa (Google)',
          desc: 'Ocorrências públicas, leilões e anúncios da placa',
          url: `https://www.google.com/search?q=%22${enc}%22`,
        },
        {
          label: 'Placa FIPE / Histórico',
          desc: 'Referência de modelo, ano e características',
          url: `https://placafipe.com/placa/${encodeURIComponent(q.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}`,
        },
      ];
    case 'phone':
      return [
        {
          label: 'Google Dork (Telefone)',
          desc: 'Anúncios, cadastros e páginas com o número',
          url: `https://www.google.com/search?q=%22${enc}%22+OR+%22${encodeURIComponent(digits)}%22`,
        },
        {
          label: 'WhatsApp Check (wa.me)',
          desc: 'Verificar vínculo de conta WhatsApp (abre link oficial)',
          url: `https://wa.me/55${digits.replace(/^55/, '')}`,
        },
      ];
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildRelintMarkdownAndHtml(activeCase: InvestigationCase): {
  title: string;
  markdown: string;
  html: string;
} {
  const nowStr = new Date().toLocaleString('pt-BR');
  const title = `RELINT — ${activeCase.code || 'CASO'} — ${activeCase.title}`;

  // Rank ACH hypotheses
  const achRanking = activeCase.hypotheses
    .map((h) => {
      const score = activeCase.evidences.reduce((sum, ev) => {
        const val = activeCase.achMatrix[ev.id]?.[h.id] ?? '0';
        return sum + (ACH_NUMERIC[val] ?? 0);
      }, 0);
      return { ...h, score };
    })
    .sort((a, b) => b.score - a.score);

  const mdLines: string[] = [
    `# RELATÓRIO DE INTELIGÊNCIA / ANÁLISE INVESTIGATIVA`,
    ``,
    `- **Procedimento:** ${activeCase.procedureType || 'IPL'} · **Código:** ${activeCase.code || '—'}`,
    `- **Classificação:** ${activeCase.classification || 'Reservado'} · **Status:** ${activeCase.status}`,
    `- **Unidade:** ${activeCase.policeUnit || '—'} · **Responsável:** ${activeCase.leadOfficer || '—'}`,
    `- **Tipificação:** ${activeCase.crimeType || '—'}`,
    `- **Gerado em:** ${nowStr}`,
    ``,
    `## 1. Síntese Executiva & Modus Operandi`,
    activeCase.summary || '_Sem resumo registrado._',
    activeCase.modusOperandi ? `\n**Modus Operandi:** ${activeCase.modusOperandi}` : '',
    ``,
    `## 2. Alvos e Entidades Cadastradas`,
    `- **Pessoas (${activeCase.people?.length ?? 0}):** ${(activeCase.people ?? []).map((p) => `${p.fullName} (${p.role}${p.cpf ? ` · ${p.cpf}` : ''})`).join('; ') || 'Nenhum'}`,
    `- **Veículos (${activeCase.vehicles?.length ?? 0}):** ${(activeCase.vehicles ?? []).map((v) => `${v.plate} — ${v.brandModel || ''}`).join('; ') || 'Nenhum'}`,
    `- **Locais (${activeCase.locations?.length ?? 0}):** ${(activeCase.locations ?? []).map((l) => `${l.label} (${l.address})`).join('; ') || 'Nenhum'}`,
    ``,
    `## 3. Cronologia dos Fatos (${activeCase.timeline.length} registros)`,
    ...activeCase.timeline.map(
      (t) => `- **${t.dateTime || '—'}** [${t.rating}] — **${t.title}**: ${t.description || ''}`
    ),
    ``,
    `## 4. Cadeia de Custódia & Evidências (${activeCase.evidences.length})`,
    ...activeCase.evidences.map(
      (ev) =>
        `- **${ev.title}** (${ev.category} · ${ev.fileName}) — Coletado em ${ev.collectedAt || '—'} · SHA-256: \`${ev.sha256 || 'N/D'}\``
    ),
    ``,
    `## 5. Análise de Hipóteses Concorrentes (Matriz ACH)`,
    ...(achRanking.length > 0
      ? achRanking.map(
          (h, i) => `${i + 1}. **${h.title}** — Pontuação: **${h.score > 0 ? `+${h.score}` : h.score}**`
        )
      : ['_Nenhuma hipótese registrada._']),
  ];

  const html = `
    <h1>RELATÓRIO DE INTELIGÊNCIA — ${escapeHtml(activeCase.code || 'CASO')}</h1>
    <p><strong>Caso:</strong> ${escapeHtml(activeCase.title)}<br/>
    <strong>Classificação:</strong> ${escapeHtml(activeCase.classification || 'Reservado')} · <strong>Status:</strong> ${escapeHtml(activeCase.status)}<br/>
    <strong>Unidade:</strong> ${escapeHtml(activeCase.policeUnit || '—')} · <strong>Responsável:</strong> ${escapeHtml(activeCase.leadOfficer || '—')}<br/>
    <strong>Tipificação:</strong> ${escapeHtml(activeCase.crimeType || '—')}<br/>
    <strong>Emitido em:</strong> ${escapeHtml(nowStr)}</p>
    <h2>1. Síntese Executiva</h2>
    <p>${escapeHtml(activeCase.summary || 'Sem resumo registrado.')}</p>
    ${activeCase.modusOperandi ? `<p><strong>Modus Operandi:</strong> ${escapeHtml(activeCase.modusOperandi)}</p>` : ''}
    <h2>2. Cronologia dos Fatos (${activeCase.timeline.length})</h2>
    <ul>${activeCase.timeline.map((t) => `<li><strong>${escapeHtml(t.dateTime || '—')}</strong> [${escapeHtml(t.rating)}] — <strong>${escapeHtml(t.title)}</strong>: ${escapeHtml(t.description || '')}</li>`).join('') || '<li>Sem registros.</li>'}</ul>
    <h2>3. Evidências &amp; Cadeia de Custódia (${activeCase.evidences.length})</h2>
    <ul>${activeCase.evidences.map((ev) => `<li><strong>${escapeHtml(ev.title)}</strong> (${escapeHtml(ev.category)} · ${escapeHtml(ev.fileName)}) — SHA-256: <code>${escapeHtml(ev.sha256 || 'N/D')}</code></li>`).join('') || '<li>Sem evidências.</li>'}</ul>
    <h2>4. Conclusão Matriz ACH</h2>
    <ol>${achRanking.map((h) => `<li><strong>${escapeHtml(h.title)}</strong> — Score: <strong>${h.score > 0 ? `+${h.score}` : h.score}</strong></li>`).join('') || '<li>Sem hipóteses.</li>'}</ol>
  `.trim();

  return { title, markdown: mdLines.filter((l) => l !== undefined).join('\n'), html };
}

export const InvestigationIntelTools: React.FC<InvestigationIntelToolsProps> = ({
  activeCase,
  allCases,
  onSelectCase,
  onFocusNodeInBoard,
  onJumpTab,
  onSaveReportAsNote,
}) => {
  const [pathStartId, setPathStartId] = useState<string>(activeCase.nodes[0]?.id || '');
  const [pathEndId, setPathEndId] = useState<string>(
    activeCase.nodes[activeCase.nodes.length - 1]?.id || ''
  );
  const [osintKind, setOsintKind] = useState<
    'person' | 'company' | 'vehicle' | 'domain' | 'address' | 'phone'
  >('person');
  const [osintQuery, setOsintQuery] = useState<string>(
    activeCase.people?.[0]?.fullName || activeCase.nodes[0]?.label || ''
  );
  const [copiedReport, setCopiedReport] = useState(false);
  const [savedNoteFeedback, setSavedNoteFeedback] = useState(false);

  // 1. Social Network Analysis (Degree Centrality & Isolated Nodes)
  const sna = useMemo(() => {
    const degreeMap = new Map<string, number>();
    for (const n of activeCase.nodes) degreeMap.set(n.id, 0);
    for (const e of activeCase.edges) {
      degreeMap.set(e.fromId, (degreeMap.get(e.fromId) ?? 0) + 1);
      degreeMap.set(e.toId, (degreeMap.get(e.toId) ?? 0) + 1);
    }
    const ranked = activeCase.nodes
      .map((n) => ({ node: n, degree: degreeMap.get(n.id) ?? 0 }))
      .sort((a, b) => b.degree - a.degree);
    const maxDeg = Math.max(1, ranked[0]?.degree ?? 1);
    const isolated = ranked.filter((r) => r.degree === 0);
    return { ranked, maxDeg, isolated };
  }, [activeCase.nodes, activeCase.edges]);

  // 2. Shortest Path (BFS)
  const shortestPath = useMemo(
    () => findShortestPath(activeCase.nodes, activeCase.edges, pathStartId, pathEndId),
    [activeCase.nodes, activeCase.edges, pathStartId, pathEndId]
  );

  // 3. Cross-Case Entity Resolution
  const crossCaseMatches = useMemo(
    () => findCrossCaseConnections(activeCase, allCases),
    [activeCase, allCases]
  );

  // 4. Case Readiness / IPL Compliance Score
  const readiness = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const overdueDiligences = (activeCase.diligences ?? []).filter(
      (d) => d.status !== 'Cumprida' && d.status !== 'Frustrada' && d.dueDate && d.dueDate < todayIso
    ).length;
    const hashedEvidences = activeCase.evidences.filter((e) => Boolean(e.sha256?.trim())).length;

    const checks = [
      {
        label: 'Dossiê formal preenchido (Código, Tipificação e Unidade)',
        ok: Boolean(activeCase.code && activeCase.crimeType && activeCase.policeUnit),
        tab: 'overview' as const,
      },
      {
        label: 'Envolvidos ou objetos cadastrados',
        ok:
          (activeCase.people?.length ?? 0) +
            (activeCase.vehicles?.length ?? 0) +
            (activeCase.locations?.length ?? 0) >
          0,
        tab: 'cadastros' as const,
      },
      {
        label: 'Rede de vínculos mapeada (nós + conexões)',
        ok: activeCase.nodes.length >= 2 && activeCase.edges.length >= 1,
        tab: 'links' as const,
      },
      {
        label: 'Cronologia com classificação 4×4 (A1–D4)',
        ok: activeCase.timeline.length >= 1,
        tab: 'timeline' as const,
      },
      {
        label: `Evidências com integridade SHA-256 (${hashedEvidences}/${activeCase.evidences.length})`,
        ok: activeCase.evidences.length > 0 && hashedEvidences === activeCase.evidences.length,
        tab: 'evidences' as const,
      },
      {
        label: 'Matriz de Hipóteses Concorrentes (ACH) ativa',
        ok: activeCase.hypotheses.length >= 2,
        tab: 'ach' as const,
      },
      {
        label:
          overdueDiligences === 0
            ? 'Nenhuma diligência em atraso'
            : `${overdueDiligences} diligência(s) com prazo vencido`,
        ok: overdueDiligences === 0,
        tab: 'diligences' as const,
      },
    ];
    const done = checks.filter((c) => c.ok).length;
    const pct = Math.round((done / checks.length) * 100);
    return { checks, pct, overdueDiligences };
  }, [activeCase]);

  const osintTransforms = useMemo(
    () => buildOsintTransforms(osintKind, osintQuery),
    [osintKind, osintQuery]
  );

  const handleCopyRelint = () => {
    const { markdown } = buildRelintMarkdownAndHtml(activeCase);
    navigator.clipboard?.writeText(markdown).catch(() => {});
    setCopiedReport(true);
    window.setTimeout(() => setCopiedReport(false), 2200);
  };

  const handleSaveRelintToWorkspace = () => {
    if (!onSaveReportAsNote) return;
    const { title, html } = buildRelintMarkdownAndHtml(activeCase);
    onSaveReportAsNote(title, html);
    setSavedNoteFeedback(true);
    window.setTimeout(() => setSavedNoteFeedback(false), 2600);
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-20">
      {/* Top Banner: RELINT Export + Readiness Score */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section
          className="lg:col-span-2 p-4 sm:p-5 rounded-2xl border space-y-3.5"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={17} style={{ color: 'var(--accent)' }} />
              <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
                Prontidão &amp; Conformidade do IPL (CaseMap)
              </h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[12px] font-bold ${
                readiness.pct >= 80
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : readiness.pct >= 50
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-red-500/15 text-red-600 dark:text-red-400'
              }`}
            >
              {readiness.pct}% completo
            </span>
          </div>

          <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${readiness.pct}%`, background: 'var(--accent)' }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px]">
            {readiness.checks.map((chk) => (
              <button
                key={chk.label}
                type="button"
                onClick={() => onJumpTab(chk.tab)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                {chk.ok ? (
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle size={14} className="text-amber-500 shrink-0" />
                )}
                <span className="text-[var(--text-secondary)] truncate">{chk.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* RELINT Generator Card */}
        <section
          className="p-4 sm:p-5 rounded-2xl border flex flex-col justify-between gap-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileText size={16} style={{ color: 'var(--accent)' }} />
              <h2 className="text-[14.5px] font-bold text-[var(--text-primary)]">
                Relatório de Inteligência (RELINT)
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Consolide automaticamente Dossiê, Envolvidos, Cronologia 4×4, Evidências SHA-256 e Matriz ACH.
            </p>
          </div>
          <div className="space-y-2">
            {onSaveReportAsNote && (
              <button
                type="button"
                onClick={handleSaveRelintToWorkspace}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Sparkles size={14} />
                {savedNoteFeedback ? 'RELINT salvo como Nota!' : 'Gerar Nota RELINT no Workspace'}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyRelint}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <ClipboardCopy size={13} />
                {copiedReport ? 'Copiado!' : 'Copiar MD'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Printer size={13} /> Imprimir
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: IBM i2 / Palantir SNA (Centrality + Shortest Path) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Centrality Ranking */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Network size={16} style={{ color: 'var(--accent)' }} />
              <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
                Análise de Rede (Centralidade · IBM i2)
              </h3>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {activeCase.nodes.length} nós · {activeCase.edges.length} vínculos
            </span>
          </div>

          {sna.ranked.length === 0 ? (
            <p className="text-[12.5px] text-[var(--text-muted)] py-4 text-center">
              Adicione entidades no Quadro de Vínculos para calcular a centralidade da rede.
            </p>
          ) : (
            <div className="space-y-2">
              {sna.ranked.slice(0, 6).map((item, idx) => {
                const pct = Math.round((item.degree / sna.maxDeg) * 100);
                return (
                  <button
                    key={item.node.id}
                    type="button"
                    onClick={() => onFocusNodeInBoard(item.node.id)}
                    className="w-full p-2.5 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer space-y-1.5"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        #{idx + 1} · {item.node.label}
                        {item.node.roleBadge ? (
                          <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">
                            ({item.node.roleBadge})
                          </span>
                        ) : null}
                      </span>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {item.degree} vínculo(s)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(6, pct)}%`, background: 'var(--accent)' }}
                      />
                    </div>
                  </button>
                );
              })}

              {sna.isolated.length > 0 && (
                <div className="text-[11.5px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5 pt-1">
                  <AlertTriangle size={12} />
                  <span>
                    {sna.isolated.length} entidade(s) isolada(s) sem vínculo no mural:{' '}
                    {sna.isolated
                      .slice(0, 3)
                      .map((x) => x.node.label)
                      .join(', ')}
                    .
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Shortest Path Finder */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <GitBranch size={16} style={{ color: 'var(--accent)' }} />
            <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
              Rastreador de Caminho Mais Curto (A → B)
            </h3>
          </div>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Descubra em quantos saltos duas entidades do caso se conectam indiretamente.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={pathStartId}
              onChange={(e) => setPathStartId(e.target.value)}
              className="px-2.5 py-2 rounded-xl border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="">Origem (Entidade A)</option>
              {activeCase.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <select
              value={pathEndId}
              onChange={(e) => setPathEndId(e.target.value)}
              className="px-2.5 py-2 rounded-xl border text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <option value="">Destino (Entidade B)</option>
              {activeCase.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>

          <div
            className="p-3.5 rounded-xl border min-h-[110px] flex flex-col justify-center"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {!pathStartId || !pathEndId ? (
              <span className="text-[12px] text-[var(--text-muted)] text-center">
                Selecione duas entidades acima para traçar a cadeia de vínculos.
              </span>
            ) : !shortestPath ? (
              <div className="text-[12.5px] text-amber-600 dark:text-amber-400 text-center">
                Nenhum caminho conhecido conecta estas duas entidades no mural atual.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Caminho encontrado ({Math.max(0, shortestPath.length - 1)} salto(s)):
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                  {shortestPath.map((step, idx) => (
                    <React.Fragment key={step.node.id}>
                      {idx > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                          <ArrowRight size={12} />
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)]">
                            {step.viaEdge?.label || 'Vínculo'}
                          </span>
                          <ArrowRight size={12} />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onFocusNodeInBoard(step.node.id)}
                        className="px-2.5 py-1 rounded-lg border font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                      >
                        {step.node.label}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Cross-Case Resolution (Palantir) + OSINT Pivot (Maltego) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Cross-Case Intelligence */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radar size={16} style={{ color: 'var(--accent)' }} />
              <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
                Cruzamento Inter-Casos (Palantir)
              </h3>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {allCases.length} caso(s) analisado(s)
            </span>
          </div>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Detecta automaticamente CPFs, placas, telefones, endereços ou nomes repetidos em outros inquéritos.
          </p>

          {crossCaseMatches.length === 0 ? (
            <div
              className="p-4 rounded-xl border text-[12px] text-[var(--text-muted)] text-center"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              Nenhuma coincidência detectada com outros casos cadastrados no workspace.
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {crossCaseMatches.map((m) => (
                <div
                  key={m.key}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                  style={{
                    background: 'rgba(239, 68, 68, 0.06)',
                    borderColor: 'rgba(239, 68, 68, 0.25)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
                      <ShieldAlert size={13} className="text-red-500 shrink-0" />
                      <span className="truncate">{m.value}</span>
                      <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                        {m.kind}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      Também aparece em: <strong>{m.otherCaseCode}</strong> — {m.otherCaseTitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCase(m.otherCaseId)}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold text-white shrink-0 cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* OSINT Pivoting (Maltego Transforms) */}
        <section
          className="p-4 sm:p-5 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Compass size={16} style={{ color: 'var(--accent)' }} />
            <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
              Pivoteamento OSINT (Estilo Maltego)
            </h3>
          </div>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Consulte fontes abertas em 1 clique para pessoas, CNPJs, placas, telefones, endereços ou domínios/IPs.
          </p>

          <div className="flex flex-wrap gap-1.5 text-[11.5px]">
            {(
              [
                { id: 'person', label: 'Pessoa' },
                { id: 'company', label: 'Empresa / CNPJ' },
                { id: 'vehicle', label: 'Placa' },
                { id: 'phone', label: 'Telefone' },
                { id: 'address', label: 'Endereço' },
                { id: 'domain', label: 'Domínio / IP' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOsintKind(opt.id)}
                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  osintKind === opt.id
                    ? 'font-semibold text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={
                  osintKind === opt.id
                    ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                    : { borderColor: 'var(--border-subtle)' }
                }
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <Search size={14} className="text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={osintQuery}
              onChange={(e) => setOsintQuery(e.target.value)}
              placeholder="Digite nome, CNPJ, placa, telefone, endereço ou domínio..."
              className="flex-1 bg-transparent outline-none text-[13px] text-[var(--text-primary)]"
            />
          </div>

          {osintTransforms.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {osintTransforms.map((tr) => (
                <a
                  key={tr.label}
                  href={tr.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl border hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors flex items-start justify-between gap-2"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Globe size={12} style={{ color: 'var(--accent)' }} />
                      <span className="truncate">{tr.label}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                      {tr.desc}
                    </div>
                  </div>
                  <ExternalLink size={12} className="text-[var(--text-muted)] shrink-0 mt-0.5" />
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
