import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  Network,
  Search,
  ZoomIn,
  ZoomOut,
  Columns2,
  RotateCcw,
  Sparkles,
  SlidersHorizontal,
  Maximize,
  Crosshair,
  X,
  ExternalLink,
  GitFork,
  Orbit,
  LayoutGrid,
  Share2,
  Link2,
  Clock,
  Unlink,
} from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';
import { useVaultStore } from '../store/stores/useVaultStore';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';
import { useOverlayBackHandler } from '../core/navigation/overlayHistory';
import { computeGraphInsights } from '../core/graph/graphInsights';
import { AppRoute, Entity, Space } from '../types/workspace';
import { extractStructuredWikiLinks } from '../utils/backlinks';

type GraphLayoutMode = 'force' | 'clusters' | 'hierarchy' | 'radial';
type ColorByMode = 'space' | 'kind' | 'status';
type LabelMode = 'auto' | 'always' | 'hover';

interface GraphNode {
  id: string;
  label: string;
  icon?: string;
  kind: 'space' | 'database' | 'document' | 'entity';
  spaceId: string | null;
  parentId: string | null;
  baseColor: string;
  statusColor?: string;
  degree: number;
  route: AppRoute;
}

interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: 'hierarchy' | 'relation' | 'wikilink';
}

interface SimNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GraphPrefs {
  layout: GraphLayoutMode;
  colorBy: ColorByMode;
  labelMode: LabelMode;
  curvedEdges: boolean;
  showArrows: boolean;
  showSpaces: boolean;
  showDbs: boolean;
  showDocs: boolean;
  showEntities: boolean;
  hideOrphans: boolean;
  showHierarchyEdges: boolean;
  showRelationEdges: boolean;
  showWikilinkEdges: boolean;
  nodeScale: number;
  edgeThickness: number;
  fontSize: number;
  repulsion: number;
  linkDistance: number;
  clusterStrength: number;
}

const DEFAULT_PREFS: GraphPrefs = {
  layout: 'clusters',
  colorBy: 'space',
  labelMode: 'auto',
  curvedEdges: true,
  showArrows: false,
  showSpaces: true,
  showDbs: true,
  showDocs: true,
  showEntities: true,
  hideOrphans: false,
  showHierarchyEdges: true,
  showRelationEdges: true,
  showWikilinkEdges: true,
  nodeScale: 1,
  edgeThickness: 1,
  fontSize: 11,
  repulsion: 8500,
  linkDistance: 165,
  clusterStrength: 0.04,
};

const STORAGE_KEY = 'zurea-graph-prefs-v1';

function loadPrefs(): GraphPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

const KIND_COLORS: Record<GraphNode['kind'], string> = {
  space: '#2563EB',
  database: '#7C3AED',
  document: '#C86D20',
  entity: '#0D9488',
};

function getEntityStatusColor(ent: Entity, dbs: { id: string; fields: { id: string; name: string; type: string; options?: { id: string; color: string }[] }[] }[]): string | undefined {
  const db = dbs.find((d) => d.id === ent.databaseId);
  if (!db) return undefined;
  const statusField = db.fields.find(
    (f) => f.type === 'select' && f.name.toLowerCase().includes('status')
  );
  if (!statusField) return undefined;
  const val = ent.values[statusField.id];
  if (typeof val !== 'string') return undefined;
  return statusField.options?.find((o) => o.id === val)?.color;
}

export const GraphViewPage: React.FC<{ isSecondary?: boolean }> = ({ isSecondary }) => {
  const { state, setRoute, openInSplit, updateDocument } = useWorkspace();
  const isVaultUnlocked = useVaultStore((s) => s.isUnlocked);

  const [prefs, setPrefs] = useState<GraphPrefs>(loadPrefs);
  const [query, setQuery] = useState('');
  const [selectedSpaceFilter, setSelectedSpaceFilter] = useState<string>('all');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsTab, setInsightsTab] = useState<'orphans' | 'forgotten' | 'suggestions'>('orphans');
  const [forgottenDays, setForgottenDays] = useState<15 | 30 | 60>(30);
  const [connectedToast, setConnectedToast] = useState<string | null>(null);

  useOverlayBackHandler(customizeOpen, () => setCustomizeOpen(false));
  useOverlayBackHandler(insightsOpen, () => setInsightsOpen(false));

  const insights = useMemo(() => {
    if (!state) return { orphanDocs: [], forgottenDocs: [], suggestedLinks: [] };
    return computeGraphInsights(state.documents, state.spaces, {
      forgottenDaysThreshold: forgottenDays,
      isVaultUnlocked,
    });
  }, [state, forgottenDays, isVaultUnlocked]);

  const handleConnectSuggestedLink = useCallback(
    (sourceDocId: string, targetDocId: string, targetTitle: string) => {
      if (!state) return;
      const src = state.documents.find((d) => d.id === sourceDocId && !d.deletedAt);
      if (!src) return;
      const safeTitle = targetTitle
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const wikiSpan = `<span data-wiki-link="" data-target-id="${targetDocId}" data-target-type="document" data-label="${safeTitle}">[[${safeTitle}]]</span>`;
      const nextContent = `${src.content || ''}<p>🔗 Relacionado: ${wikiSpan}</p>`;
      updateDocument(src.id, { content: nextContent });
      setConnectedToast(`Conectado: "${src.title}" → [[${targetTitle}]]`);
      window.setTimeout(() => setConnectedToast(null), 3200);
    },
    [state, updateDocument]
  );

  // Viewport pan & zoom
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(0.85);

  // Positions + Cluster halos
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [clusterHalos, setClusterHalos] = useState<
    { id: string; label: string; color: string; x: number; y: number; r: number }[]
  >([]);

  const simRef = useRef<Map<string, SimNode>>(new Map());
  const alphaRef = useRef<number>(1);
  const rafRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const dragNodeRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const touchStateRef = useRef<{
    mode: 'pan' | 'pinch';
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    startDist: number;
    origZoom: number;
  } | null>(null);

  const updatePrefs = useCallback((patch: Partial<GraphPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Compute allowed space IDs when filtering by a Space (includes all descendant sub-spaces)
  const allowedSpaceIds = useMemo(() => {
    if (!state || selectedSpaceFilter === 'all') return null;
    const set = new Set<string>([selectedSpaceFilter]);
    let added = true;
    while (added) {
      added = false;
      for (const sp of state.spaces) {
        if (sp.parentSpaceId && set.has(sp.parentSpaceId) && !set.has(sp.id)) {
          set.add(sp.id);
          added = true;
        }
      }
    }
    return set;
  }, [state, selectedSpaceFilter]);

  // Flat indented list of spaces for the filter dropdown
  const spaceOptions = useMemo(() => {
    if (!state) return [] as { space: Space; depth: number }[];
    const out: { space: Space; depth: number }[] = [];
    const visit = (parentId: string | null, depth: number) => {
      const children = state.spaces.filter((s) => (s.parentSpaceId ?? null) === parentId);
      for (const c of children) {
        out.push({ space: c, depth });
        visit(c.id, depth + 1);
      }
    };
    visit(null, 0);
    return out;
  }, [state]);

  // Build graph topology
  const { nodes, edges, nodeMap } = useMemo(() => {
    if (!state) {
      return {
        nodes: [] as GraphNode[],
        edges: [] as GraphEdge[],
        nodeMap: new Map<string, GraphNode>(),
      };
    }

    const spaceById = new Map(state.spaces.map((s) => [s.id, s]));
    const dbById = new Map(state.databases.map((d) => [d.id, d]));

    const inSpaceScope = (sid: string | null | undefined) => {
      if (!allowedSpaceIds) return true;
      return Boolean(sid && allowedSpaceIds.has(sid));
    };

    const isVaultUnlocked = useVaultStore.getState().isUnlocked;
    const activeDocs = state.documents.filter(
      (d) =>
        !d.deletedAt &&
        inSpaceScope(d.spaceId) &&
        !isItemLockedAndSealed(d, state.spaces, isVaultUnlocked)
    );
    const activeDbs = state.databases.filter((db) => inSpaceScope(db.spaceId));
    const activeDbIds = new Set(activeDbs.map((d) => d.id));
    const activeEntities = state.entities.filter(
      (e) => !e.deletedAt && activeDbIds.has(e.databaseId)
    );
    const activeSpaces = state.spaces.filter((s) => inSpaceScope(s.id));

    const rawNodes: Omit<GraphNode, 'degree'>[] = [];
    const titleToNodeId = new Map<string, string>();

    if (prefs.showSpaces) {
      for (const sp of activeSpaces) {
        rawNodes.push({
          id: `space:${sp.id}`,
          label: sp.name,
          icon: sp.icon,
          kind: 'space',
          spaceId: sp.id,
          parentId: sp.parentSpaceId ? `space:${sp.parentSpaceId}` : null,
          baseColor: sp.color || KIND_COLORS.space,
          route: { page: 'space', id: sp.id, parentDocId: null },
        });
      }
    }

    if (prefs.showDbs) {
      for (const db of activeDbs) {
        const sp = spaceById.get(db.spaceId);
        rawNodes.push({
          id: `db:${db.id}`,
          label: db.name,
          icon: db.icon && db.icon.length <= 4 ? db.icon : undefined,
          kind: 'database',
          spaceId: db.spaceId,
          parentId: prefs.showSpaces ? `space:${db.spaceId}` : null,
          baseColor: db.color || sp?.color || KIND_COLORS.database,
          route: { page: 'database', id: db.id, tab: 'fields' },
        });
      }
    }

    if (prefs.showDocs) {
      for (const doc of activeDocs) {
        const nid = `doc:${doc.id}`;
        const sp = doc.spaceId ? spaceById.get(doc.spaceId) : undefined;
        rawNodes.push({
          id: nid,
          label: doc.title || 'Sem título',
          icon: doc.icon,
          kind: 'document',
          spaceId: doc.spaceId,
          parentId: doc.parentId
            ? `doc:${doc.parentId}`
            : doc.spaceId && prefs.showSpaces
              ? `space:${doc.spaceId}`
              : null,
          baseColor: sp?.color || KIND_COLORS.document,
          route: { page: 'document', id: doc.id },
        });
        const key = (doc.title || '').trim().toLowerCase();
        if (key) titleToNodeId.set(key, nid);
      }
    }

    if (prefs.showEntities) {
      for (const ent of activeEntities) {
        const db = dbById.get(ent.databaseId);
        const sp = db ? spaceById.get(db.spaceId) : undefined;
        const nid = `ent:${ent.id}`;
        rawNodes.push({
          id: nid,
          label: ent.name,
          icon: ent.icon,
          kind: 'entity',
          spaceId: db?.spaceId ?? null,
          parentId: prefs.showDbs
            ? `db:${ent.databaseId}`
            : db && prefs.showSpaces
              ? `space:${db.spaceId}`
              : null,
          baseColor: db?.color || sp?.color || KIND_COLORS.entity,
          statusColor: getEntityStatusColor(ent, state.databases),
          route: { page: 'entity', id: ent.id },
        });
        const key = ent.name.trim().toLowerCase();
        if (key) titleToNodeId.set(key, nid);
      }
    }

    const q = query.trim().toLowerCase();
    const filtered = q ? rawNodes.filter((n) => n.label.toLowerCase().includes(q)) : rawNodes;
    const nodeIds = new Set(filtered.map((n) => n.id));

    const edgeList: GraphEdge[] = [];
    const seenEdges = new Set<string>();
    const addEdge = (from: string, to: string, kind: GraphEdge['kind']) => {
      if (from === to || !nodeIds.has(from) || !nodeIds.has(to)) return;
      if (kind === 'hierarchy' && !prefs.showHierarchyEdges) return;
      if (kind === 'relation' && !prefs.showRelationEdges) return;
      if (kind === 'wikilink' && !prefs.showWikilinkEdges) return;
      const key = `${from}->${to}:${kind}`;
      const revKey = `${to}->${from}:${kind}`;
      if (seenEdges.has(key) || (kind !== 'hierarchy' && seenEdges.has(revKey))) return;
      seenEdges.add(key);
      edgeList.push({ id: key, from, to, kind });
    };

    // Hierarchy edges: Space -> Sub-space, Space -> DB, Space/Doc -> Doc, DB -> Entity
    for (const sp of activeSpaces) {
      if (sp.parentSpaceId) {
        addEdge(`space:${sp.parentSpaceId}`, `space:${sp.id}`, 'hierarchy');
      }
    }
    for (const db of activeDbs) {
      addEdge(`space:${db.spaceId}`, `db:${db.id}`, 'hierarchy');
    }
    for (const ent of activeEntities) {
      if (prefs.showDbs) {
        addEdge(`db:${ent.databaseId}`, `ent:${ent.id}`, 'hierarchy');
      } else {
        const db = dbById.get(ent.databaseId);
        if (db) addEdge(`space:${db.spaceId}`, `ent:${ent.id}`, 'hierarchy');
      }
      const db = dbById.get(ent.databaseId);
      if (db) {
        for (const f of db.fields) {
          if (f.type === 'relation' && Array.isArray(ent.values[f.id])) {
            for (const tid of ent.values[f.id] as string[]) {
              addEdge(`ent:${ent.id}`, `ent:${tid}`, 'relation');
            }
          }
        }
      }
      for (const link of extractStructuredWikiLinks(ent.content)) {
        const targetNid = link.targetId
          ? `${link.targetType === 'entity' ? 'ent' : 'doc'}:${link.targetId}`
          : titleToNodeId.get(link.label.trim().toLowerCase());
        if (targetNid) addEdge(`ent:${ent.id}`, targetNid, 'wikilink');
      }
    }
    for (const doc of activeDocs) {
      if (doc.parentId && nodeIds.has(`doc:${doc.parentId}`)) {
        addEdge(`doc:${doc.parentId}`, `doc:${doc.id}`, 'hierarchy');
      } else if (doc.spaceId) {
        addEdge(`space:${doc.spaceId}`, `doc:${doc.id}`, 'hierarchy');
      }
      for (const link of extractStructuredWikiLinks(doc.content)) {
        const targetNid = link.targetId
          ? `${link.targetType === 'entity' ? 'ent' : 'doc'}:${link.targetId}`
          : titleToNodeId.get(link.label.trim().toLowerCase());
        if (targetNid) addEdge(`doc:${doc.id}`, targetNid, 'wikilink');
      }
    }

    // Local focus mode (1-hop neighborhood)
    let scopedNodeIds = nodeIds;
    if (focusNodeId && nodeIds.has(focusNodeId)) {
      const localSet = new Set<string>([focusNodeId]);
      for (const e of edgeList) {
        if (e.from === focusNodeId) localSet.add(e.to);
        if (e.to === focusNodeId) localSet.add(e.from);
      }
      scopedNodeIds = localSet;
    }

    const scopedEdges = edgeList.filter(
      (e) => scopedNodeIds.has(e.from) && scopedNodeIds.has(e.to)
    );

    const degreeMap = new Map<string, number>();
    for (const e of scopedEdges) {
      degreeMap.set(e.from, (degreeMap.get(e.from) ?? 0) + 1);
      degreeMap.set(e.to, (degreeMap.get(e.to) ?? 0) + 1);
    }

    let finalNodes: GraphNode[] = filtered
      .filter((n) => scopedNodeIds.has(n.id))
      .map((n) => ({
        ...n,
        degree: degreeMap.get(n.id) ?? 0,
      }));

    if (prefs.hideOrphans && !focusNodeId) {
      finalNodes = finalNodes.filter((n) => n.degree > 0);
    }

    const finalIds = new Set(finalNodes.map((n) => n.id));
    const finalEdges = scopedEdges.filter((e) => finalIds.has(e.from) && finalIds.has(e.to));
    const map = new Map(finalNodes.map((n) => [n.id, n]));

    return { nodes: finalNodes, edges: finalEdges, nodeMap: map };
  }, [state, query, allowedSpaceIds, prefs, focusNodeId]);

  const getNodeColor = useCallback(
    (node: GraphNode) => {
      if (prefs.colorBy === 'kind') return KIND_COLORS[node.kind];
      if (prefs.colorBy === 'status') {
        if (node.statusColor) return node.statusColor;
        return node.kind === 'entity' ? '#94A3B8' : node.baseColor;
      }
      return node.baseColor;
    },
    [prefs.colorBy]
  );

  // Fit graph nicely into viewport
  const fitToScreen = useCallback(
    (customPositions?: Record<string, { x: number; y: number }>) => {
      const posObj = customPositions ?? positions;
      const pts = Object.values(posObj);
      const rect = svgRef.current?.getBoundingClientRect();
      if (pts.length === 0 || !rect) {
        setPan({ x: 0, y: 0 });
        setZoom(1);
        return;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const w = Math.max(200, maxX - minX + 180);
      const h = Math.max(200, maxY - minY + 180);
      const nextZoom = Math.max(0.25, Math.min(1.5, Math.min(rect.width / w, rect.height / h)));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      setZoom(Number(nextZoom.toFixed(2)));
      setPan({ x: -midX * nextZoom, y: -midY * nextZoom });
    },
    [positions]
  );

  // Compute deterministic layouts (Clusters / Hierarchy / Radial) or run Force simulation
  const computeLayout = useCallback(
    (reseed = false) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      if (nodes.length === 0) {
        setPositions({});
        setClusterHalos([]);
        return;
      }

      // 1. CLUSTERS BY SPACE (organized constellations with halos)
      if (prefs.layout === 'clusters') {
        const groups = new Map<string, GraphNode[]>();
        for (const n of nodes) {
          const gKey = n.spaceId ?? '__personal';
          if (!groups.has(gKey)) groups.set(gKey, []);
          groups.get(gKey)!.push(n);
        }

        const groupEntries = Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
        const cols = Math.max(1, Math.ceil(Math.sqrt(groupEntries.length)));
        const nextPos: Record<string, { x: number; y: number }> = {};
        const halos: { id: string; label: string; color: string; x: number; y: number; r: number }[] = [];

        const cellSpacingX = 460;
        const cellSpacingY = 420;
        const totalRows = Math.ceil(groupEntries.length / cols);

        groupEntries.forEach(([gKey, members], idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const cx = (col - (cols - 1) / 2) * cellSpacingX;
          const cy = (row - (totalRows - 1) / 2) * cellSpacingY;

          // Sort members: space center, then databases inner ring, then docs/entities outer ring
          const spacesIn = members.filter((m) => m.kind === 'space');
          const dbsIn = members.filter((m) => m.kind === 'database');
          const othersIn = members.filter((m) => m.kind === 'document' || m.kind === 'entity');

          let maxR = 95;
          spacesIn.forEach((m, i) => {
            const ang = (i / Math.max(1, spacesIn.length)) * Math.PI * 2;
            const r = spacesIn.length === 1 ? 0 : 32;
            nextPos[m.id] = { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
          });

          const dbRingR = dbsIn.length > 0 ? Math.max(78, Math.min(130, dbsIn.length * 14)) : 0;
          if (dbRingR > maxR) maxR = dbRingR + 36;
          dbsIn.forEach((m, i) => {
            const ang = (i / dbsIn.length) * Math.PI * 2 - Math.PI / 2;
            nextPos[m.id] = { x: cx + Math.cos(ang) * dbRingR, y: cy + Math.sin(ang) * dbRingR };
          });

          if (othersIn.length > 0) {
            const perRing = 18;
            othersIn.forEach((m, i) => {
              const ringIdx = Math.floor(i / perRing);
              const posInRing = i % perRing;
              const ringCount = Math.min(perRing, othersIn.length - ringIdx * perRing);
              const r = (dbRingR > 0 ? dbRingR + 58 : 75) + ringIdx * 48;
              if (r + 36 > maxR) maxR = r + 36;
              const ang = (posInRing / ringCount) * Math.PI * 2 + ringIdx * 0.4;
              nextPos[m.id] = { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
            });
          }

          const spObj = state?.spaces.find((s) => s.id === gKey);
          halos.push({
            id: gKey,
            label: spObj ? `${spObj.icon} ${spObj.name}` : '🔒 Privado',
            color: spObj?.color ?? '#6B7280',
            x: cx,
            y: cy,
            r: Math.min(220, maxR),
          });
        });

        simRef.current.clear();
        for (const [id, p] of Object.entries(nextPos)) {
          simRef.current.set(id, { id, x: p.x, y: p.y, vx: 0, vy: 0 });
        }
        setPositions(nextPos);
        setClusterHalos(halos);
        return;
      }

      // 2. HIERARCHICAL TREE (Top-Down levels: Spaces -> Sub-spaces -> Databases -> Notes/Entities)
      if (prefs.layout === 'hierarchy') {
        const levelOf = new Map<string, number>();
        const nodeIdSet = new Set(nodes.map((n) => n.id));
        const getLevel = (n: GraphNode, depth = 0): number => {
          if (levelOf.has(n.id)) return levelOf.get(n.id)!;
          if (depth > 8) return 4;
          if (n.parentId && nodeIdSet.has(n.parentId)) {
            const p = nodeMap.get(n.parentId);
            if (p) {
              const lv = getLevel(p, depth + 1) + 1;
              levelOf.set(n.id, lv);
              return lv;
            }
          }
          const base = n.kind === 'space' ? 0 : n.kind === 'database' ? 1 : 2;
          levelOf.set(n.id, base);
          return base;
        };

        const byLevel = new Map<number, GraphNode[]>();
        for (const n of nodes) {
          const lv = getLevel(n);
          if (!byLevel.has(lv)) byLevel.set(lv, []);
          byLevel.get(lv)!.push(n);
        }

        const nextPos: Record<string, { x: number; y: number }> = {};
        const levels = Array.from(byLevel.keys()).sort((a, b) => a - b);
        const rowGap = 155;

        levels.forEach((lv, rowIdx) => {
          const rowNodes = byLevel.get(lv)!.sort((a, b) => {
            const pa = a.parentId ?? '';
            const pb = b.parentId ?? '';
            if (pa !== pb) return pa.localeCompare(pb);
            return a.label.localeCompare(b.label);
          });
          const colGap = Math.max(95, Math.min(175, 1600 / Math.max(1, rowNodes.length)));
          const y = (rowIdx - (levels.length - 1) / 2) * rowGap;
          rowNodes.forEach((n, i) => {
            const x = (i - (rowNodes.length - 1) / 2) * colGap;
            nextPos[n.id] = { x, y };
          });
        });

        simRef.current.clear();
        for (const [id, p] of Object.entries(nextPos)) {
          simRef.current.set(id, { id, x: p.x, y: p.y, vx: 0, vy: 0 });
        }
        setPositions(nextPos);
        setClusterHalos([]);
        return;
      }

      // 3. RADIAL ORBITS (Spaces inner, Databases middle, Docs & Entities outer)
      if (prefs.layout === 'radial') {
        const ring0 = nodes.filter((n) => n.kind === 'space');
        const ring1 = nodes.filter((n) => n.kind === 'database');
        const ring2 = nodes.filter((n) => n.kind === 'document' || n.kind === 'entity');
        const nextPos: Record<string, { x: number; y: number }> = {};

        const placeRing = (arr: GraphNode[], radius: number, offset = 0) => {
          arr.forEach((n, i) => {
            const ang = (i / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 2 + offset;
            nextPos[n.id] = { x: Math.cos(ang) * radius, y: Math.sin(ang) * radius };
          });
        };

        placeRing(ring0, ring0.length <= 1 ? 0 : Math.max(110, ring0.length * 20));
        placeRing(ring1, Math.max(240, ring1.length * 16), 0.2);

        const outerPerRing = 36;
        ring2.forEach((n, i) => {
          const rIdx = Math.floor(i / outerPerRing);
          const pos = i % outerPerRing;
          const cnt = Math.min(outerPerRing, ring2.length - rIdx * outerPerRing);
          const radius = 390 + rIdx * 90;
          const ang = (pos / cnt) * Math.PI * 2 + rIdx * 0.25;
          nextPos[n.id] = { x: Math.cos(ang) * radius, y: Math.sin(ang) * radius };
        });

        simRef.current.clear();
        for (const [id, p] of Object.entries(nextPos)) {
          simRef.current.set(id, { id, x: p.x, y: p.y, vx: 0, vy: 0 });
        }
        setPositions(nextPos);
        setClusterHalos([]);
        return;
      }

      // 4. ORGANIC FORCE-DIRECTED PHYSICS (with Space cluster gravity)
      setClusterHalos([]);
      const map = simRef.current;
      const activeIds = new Set(nodes.map((n) => n.id));
      for (const k of Array.from(map.keys())) {
        if (!activeIds.has(k)) map.delete(k);
      }

      // Assign each Space a cluster anchor so nodes naturally group cleanly
      const uniqueSpaces = Array.from(new Set(nodes.map((n) => n.spaceId ?? '__personal')));
      const spaceCenters = new Map<string, { x: number; y: number }>();
      uniqueSpaces.forEach((sid, idx) => {
        const ang = (idx / Math.max(1, uniqueSpaces.length)) * Math.PI * 2;
        const rad = uniqueSpaces.length <= 1 ? 0 : 240;
        spaceCenters.set(sid, { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
      });

      nodes.forEach((n, idx) => {
        if (reseed || !map.has(n.id)) {
          const center = spaceCenters.get(n.spaceId ?? '__personal') ?? { x: 0, y: 0 };
          const angle = idx * 2.399963;
          const radius = 35 + Math.sqrt((idx % 18) + 1) * 32;
          map.set(n.id, {
            id: n.id,
            x: center.x + Math.cos(angle) * radius,
            y: center.y + Math.sin(angle) * radius,
            vx: 0,
            vy: 0,
          });
        }
      });

      alphaRef.current = 1;

      const tick = () => {
        const arr = Array.from(map.values());
        const alpha = alphaRef.current;

        if (arr.length > 0 && (alpha > 0.012 || dragNodeRef.current)) {
          const repulsion = prefs.repulsion;
          const springLen = prefs.linkDistance;
          const springK = 0.03;
          const damping = 0.82;

          for (let i = 0; i < arr.length; i++) {
            const a = arr[i];
            for (let j = i + 1; j < arr.length; j++) {
              const b = arr[j];
              let dx = b.x - a.x;
              let dy = b.y - a.y;
              let distSq = dx * dx + dy * dy;
              if (distSq < 1) {
                dx = (Math.random() - 0.5) * 2;
                dy = (Math.random() - 0.5) * 2;
                distSq = 4;
              }
              const dist = Math.sqrt(distSq);
              const force = (repulsion / distSq) * alpha;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              a.vx -= fx;
              a.vy -= fy;
              b.vx += fx;
              b.vy += fy;
            }
          }

          for (const e of edges) {
            const a = map.get(e.from);
            const b = map.get(e.to);
            if (!a || !b) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const targetLen = e.kind === 'hierarchy' ? springLen * 0.8 : springLen;
            const force = (dist - targetLen) * springK * alpha;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx += fx;
            a.vy += fy;
            b.vx -= fx;
            b.vy -= fy;
          }

          const draggedId = dragNodeRef.current?.id;
          for (const n of arr) {
            if (n.id === draggedId) {
              n.vx = 0;
              n.vy = 0;
              continue;
            }
            const gNode = nodeMap.get(n.id);
            const anchor = spaceCenters.get(gNode?.spaceId ?? '__personal') ?? { x: 0, y: 0 };
            n.vx += (anchor.x - n.x) * prefs.clusterStrength * alpha;
            n.vy += (anchor.y - n.y) * prefs.clusterStrength * alpha;
            n.vx *= damping;
            n.vy *= damping;
            n.x += Math.max(-20, Math.min(20, n.vx));
            n.y += Math.max(-20, Math.min(20, n.vy));
          }

          const nextPos: Record<string, { x: number; y: number }> = {};
          for (const n of arr) nextPos[n.id] = { x: n.x, y: n.y };
          setPositions(nextPos);

          alphaRef.current = dragNodeRef.current ? Math.max(0.35, alpha * 0.99) : alpha * 0.96;
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [nodes, edges, nodeMap, prefs.layout, prefs.repulsion, prefs.linkDistance, prefs.clusterStrength, state?.spaces]
  );

  useEffect(() => {
    computeLayout(false);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [computeLayout]);

  const activeHighlightId = hoveredId ?? selectedId;

  const connectedToActive = useMemo(() => {
    if (!activeHighlightId) return new Set<string>();
    const set = new Set<string>([activeHighlightId]);
    for (const e of edges) {
      if (e.from === activeHighlightId) set.add(e.to);
      if (e.to === activeHighlightId) set.add(e.from);
    }
    return set;
  }, [activeHighlightId, edges]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;
  const selectedNeighbors = useMemo(() => {
    if (!selectedId) return [] as GraphNode[];
    const ids = new Set<string>();
    for (const e of edges) {
      if (e.from === selectedId) ids.add(e.to);
      if (e.to === selectedId) ids.add(e.from);
    }
    return Array.from(ids)
      .map((id) => nodeMap.get(id))
      .filter((x): x is GraphNode => Boolean(x));
  }, [selectedId, edges, nodeMap]);

  const clientToGraph = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const cx = rect.width / 2 + pan.x;
    const cy = rect.height / 2 + pan.y;
    return {
      x: (clientX - rect.left - cx) / zoom,
      y: (clientY - rect.top - cy) / zoom,
    };
  };

  const handleSvgMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    panDragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handleSvgMouseMove = (e: React.MouseEvent) => {
    if (dragNodeRef.current) {
      const dx = e.clientX - dragNodeRef.current.startClientX;
      const dy = e.clientY - dragNodeRef.current.startClientY;
      if (Math.hypot(dx, dy) > 4) dragNodeRef.current.moved = true;
      const pt = clientToGraph(e.clientX, e.clientY);
      const id = dragNodeRef.current.id;
      const simNode = simRef.current.get(id);
      if (simNode) {
        simNode.x = pt.x;
        simNode.y = pt.y;
        simNode.vx = 0;
        simNode.vy = 0;
      }
      if (prefs.layout === 'force') {
        if (!rafRef.current) computeLayout(false);
      } else {
        setPositions((prev) => ({ ...prev, [id]: { x: pt.x, y: pt.y } }));
      }
      return;
    }

    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startClientX;
      const dy = e.clientY - panDragRef.current.startClientY;
      setPan({
        x: panDragRef.current.origPanX + dx,
        y: panDragRef.current.origPanY + dy,
      });
    }
  };

  const handleSvgMouseUp = () => {
    if (dragNodeRef.current?.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 50);
    }
    dragNodeRef.current = null;
    panDragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.2, Math.min(2.6, Number((z * factor).toFixed(2)))));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStateRef.current = {
        mode: 'pan',
        startX: t.clientX,
        startY: t.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        startDist: 0,
        origZoom: zoom,
      };
    } else if (e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      touchStateRef.current = {
        mode: 'pinch',
        startX: (t1.clientX + t2.clientX) / 2,
        startY: (t1.clientY + t2.clientY) / 2,
        origPanX: pan.x,
        origPanY: pan.y,
        startDist: Math.max(10, dist),
        origZoom: zoom,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const st = touchStateRef.current;
    if (!st) return;
    if (st.mode === 'pan' && e.touches.length === 1) {
      const t = e.touches[0];
      setPan({
        x: st.origPanX + (t.clientX - st.startX),
        y: st.origPanY + (t.clientY - st.startY),
      });
    } else if (st.mode === 'pinch' && e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const nextZoom = Math.max(
        0.2,
        Math.min(2.6, Number((st.origZoom * (dist / st.startDist)).toFixed(2)))
      );
      setZoom(nextZoom);
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current = null;
  };

  if (!state) return null;

  const focusNode = focusNodeId ? nodeMap.get(focusNodeId) : null;

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] select-none relative">
      {/* Top Bar */}
      <header
        className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Network size={18} style={{ color: 'var(--accent)' }} />
          <h1 className="font-semibold text-[15px] text-[var(--text-primary)] truncate">
            Grafo de Conhecimento
          </h1>
          <span className="text-[11.5px] text-[var(--text-muted)] shrink-0">
            {nodes.length} nós · {edges.length} conexões
          </span>

          {focusNode && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-[var(--bg-active)] text-[var(--text-active)]">
              <Crosshair size={11} />
              Foco: {focusNode.label}
              <button
                type="button"
                onClick={() => setFocusNodeId(null)}
                className="ml-0.5 hover:opacity-75 cursor-pointer"
              >
                <X size={11} />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          {/* Space Filter */}
          <select
            value={selectedSpaceFilter}
            onChange={(e) => {
              setSelectedSpaceFilter(e.target.value);
              setFocusNodeId(null);
            }}
            title="Filtrar por Espaço"
            className="px-2 py-1 rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none cursor-pointer max-w-[160px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <option value="all">Todos os Espaços</option>
            {spaceOptions.map(({ space, depth }) => (
              <option key={space.id} value={space.id}>
                {'— '.repeat(depth)}
                {space.icon} {space.name}
              </option>
            ))}
          </select>

          {/* Search */}
          <div className="relative">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar nó..."
              className="w-32 sm:w-40 pl-7 pr-2.5 py-1 rounded-md border bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          {/* Layout Quick Switcher */}
          <div
            className="inline-flex p-0.5 rounded-md border"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'clusters', label: 'Clusters', icon: <LayoutGrid size={12} /> },
                { id: 'hierarchy', label: 'Árvore', icon: <GitFork size={12} /> },
                { id: 'radial', label: 'Radial', icon: <Orbit size={12} /> },
                { id: 'force', label: 'Orgânico', icon: <Share2 size={12} /> },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updatePrefs({ layout: opt.id })}
                title={opt.label}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] cursor-pointer transition-colors ${
                  prefs.layout === opt.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.icon}
                <span className="hidden lg:inline">{opt.label}</span>
              </button>
            ))}
          </div>

          {/* Actions */}
          <button
            type="button"
            onClick={() => fitToScreen()}
            title="Ajustar tudo na tela"
            className="p-1.5 rounded-md border hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Maximize size={13} />
          </button>
          {prefs.layout === 'force' && (
            <button
              type="button"
              onClick={() => computeLayout(true)}
              title="Reorganizar física"
              className="p-1.5 rounded-md border hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Sparkles size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.15).toFixed(2))))}
            title="Diminuir zoom"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[11px] text-[var(--text-muted)] w-8 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))}
            title="Aumentar zoom"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ZoomIn size={14} />
          </button>

          <button
            type="button"
            onClick={() => {
              setInsightsOpen((v) => !v);
              setCustomizeOpen(false);
            }}
            title="Insights acionáveis (notas órfãs, esquecidas e sugestões de links)"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium cursor-pointer transition-colors ${
              insightsOpen
                ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Sparkles size={13} />
            <span className="hidden sm:inline">Insights</span>
            {(insights.orphanDocs.length + insights.suggestedLinks.length) > 0 && (
              <span
                className="px-1.5 py-0.2 rounded-full text-[10px] font-bold text-white"
                style={{ background: 'var(--accent)' }}
              >
                {insights.orphanDocs.length + insights.suggestedLinks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomizeOpen((v) => !v);
              setInsightsOpen(false);
            }}
            title="Personalizar grafo"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium cursor-pointer transition-colors ${
              customizeOpen
                ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--text-active)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span className="hidden sm:inline">Personalizar</span>
          </button>

          {!isSecondary && (
            <button
              type="button"
              onClick={() => openInSplit({ page: 'graph' })}
              title="Abrir Grafo no painel lateral"
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Columns2 size={14} />
            </button>
          )}
        </div>
      </header>

      {/* Main Viewport + Customize Drawer */}
      <div className="flex-1 relative overflow-hidden flex">
        <div className="flex-1 relative overflow-hidden">
          <svg
            ref={svgRef}
            className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
            onMouseDown={handleSvgMouseDown}
            onMouseMove={handleSvgMouseMove}
            onMouseUp={handleSvgMouseUp}
            onMouseLeave={handleSvgMouseUp}
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onClick={() => {
              if (!suppressClickRef.current) setSelectedId(null);
            }}
          >
            <defs>
              <marker
                id="graph-arrow"
                viewBox="0 0 10 10"
                refX="18"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--text-muted)" opacity="0.7" />
              </marker>
            </defs>

            <g
              transform={`translate(${(svgRef.current?.clientWidth ?? 900) / 2 + pan.x}, ${
                (svgRef.current?.clientHeight ?? 600) / 2 + pan.y
              }) scale(${zoom})`}
            >
              {/* Cluster Halos (in Clusters layout) */}
              {prefs.layout === 'clusters' &&
                clusterHalos.map((h) => (
                  <g key={h.id} pointerEvents="none">
                    <circle
                      cx={h.x}
                      cy={h.y}
                      r={h.r}
                      fill={h.color}
                      fillOpacity={0.055}
                      stroke={h.color}
                      strokeOpacity={0.22}
                      strokeDasharray="6 4"
                      strokeWidth={1.2}
                    />
                    <text
                      x={h.x}
                      y={h.y - h.r - 10}
                      textAnchor="middle"
                      fontSize={13}
                      fontWeight={700}
                      fill={h.color}
                      opacity={0.9}
                    >
                      {h.label}
                    </text>
                  </g>
                ))}

              {/* Edges */}
              {edges.map((edge) => {
                const from = positions[edge.from];
                const to = positions[edge.to];
                if (!from || !to) return null;
                const highlighted =
                  !activeHighlightId ||
                  (connectedToActive.has(edge.from) && connectedToActive.has(edge.to));

                const strokeColor =
                  edge.kind === 'wikilink'
                    ? 'var(--accent)'
                    : edge.kind === 'relation'
                      ? '#8B5CF6'
                      : 'var(--border-strong)';
                const sw =
                  (edge.kind === 'hierarchy' ? 1.15 : 2) * prefs.edgeThickness;

                if (prefs.curvedEdges) {
                  const mx = (from.x + to.x) / 2;
                  const my = (from.y + to.y) / 2;
                  const dx = to.x - from.x;
                  const dy = to.y - from.y;
                  const cx = mx - dy * 0.12;
                  const cy = my + dx * 0.12;
                  return (
                    <path
                      key={edge.id}
                      d={`M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={sw}
                      strokeDasharray={edge.kind === 'wikilink' ? '5 4' : undefined}
                      markerEnd={prefs.showArrows ? 'url(#graph-arrow)' : undefined}
                      opacity={highlighted ? 0.78 : 0.08}
                    />
                  );
                }

                return (
                  <line
                    key={edge.id}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={strokeColor}
                    strokeWidth={sw}
                    strokeDasharray={edge.kind === 'wikilink' ? '5 4' : undefined}
                    markerEnd={prefs.showArrows ? 'url(#graph-arrow)' : undefined}
                    opacity={highlighted ? 0.78 : 0.08}
                  />
                );
              })}

              {/* Nodes */}
              {nodes.map((node) => {
                const pos = positions[node.id];
                if (!pos) return null;
                const isHovered = hoveredId === node.id;
                const isSelected = selectedId === node.id;
                const isDimmed =
                  activeHighlightId !== null && !connectedToActive.has(node.id);
                const color = getNodeColor(node);

                const baseR =
                  node.kind === 'space'
                    ? 14
                    : node.kind === 'database'
                      ? 11
                      : node.kind === 'document'
                        ? 8.5
                        : 7;
                const r = (baseR + Math.min(7, node.degree * 1.1)) * prefs.nodeScale;

                const showLabel =
                  prefs.labelMode === 'always' ||
                  isHovered ||
                  isSelected ||
                  (prefs.labelMode === 'auto' &&
                    (node.kind === 'space' ||
                      node.kind === 'database' ||
                      zoom >= 0.75 ||
                      connectedToActive.has(node.id)));

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      dragNodeRef.current = {
                        id: node.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        moved: false,
                      };
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressClickRef.current) return;
                      if (e.shiftKey) {
                        openInSplit(node.route);
                      } else {
                        setSelectedId(node.id);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setRoute(node.route);
                    }}
                    className="cursor-pointer"
                    style={{ opacity: isDimmed ? 0.14 : 1 }}
                  >
                    <circle
                      r={r + (isSelected ? 7 : 5)}
                      fill={color}
                      opacity={isHovered || isSelected ? 0.3 : 0.09}
                    />
                    {node.kind === 'space' ? (
                      <rect
                        x={-r}
                        y={-r}
                        width={r * 2}
                        height={r * 2}
                        rx={6}
                        fill={color}
                        stroke="var(--bg-canvas)"
                        strokeWidth={2.2}
                      />
                    ) : (
                      <circle
                        r={r}
                        fill={color}
                        stroke="var(--bg-canvas)"
                        strokeWidth={isSelected ? 2.6 : 1.8}
                      />
                    )}
                    {node.icon && r >= 10 && (
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={Math.max(10, r * 0.9)}
                        pointerEvents="none"
                      >
                        {node.icon}
                      </text>
                    )}
                    {showLabel && (
                      <text
                        y={r + prefs.fontSize + 4}
                        textAnchor="middle"
                        fontSize={isHovered || isSelected ? prefs.fontSize + 1.5 : prefs.fontSize}
                        fontWeight={
                          isHovered || isSelected || node.kind === 'space' || node.kind === 'database'
                            ? 600
                            : 500
                        }
                        fill="var(--text-primary)"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'var(--bg-canvas)',
                          strokeWidth: '3.5px',
                          strokeLinejoin: 'round',
                        }}
                      >
                        {node.label.length > 28 ? `${node.label.slice(0, 27)}…` : node.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Selected Node Inspector Card */}
          {selectedNode && (
            <div
              className="absolute bottom-3 right-3 z-20 w-72 max-w-[85vw] rounded-xl border p-3.5 space-y-2.5 text-[12.5px]"
              style={{
                background: 'var(--toolbar-bg)',
                borderColor: 'var(--toolbar-border)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {selectedNode.kind === 'space'
                      ? 'Espaço'
                      : selectedNode.kind === 'database'
                        ? 'Banco de Dados'
                        : selectedNode.kind === 'document'
                          ? 'Nota / Documento'
                          : 'Registro / Tópico'}
                  </div>
                  <div className="font-semibold text-[14px] text-[var(--text-primary)] truncate flex items-center gap-1.5 mt-0.5">
                    {selectedNode.icon && <span>{selectedNode.icon}</span>}
                    <span className="truncate">{selectedNode.label}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRoute(selectedNode.route)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-white cursor-pointer"
                  style={{ background: 'var(--accent)' }}
                >
                  <ExternalLink size={12} />
                  Abrir
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFocusNodeId((prev) => (prev === selectedNode.id ? null : selectedNode.id))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Crosshair size={12} />
                  {focusNodeId === selectedNode.id ? 'Sair do foco' : 'Grafo local'}
                </button>
              </div>

              {selectedNeighbors.length > 0 && (
                <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Conexões ({selectedNeighbors.length})
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-0.5">
                    {selectedNeighbors.slice(0, 12).map((nb) => (
                      <button
                        key={nb.id}
                        type="button"
                        onClick={() => setSelectedId(nb.id)}
                        className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-left text-[12px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer truncate"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: getNodeColor(nb) }}
                        />
                        <span className="truncate">{nb.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Legend */}
          <div
            className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl border text-[11px] flex flex-wrap items-center gap-3 pointer-events-none"
            style={{ background: 'var(--toolbar-bg)', borderColor: 'var(--toolbar-border)' }}
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#2563EB] inline-block" /> Espaço
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ background: 'var(--accent)' }} /> [[Wiki-link]]
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#8B5CF6] inline-block" /> Relação
            </span>
            <span className="text-[var(--text-muted)] hidden md:inline">
              Clique p/ inspecionar · Duplo clique p/ abrir · Arraste nós/fundo · Scroll p/ zoom
            </span>
          </div>
        </div>

        {/* Actionable Insights Sidebar (Orphans, Forgotten, Suggested Links) */}
        {insightsOpen && (
          <aside
            className="fixed inset-y-0 right-0 z-30 w-80 max-w-[90vw] shadow-2xl md:static md:shadow-none shrink-0 border-l flex flex-col overflow-hidden text-[12.5px]"
            style={{
              background: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className="p-3.5 border-b flex items-center justify-between gap-2 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 font-semibold text-[13.5px] text-[var(--text-primary)]">
                <Sparkles size={14} style={{ color: 'var(--accent)' }} />
                <span>Grafo Acionável</span>
              </div>
              <button
                type="button"
                onClick={() => setInsightsOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {/* Tabs */}
            <div
              className="grid grid-cols-3 gap-1 p-2 border-b shrink-0 text-[11.5px]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setInsightsTab('orphans')}
                className={`py-1.5 px-1.5 rounded-lg font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  insightsTab === 'orphans'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Unlink size={12} />
                <span>Órfãs ({insights.orphanDocs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInsightsTab('forgotten')}
                className={`py-1.5 px-1.5 rounded-lg font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  insightsTab === 'forgotten'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Clock size={12} />
                <span>Antigas ({insights.forgottenDocs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInsightsTab('suggestions')}
                className={`py-1.5 px-1.5 rounded-lg font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  insightsTab === 'suggestions'
                    ? 'bg-[var(--bg-active)] text-[var(--text-active)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Link2 size={12} />
                <span>Links ({insights.suggestedLinks.length})</span>
              </button>
            </div>

            {connectedToast && (
              <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                {connectedToast}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {insightsTab === 'orphans' && (
                <>
                  <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
                    Notas sem nenhum link <code>[[...]]</code> de entrada ou saída. Conecte-as para enriquecer sua rede de conhecimento.
                  </p>
                  {insights.orphanDocs.length === 0 ? (
                    <div className="p-4 rounded-xl border text-center text-[12px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)' }}>
                      Excelente! Nenhuma nota órfã encontrada.
                    </div>
                  ) : (
                    insights.orphanDocs.map((item) => (
                      <div
                        key={item.documentId}
                        className="p-2.5 rounded-xl border space-y-1.5"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {item.icon || '📄'} {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {item.spaceName}
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(`doc:${item.documentId}`);
                              setFocusNodeId(`doc:${item.documentId}`);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <Crosshair size={11} /> Focar
                          </button>
                          <button
                            type="button"
                            onClick={() => setRoute({ page: 'document', id: item.documentId })}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                            style={{ background: 'var(--accent)' }}
                          >
                            <ExternalLink size={11} /> Abrir
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {insightsTab === 'forgotten' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[var(--text-muted)]">Sem edição há:</span>
                    <div className="flex items-center gap-1">
                      {([15, 30, 60] as const).map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setForgottenDays(days)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${
                            forgottenDays === days
                              ? 'text-white'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                          style={forgottenDays === days ? { background: 'var(--accent)' } : undefined}
                        >
                          {days}d
                        </button>
                      ))}
                    </div>
                  </div>
                  {insights.forgottenDocs.length === 0 ? (
                    <div className="p-4 rounded-xl border text-center text-[12px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)' }}>
                      Nenhuma nota parada há mais de {forgottenDays} dias.
                    </div>
                  ) : (
                    insights.forgottenDocs.map((item) => (
                      <div
                        key={item.documentId}
                        className="p-2.5 rounded-xl border space-y-1.5"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-[var(--text-primary)] truncate">
                            {item.icon || '📄'} {item.title}
                          </div>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
                            há {item.daysSinceUpdate}d
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {item.spaceName}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRoute({ page: 'document', id: item.documentId })}
                          className="w-full inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <ExternalLink size={11} /> Revisar nota
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}

              {insightsTab === 'suggestions' && (
                <>
                  <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
                    Conexões potenciais detectadas por menção no texto ou termos em comum. Conecte em 1 clique.
                  </p>
                  {insights.suggestedLinks.length === 0 ? (
                    <div className="p-4 rounded-xl border text-center text-[12px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border-subtle)' }}>
                      Sem novas sugestões no momento. Continue criando notas!
                    </div>
                  ) : (
                    insights.suggestedLinks.map((sug) => (
                      <div
                        key={`${sug.sourceDocId}::${sug.targetDocId}`}
                        className="p-2.5 rounded-xl border space-y-2"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="text-[12px] font-semibold text-[var(--text-primary)] leading-snug">
                          {sug.sourceTitle}{' '}
                          <span className="text-[var(--text-muted)] font-normal">→</span>{' '}
                          <span style={{ color: 'var(--accent)' }}>[[{sug.targetTitle}]]</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{sug.reason}</div>
                        <button
                          type="button"
                          onClick={() =>
                            handleConnectSuggestedLink(
                              sug.sourceDocId,
                              sug.targetDocId,
                              sug.targetTitle
                            )
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer"
                          style={{ background: 'var(--accent)' }}
                        >
                          <Link2 size={12} /> Conectar em 1 clique
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          </aside>
        )}

        {/* Obsidian-style Right Customization Sidebar (Slide-over on mobile, docked on desktop) */}
        {customizeOpen && (
          <aside
            className="fixed inset-y-0 right-0 z-30 w-72 max-w-[85vw] shadow-2xl md:static md:shadow-none shrink-0 border-l overflow-y-auto p-4 space-y-5 text-[12.5px]"
            style={{
              background: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[13.5px] text-[var(--text-primary)]">
                Personalizar Grafo
              </span>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {/* 1. Filtros de Nós */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Elementos visíveis
              </div>
              {(
                [
                  ['showSpaces', 'Espaços e Sub-espaços'],
                  ['showDbs', 'Bancos de Dados (Matérias)'],
                  ['showDocs', 'Docs / Notas'],
                  ['showEntities', 'Registros / Tópicos'],
                  ['hideOrphans', 'Ocultar nós isolados (órfãos)'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-secondary)]">{label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={(e) => updatePrefs({ [key]: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="h-px" style={{ background: 'var(--border-subtle)' }} />

            {/* 2. Conexões */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Conexões
              </div>
              {(
                [
                  ['showHierarchyEdges', 'Hierarquia (Espaço / Banco)'],
                  ['showRelationEdges', 'Relações entre registros'],
                  ['showWikilinkEdges', '[[Wiki-links]]'],
                  ['curvedEdges', 'Linhas curvas'],
                  ['showArrows', 'Mostrar setas'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-secondary)]">{label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={(e) => updatePrefs({ [key]: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="h-px" style={{ background: 'var(--border-subtle)' }} />

            {/* 3. Aparência */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Aparência
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Colorir por</span>
                <select
                  value={prefs.colorBy}
                  onChange={(e) => updatePrefs({ colorBy: e.target.value as ColorByMode })}
                  className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="space">Espaço / Matéria</option>
                  <option value="kind">Tipo de nó</option>
                  <option value="status">Status de estudo</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Rótulos</span>
                <select
                  value={prefs.labelMode}
                  onChange={(e) => updatePrefs({ labelMode: e.target.value as LabelMode })}
                  className="px-2 py-1 text-[12px] rounded-md border bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="auto">Inteligente (Zoom)</option>
                  <option value="always">Sempre visíveis</option>
                  <option value="hover">Ao passar o mouse</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11.5px] text-[var(--text-secondary)] mb-1">
                  <span>Tamanho dos nós</span>
                  <span>{Math.round(prefs.nodeScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.7}
                  step={0.1}
                  value={prefs.nodeScale}
                  onChange={(e) => updatePrefs({ nodeScale: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11.5px] text-[var(--text-secondary)] mb-1">
                  <span>Espessura das linhas</span>
                  <span>{prefs.edgeThickness.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.25}
                  value={prefs.edgeThickness}
                  onChange={(e) => updatePrefs({ edgeThickness: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11.5px] text-[var(--text-secondary)] mb-1">
                  <span>Tamanho do texto</span>
                  <span>{prefs.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={9}
                  max={15}
                  step={1}
                  value={prefs.fontSize}
                  onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>
            </div>

            {/* 4. Forças (somente no modo Orgânico) */}
            {prefs.layout === 'force' && (
              <>
                <div className="h-px" style={{ background: 'var(--border-subtle)' }} />
                <div className="space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Física (Modo Orgânico)
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] text-[var(--text-secondary)] mb-1">
                      <span>Repulsão</span>
                      <span>{prefs.repulsion}</span>
                    </div>
                    <input
                      type="range"
                      min={3000}
                      max={18000}
                      step={500}
                      value={prefs.repulsion}
                      onChange={(e) => updatePrefs({ repulsion: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11.5px] text-[var(--text-secondary)] mb-1">
                      <span>Distância das linhas</span>
                      <span>{prefs.linkDistance}px</span>
                    </div>
                    <input
                      type="range"
                      min={80}
                      max={280}
                      step={10}
                      value={prefs.linkDistance}
                      onChange={(e) => updatePrefs({ linkDistance: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setPrefs(DEFAULT_PREFS);
                  localStorage.removeItem(STORAGE_KEY);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <RotateCcw size={12} />
                Restaurar padrão
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
