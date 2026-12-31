import {
  AppRoute,
  Database,
  DatabaseView,
  DocumentItem,
  Entity,
  Space,
  Whiteboard,
} from '../types/workspace';
import { isItemLockedAndSealed } from '../core/security/vaultCrypto';

export interface NavDataSnapshot {
  spaces: Space[];
  documents: DocumentItem[];
  databases: Database[];
  entities: Entity[];
  views: DatabaseView[];
  whiteboards: Whiteboard[];
  isVaultUnlocked?: boolean;
}

export interface RouteMeta {
  title: string;
  icon: string;
  kindLabel: string;
}

export interface BreadcrumbSegment {
  id: string;
  label: string;
  icon?: string;
  route?: AppRoute;
  isCurrent?: boolean;
}

export function isRouteValid(route: AppRoute, data: NavDataSnapshot): boolean {
  switch (route.page) {
    case 'document':
      return data.documents.some((d) => d.id === route.id && !d.deletedAt);
    case 'entity':
      return data.entities.some((e) => e.id === route.id && !e.deletedAt);
    case 'space':
      return data.spaces.some((s) => s.id === route.id);
    case 'database':
      return data.databases.some((d) => d.id === route.id);
    case 'view':
      return data.views.some((v) => v.id === route.id);
    case 'whiteboard':
      return data.whiteboards.some((w) => w.id === route.id);
    default:
      return true;
  }
}

export function resolveRouteMeta(route: AppRoute, data: NavDataSnapshot): RouteMeta {
  switch (route.page) {
    case 'home':
      return { title: 'Início', icon: '🏠', kindLabel: 'Início' };
    case 'inbox':
      return { title: 'Caixa de Entrada', icon: '📥', kindLabel: 'Caixa de Entrada' };
    case 'graph':
      return { title: 'Grafo de Conhecimento', icon: '🕸️', kindLabel: 'Grafo' };
    case 'flashcards':
      return { title: 'Revisão Espaçada', icon: '🧠', kindLabel: 'Flashcards' };
    case 'reports':
      return { title: 'Relatórios', icon: '📊', kindLabel: 'Relatórios' };
    case 'investigation':
      return { title: 'Investigação', icon: '🕵️', kindLabel: 'Investigação' };
    case 'tutorial':
      return { title: 'Guia do Zurea', icon: '📖', kindLabel: 'Guia' };
    case 'settings':
      return { title: 'Configurações', icon: '⚙️', kindLabel: 'Configurações' };
    case 'trash':
      return { title: 'Lixeira', icon: '🗑️', kindLabel: 'Lixeira' };
    case 'templates':
      return { title: 'Modelos', icon: '🧩', kindLabel: 'Modelos' };
    case 'space': {
      const sp = data.spaces.find((s) => s.id === route.id);
      const unlocked = Boolean(data.isVaultUnlocked);
      if (sp && isItemLockedAndSealed(sp, data.spaces, unlocked)) {
        return {
          title: 'Espaço bloqueado 🔒',
          icon: '🔒',
          kindLabel: 'Cofre',
        };
      }
      if (route.parentDocId) {
        const parentDoc = data.documents.find((d) => d.id === route.parentDocId && !d.deletedAt);
        if (parentDoc) {
          if (isItemLockedAndSealed(parentDoc, data.spaces, unlocked)) {
            return {
              title: 'Nota bloqueada 🔒',
              icon: '🔒',
              kindLabel: 'Cofre',
            };
          }
          return {
            title: parentDoc.title || 'Pasta',
            icon: parentDoc.icon || '📄',
            kindLabel: sp?.name || 'Espaço',
          };
        }
      }
      return {
        title: sp?.name || 'Espaço',
        icon: sp?.icon || '📁',
        kindLabel: 'Espaço',
      };
    }
    case 'document': {
      const doc = data.documents.find((d) => d.id === route.id && !d.deletedAt);
      const unlocked = Boolean(data.isVaultUnlocked);
      if (doc && isItemLockedAndSealed(doc, data.spaces, unlocked)) {
        return {
          title: 'Nota bloqueada 🔒',
          icon: '🔒',
          kindLabel: 'Cofre',
        };
      }
      return {
        title: doc?.title || 'Sem título',
        icon: doc?.isDailyNote ? '📅' : doc?.icon || '📄',
        kindLabel: doc?.isDailyNote ? 'Diário' : 'Nota',
      };
    }
    case 'entity': {
      const ent = data.entities.find((e) => e.id === route.id && !e.deletedAt);
      const db = ent ? data.databases.find((d) => d.id === ent.databaseId) : null;
      return {
        title: ent?.name || 'Entidade',
        icon: ent?.icon || db?.icon || '🗂️',
        kindLabel: db?.name || 'Entidade',
      };
    }
    case 'database': {
      const db = data.databases.find((d) => d.id === route.id);
      return {
        title: db?.name || 'Base de Dados',
        icon: db?.icon || '🗃️',
        kindLabel: 'Base',
      };
    }
    case 'view': {
      const view = data.views.find((v) => v.id === route.id);
      return {
        title: view?.name || 'Visualização',
        icon: view?.icon || '📋',
        kindLabel: 'Visualização',
      };
    }
    case 'whiteboard': {
      const wb = data.whiteboards.find((w) => w.id === route.id);
      return {
        title: wb?.name || 'Quadro Branco',
        icon: wb?.icon || '🎨',
        kindLabel: 'Quadro Branco',
      };
    }
  }
}

/**
 * Resolves the logical parent route for any internal screen so that
 * pressing Back on a direct-linked screen (with no prior history)
 * always leads predictably up the hierarchy instead of being disabled.
 * Returns `null` for `home` (allowing native back to exit the app).
 */
export function resolveParentRoute(route: AppRoute, data: NavDataSnapshot): AppRoute | null {
  switch (route.page) {
    case 'home':
      return null;
    case 'document': {
      const doc = data.documents.find((d) => d.id === route.id && !d.deletedAt);
      if (doc?.parentId) {
        const parentExists = data.documents.some((d) => d.id === doc.parentId && !d.deletedAt);
        if (parentExists) return { page: 'document', id: doc.parentId };
      }
      if (doc?.spaceId && data.spaces.some((s) => s.id === doc.spaceId)) {
        return { page: 'space', id: doc.spaceId, parentDocId: null };
      }
      return { page: 'home' };
    }
    case 'entity': {
      const ent = data.entities.find((e) => e.id === route.id && !e.deletedAt);
      if (ent) {
        const firstView = data.views.find((v) => v.databaseId === ent.databaseId);
        if (firstView) return { page: 'view', id: firstView.id };
        const db = data.databases.find((d) => d.id === ent.databaseId);
        if (db) return { page: 'database', id: db.id, tab: 'fields' };
      }
      return { page: 'home' };
    }
    case 'view': {
      const view = data.views.find((v) => v.id === route.id);
      if (view?.spaceId && data.spaces.some((s) => s.id === view.spaceId)) {
        return { page: 'space', id: view.spaceId, parentDocId: null };
      }
      return { page: 'home' };
    }
    case 'database': {
      const db = data.databases.find((d) => d.id === route.id);
      if (db?.spaceId && data.spaces.some((s) => s.id === db.spaceId)) {
        return { page: 'space', id: db.spaceId, parentDocId: null };
      }
      return { page: 'home' };
    }
    case 'whiteboard': {
      const wb = data.whiteboards.find((w) => w.id === route.id);
      if (wb?.spaceId && data.spaces.some((s) => s.id === wb.spaceId)) {
        return { page: 'space', id: wb.spaceId, parentDocId: null };
      }
      return { page: 'home' };
    }
    case 'space': {
      if (route.parentDocId) {
        const parentDoc = data.documents.find((d) => d.id === route.parentDocId && !d.deletedAt);
        if (parentDoc?.parentId) {
          return { page: 'space', id: route.id, parentDocId: parentDoc.parentId };
        }
        return { page: 'space', id: route.id, parentDocId: null };
      }
      const sp = data.spaces.find((s) => s.id === route.id);
      if (sp?.parentSpaceId && data.spaces.some((s) => s.id === sp.parentSpaceId)) {
        return { page: 'space', id: sp.parentSpaceId, parentDocId: null };
      }
      return { page: 'home' };
    }
    default:
      return { page: 'home' };
  }
}

function getSpaceChain(spaceId: string | null | undefined, spaces: Space[]): Space[] {
  if (!spaceId) return [];
  const chain: Space[] = [];
  const seen = new Set<string>();
  let cur = spaces.find((s) => s.id === spaceId);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentSpaceId ? spaces.find((s) => s.id === cur!.parentSpaceId) : undefined;
  }
  return chain;
}

export function resolveBreadcrumbs(route: AppRoute, data: NavDataSnapshot): BreadcrumbSegment[] {
  switch (route.page) {
    case 'document': {
      const doc = data.documents.find((d) => d.id === route.id && !d.deletedAt);
      if (!doc) return [{ id: 'missing', label: 'Documento', isCurrent: true }];

      const segs: BreadcrumbSegment[] = [];
      if (doc.isDailyNote) {
        const sp = doc.spaceId ? data.spaces.find((s) => s.id === doc.spaceId) : null;
        segs.push({
          id: 'daily-space',
          label: sp?.name || 'Diário',
          icon: sp?.icon || '📅',
          route: sp ? { page: 'space', id: sp.id, parentDocId: null } : undefined,
        });
      } else if (doc.isPrivate || !doc.spaceId) {
        segs.push({
          id: 'private',
          label: 'Privado',
          icon: '🔒',
          route: { page: 'home' },
        });
      } else {
        for (const sp of getSpaceChain(doc.spaceId, data.spaces)) {
          segs.push({
            id: `sp-${sp.id}`,
            label: sp.name,
            icon: sp.icon || '📁',
            route: { page: 'space', id: sp.id, parentDocId: null },
          });
        }
      }

      if (doc.parentId) {
        const parent = data.documents.find((d) => d.id === doc.parentId && !d.deletedAt);
        if (parent) {
          const parentSealed = isItemLockedAndSealed(
            parent,
            data.spaces,
            Boolean(data.isVaultUnlocked)
          );
          segs.push({
            id: `parent-${parent.id}`,
            label: parentSealed ? 'Nota bloqueada 🔒' : parent.title || 'Sem título',
            icon: parentSealed ? '🔒' : parent.icon || '📄',
            route: { page: 'document', id: parent.id },
          });
        }
      }

      const docSealed = isItemLockedAndSealed(doc, data.spaces, Boolean(data.isVaultUnlocked));
      segs.push({
        id: `doc-${doc.id}`,
        label: docSealed ? 'Nota bloqueada 🔒' : doc.title || 'Sem título',
        icon: docSealed ? '🔒' : doc.isDailyNote ? '📅' : doc.icon || '📄',
        isCurrent: true,
      });
      return segs;
    }

    case 'entity': {
      const ent = data.entities.find((e) => e.id === route.id && !e.deletedAt);
      if (!ent) return [{ id: 'missing-ent', label: 'Entidade', isCurrent: true }];
      const db = data.databases.find((d) => d.id === ent.databaseId);
      const segs: BreadcrumbSegment[] = [];
      if (db) {
        for (const sp of getSpaceChain(db.spaceId, data.spaces)) {
          segs.push({
            id: `sp-${sp.id}`,
            label: sp.name,
            icon: sp.icon || '📁',
            route: { page: 'space', id: sp.id, parentDocId: null },
          });
        }
        const firstView = data.views.find((v) => v.databaseId === db.id);
        segs.push({
          id: `db-${db.id}`,
          label: db.name,
          icon: db.icon || '🗃️',
          route: firstView
            ? { page: 'view', id: firstView.id }
            : { page: 'database', id: db.id, tab: 'fields' },
        });
      }
      segs.push({
        id: `ent-${ent.id}`,
        label: ent.name || 'Sem nome',
        icon: ent.icon || '🗂️',
        isCurrent: true,
      });
      return segs;
    }

    case 'view': {
      const view = data.views.find((v) => v.id === route.id);
      if (!view) return [{ id: 'missing-view', label: 'Visualização', isCurrent: true }];
      const segs: BreadcrumbSegment[] = getSpaceChain(view.spaceId, data.spaces).map((sp) => ({
        id: `sp-${sp.id}`,
        label: sp.name,
        icon: sp.icon || '📁',
        route: { page: 'space', id: sp.id, parentDocId: null },
      }));
      segs.push({
        id: `view-${view.id}`,
        label: view.name,
        icon: view.icon || '📋',
        isCurrent: true,
      });
      return segs;
    }

    case 'database': {
      const db = data.databases.find((d) => d.id === route.id);
      if (!db) return [{ id: 'missing-db', label: 'Base de Dados', isCurrent: true }];
      const segs: BreadcrumbSegment[] = getSpaceChain(db.spaceId, data.spaces).map((sp) => ({
        id: `sp-${sp.id}`,
        label: sp.name,
        icon: sp.icon || '📁',
        route: { page: 'space', id: sp.id, parentDocId: null },
      }));
      segs.push({
        id: `db-${db.id}`,
        label: db.name,
        icon: db.icon || '🗃️',
        isCurrent: true,
      });
      return segs;
    }

    case 'space': {
      const chain = getSpaceChain(route.id, data.spaces);
      const segs: BreadcrumbSegment[] = chain.map((sp, i) => ({
        id: `sp-${sp.id}`,
        label: sp.name,
        icon: sp.icon || '📁',
        route:
          i < chain.length - 1 || route.parentDocId
            ? { page: 'space', id: sp.id, parentDocId: null }
            : undefined,
        isCurrent: i === chain.length - 1 && !route.parentDocId,
      }));
      if (route.parentDocId) {
        const parent = data.documents.find((d) => d.id === route.parentDocId && !d.deletedAt);
        if (parent) {
          segs.push({
            id: `pdoc-${parent.id}`,
            label: parent.title || 'Sem título',
            icon: parent.icon || '📄',
            isCurrent: true,
          });
        }
      }
      return segs.length > 0 ? segs : [{ id: 'sp-cur', label: 'Espaço', isCurrent: true }];
    }

    case 'whiteboard': {
      const wb = data.whiteboards.find((w) => w.id === route.id);
      if (!wb) return [{ id: 'missing-wb', label: 'Whiteboard', isCurrent: true }];
      const segs: BreadcrumbSegment[] = getSpaceChain(wb.spaceId, data.spaces).map((sp) => ({
        id: `sp-${sp.id}`,
        label: sp.name,
        icon: sp.icon || '📁',
        route: { page: 'space', id: sp.id, parentDocId: null },
      }));
      segs.push({
        id: `wb-${wb.id}`,
        label: wb.name,
        icon: wb.icon || '🎨',
        isCurrent: true,
      });
      return segs;
    }

    default: {
      const meta = resolveRouteMeta(route, data);
      return [{ id: `page-${route.page}`, label: meta.title, icon: meta.icon, isCurrent: true }];
    }
  }
}
