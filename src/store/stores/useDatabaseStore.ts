import { create } from 'zustand';
import {
  ActionButton,
  AutomationRule,
  Database,
  DatabaseView,
  Entity,
  EntityTemplate,
  FieldDefinition,
  FieldValue,
  InboxItem,
  InvestigationCase,
  ViewType,
} from '../../types/workspace';
import { uid } from '../../utils/id';
import { pickDefaultIcon } from '../../utils/iconLibrary';
import { parseCsv } from '../../utils/csv';
import { commitWorkspaceMutation } from './syncBridge';
import { useNavigationStore } from './useNavigationStore';
import { useKnowledgeStore } from './useKnowledgeStore';

export interface DatabaseSliceData {
  databases: Database[];
  entities: Entity[];
  views: DatabaseView[];
  investigations: InvestigationCase[];
}

function coerceRuleValue(raw: string | undefined, fieldType: string | undefined): FieldValue {
  if (raw === undefined) return null;
  if (fieldType === 'checkbox') return raw === 'true' || raw === '1' || raw.toLowerCase() === 'sim';
  if (fieldType === 'number') {
    const n = Number(raw);
    return Number.isNaN(n) ? 0 : n;
  }
  return raw;
}

function applyAutomations(
  db: Database,
  entity: Entity,
  trigger: 'entity_created' | 'field_changed',
  changedFieldId?: string,
  newValue?: FieldValue
): { entity: Entity; newInbox: InboxItem[] } {
  const rules = (db.automations ?? []).filter((r) => r.enabled && r.triggerType === trigger);
  let updatedEntity = entity;
  const newInbox: InboxItem[] = [];
  const now = new Date().toISOString();

  for (const rule of rules) {
    if (trigger === 'field_changed') {
      if (rule.triggerFieldId && rule.triggerFieldId !== changedFieldId) continue;
      if (
        rule.triggerEqualsValue !== undefined &&
        rule.triggerEqualsValue !== '' &&
        String(newValue ?? '') !== rule.triggerEqualsValue
      ) {
        continue;
      }
    }

    if (rule.actionType === 'set_field' && rule.actionFieldId) {
      const targetField = db.fields.find((f) => f.id === rule.actionFieldId);
      const val = coerceRuleValue(rule.actionValue, targetField?.type);
      updatedEntity = {
        ...updatedEntity,
        values: { ...updatedEntity.values, [rule.actionFieldId]: val },
        updatedAt: now,
      };
    } else if (rule.actionType === 'notify_inbox') {
      newInbox.push({
        id: uid('inbox'),
        title: `⚡ Automação: ${rule.name}`,
        description: rule.actionMessage || `Regra disparada em "${updatedEntity.name}" (${db.name}).`,
        targetRoute: { page: 'entity', id: updatedEntity.id },
        read: false,
        createdAt: now,
      });
    }
  }

  return { entity: updatedEntity, newInbox };
}

function stripRelationRefsFromEntities(
  databases: Database[],
  entities: Entity[],
  removedIds: Set<string>
): Entity[] {
  if (removedIds.size === 0) return entities;
  const relationFieldsByDb = new Map<string, string[]>();
  for (const db of databases) {
    const relIds = db.fields.filter((f) => f.type === 'relation').map((f) => f.id);
    if (relIds.length > 0) relationFieldsByDb.set(db.id, relIds);
  }

  return entities.map((e) => {
    if (removedIds.has(e.id)) return e;
    const relFieldIds = relationFieldsByDb.get(e.databaseId);
    if (!relFieldIds) return e;
    let changed = false;
    let nextValues = e.values;
    for (const fId of relFieldIds) {
      const val = e.values[fId];
      if (Array.isArray(val) && val.some((refId) => removedIds.has(refId))) {
        if (!changed) {
          nextValues = { ...e.values };
          changed = true;
        }
        nextValues[fId] = val.filter((refId) => !removedIds.has(refId));
      }
    }
    return changed ? { ...e, values: nextValues } : e;
  });
}

export interface DatabaseStoreState extends DatabaseSliceData {
  hydrateDatabase: (data: DatabaseSliceData) => void;

  // Databases & Schema
  createDatabase: (spaceId: string, name: string, color?: string) => Database;
  updateDatabase: (id: string, patch: Partial<Pick<Database, 'name' | 'color' | 'icon' | 'spaceId'>>) => void;
  duplicateDatabase: (id: string) => Database | null;
  deleteDatabase: (id: string) => void;
  addField: (databaseId: string, field: Omit<FieldDefinition, 'id'>) => FieldDefinition;
  updateField: (databaseId: string, fieldId: string, patch: Partial<FieldDefinition>) => void;
  deleteField: (databaseId: string, fieldId: string) => void;
  addRelation: (
    sourceDbId: string,
    targetDbId: string,
    sourceFieldName: string,
    targetFieldName: string
  ) => void;
  addAutomation: (databaseId: string, rule: Omit<AutomationRule, 'id'>) => void;
  toggleAutomation: (databaseId: string, ruleId: string) => void;
  deleteAutomation: (databaseId: string, ruleId: string) => void;
  addButton: (databaseId: string, button: Omit<ActionButton, 'id'>) => void;
  deleteButton: (databaseId: string, buttonId: string) => void;
  runActionButton: (entityId: string, button: ActionButton) => void;

  // Per-Database Entity Templates
  addDatabaseTemplate: (
    databaseId: string,
    tpl: Omit<EntityTemplate, 'id' | 'createdAt' | 'updatedAt'>
  ) => EntityTemplate;
  updateDatabaseTemplate: (
    databaseId: string,
    templateId: string,
    patch: Partial<Omit<EntityTemplate, 'id' | 'createdAt'>>
  ) => void;
  deleteDatabaseTemplate: (databaseId: string, templateId: string) => void;
  setDefaultDatabaseTemplate: (databaseId: string, templateId: string | null) => void;
  createEntityFromTemplate: (
    databaseId: string,
    templateId: string,
    nameOverride?: string
  ) => Entity | null;

  // Entities
  createEntity: (
    databaseId: string,
    name: string,
    initialValues?: Record<string, FieldValue>,
    options?: { skipDefaultTemplate?: boolean; content?: string; icon?: string }
  ) => Entity;
  updateEntity: (
    id: string,
    patch: Partial<Pick<Entity, 'name' | 'content' | 'icon' | 'coverUrl' | 'displayPrefs' | 'aiDisabled'>>
  ) => void;
  setEntityFieldValue: (entityId: string, fieldId: string, value: FieldValue) => void;
  toggleRelationLink: (entityId: string, fieldId: string, targetEntityId: string) => void;
  deleteEntity: (id: string) => void;
  restoreEntity: (id: string) => void;
  purgeEntity: (id: string) => void;
  emptyTrash: () => void;
  importCsvIntoDatabase: (databaseId: string, csvText: string) => number;

  // Views
  createView: (
    spaceId: string,
    databaseId: string,
    name: string,
    type: ViewType,
    groupByFieldId?: string
  ) => DatabaseView;
  updateView: (id: string, patch: Partial<DatabaseView>) => void;
  moveViewToSpace: (viewId: string, targetSpaceId: string) => void;
  duplicateView: (viewId: string) => DatabaseView | null;
  deleteView: (id: string) => void;

  // Investigation Hub
  createInvestigationCase: (title: string, code?: string) => InvestigationCase;
  updateInvestigationCase: (id: string, patch: Partial<InvestigationCase>) => void;
  deleteInvestigationCase: (id: string) => void;
}

export const useDatabaseStore = create<DatabaseStoreState>((set, get) => ({
  databases: [],
  entities: [],
  views: [],
  investigations: [],

  hydrateDatabase: (data) => set(data),

  createDatabase: (spaceId, name, color = '#6366F1') => {
    const now = new Date().toISOString();
    const cleanName = name.trim() || 'New Database';
    const dbIcon = pickDefaultIcon('database', cleanName);
    const db: Database = {
      id: uid('db'),
      spaceId,
      name: cleanName,
      icon: dbIcon,
      color,
      createdAt: now,
      fields: [
        {
          id: uid('f'),
          name: 'Status',
          type: 'select',
          options: [
            { id: uid('opt'), label: 'Novo', color: '#94A3B8' },
            { id: uid('opt'), label: 'Em andamento', color: '#D97706' },
            { id: uid('opt'), label: 'Concluído', color: '#10B981' },
          ],
        },
      ],
      automations: [],
      buttons: [],
    };
    const defaultView: DatabaseView = {
      id: uid('view'),
      spaceId,
      databaseId: db.id,
      name: `All ${db.name}s`,
      icon: pickDefaultIcon('view', db.name, 'table'),
      type: 'table',
      createdAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: [...s.databases, db],
        views: [...s.views, defaultView],
      }));
    });
    useNavigationStore.getState().setRoute({ page: 'database', id: db.id, tab: 'fields' });
    return db;
  },

  updateDatabase: (id, patch) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      }));
    });
  },

  duplicateDatabase: (id) => {
    const s = get();
    const orig = s.databases.find((d) => d.id === id);
    if (!orig) return null;

    const now = new Date().toISOString();
    const newDbId = uid('db');
    const fieldIdMap = new Map<string, string>();
    for (const f of orig.fields) {
      fieldIdMap.set(f.id, uid('f'));
    }

    const clonedFields: FieldDefinition[] = orig.fields.map((f) => ({
      ...f,
      id: fieldIdMap.get(f.id)!,
      options: f.options ? f.options.map((o) => ({ ...o })) : undefined,
      // Keep external relation targetDatabaseId, remap self-relation to newDbId, detach reverseFieldId to avoid corrupting external DB
      targetDatabaseId:
        f.type === 'relation'
          ? f.targetDatabaseId === orig.id
            ? newDbId
            : f.targetDatabaseId
          : undefined,
      reverseFieldId: undefined,
      rollupConfig: f.rollupConfig
        ? {
            ...f.rollupConfig,
            relationPropertyId:
              fieldIdMap.get(f.rollupConfig.relationPropertyId) ??
              f.rollupConfig.relationPropertyId,
          }
        : undefined,
    }));

    const clonedTemplates: EntityTemplate[] = (orig.templates ?? []).map((tpl) => {
      const remappedProps: Record<string, FieldValue> = {};
      for (const [k, v] of Object.entries(tpl.defaultProperties ?? {})) {
        const mappedKey = fieldIdMap.get(k) ?? k;
        remappedProps[mappedKey] = Array.isArray(v) ? [...v] : v;
      }
      return {
        ...tpl,
        id: uid('dtpl'),
        defaultProperties: remappedProps,
        createdAt: now,
        updatedAt: now,
      };
    });

    const clonedAutomations: AutomationRule[] = (orig.automations ?? []).map((r) => ({
      ...r,
      id: uid('auto'),
      triggerFieldId: r.triggerFieldId ? (fieldIdMap.get(r.triggerFieldId) ?? r.triggerFieldId) : undefined,
      actionFieldId: r.actionFieldId ? (fieldIdMap.get(r.actionFieldId) ?? r.actionFieldId) : undefined,
    }));

    const clonedButtons: ActionButton[] = (orig.buttons ?? []).map((b) => ({
      ...b,
      id: uid('btn'),
      targetFieldId: b.targetFieldId ? (fieldIdMap.get(b.targetFieldId) ?? b.targetFieldId) : undefined,
    }));

    const newDb: Database = {
      ...orig,
      id: newDbId,
      name: `${orig.name} (cópia)`,
      fields: clonedFields,
      templates: clonedTemplates,
      automations: clonedAutomations,
      buttons: clonedButtons,
      createdAt: now,
    };

    const origEntities = s.entities.filter((e) => e.databaseId === orig.id && !e.deletedAt);
    const entityIdMap = new Map<string, string>();
    for (const ent of origEntities) {
      entityIdMap.set(ent.id, uid('ent'));
    }

    const clonedEntities: Entity[] = origEntities.map((ent) => {
      const nextValues: Record<string, FieldValue> = {};
      for (const [k, v] of Object.entries(ent.values ?? {})) {
        const mappedKey = fieldIdMap.get(k) ?? k;
        if (Array.isArray(v)) {
          nextValues[mappedKey] = v.map((item) => entityIdMap.get(item) ?? item);
        } else {
          nextValues[mappedKey] = v;
        }
      }
      return {
        ...ent,
        id: entityIdMap.get(ent.id)!,
        databaseId: newDbId,
        values: nextValues,
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      };
    });

    const origViews = s.views.filter((v) => v.databaseId === orig.id);
    const clonedViews: DatabaseView[] = origViews.map((v) => ({
      ...v,
      id: uid('view'),
      databaseId: newDbId,
      name: origViews.length === 1 ? `${newDb.name}` : `${v.name} (cópia)`,
      groupByFieldId: v.groupByFieldId ? (fieldIdMap.get(v.groupByFieldId) ?? v.groupByFieldId) : undefined,
      dateFieldId: v.dateFieldId ? (fieldIdMap.get(v.dateFieldId) ?? v.dateFieldId) : undefined,
      startDateFieldId: v.startDateFieldId ? (fieldIdMap.get(v.startDateFieldId) ?? v.startDateFieldId) : undefined,
      endDateFieldId: v.endDateFieldId ? (fieldIdMap.get(v.endDateFieldId) ?? v.endDateFieldId) : undefined,
      sortFieldId: v.sortFieldId ? (fieldIdMap.get(v.sortFieldId) ?? v.sortFieldId) : undefined,
      filterFieldId: v.filterFieldId ? (fieldIdMap.get(v.filterFieldId) ?? v.filterFieldId) : undefined,
      hiddenFieldIds: v.hiddenFieldIds
        ? v.hiddenFieldIds.map((fid) => fieldIdMap.get(fid) ?? fid)
        : undefined,
      createdAt: now,
    }));

    commitWorkspaceMutation(() => {
      set((cur) => ({
        databases: [...cur.databases, newDb],
        entities: [...cur.entities, ...clonedEntities],
        views: [...cur.views, ...clonedViews],
      }));
    });

    useNavigationStore.getState().setRoute(
      clonedViews[0]
        ? { page: 'view', id: clonedViews[0].id }
        : { page: 'database', id: newDb.id, tab: 'fields' }
    );
    return newDb;
  },

  deleteDatabase: (id) => {
    commitWorkspaceMutation(() => {
      const s = get();
      const removedEntityIds = new Set(
        s.entities.filter((e) => e.databaseId === id).map((e) => e.id)
      );
      const removedRelationFieldIds = new Set<string>();

      const nextDatabases = s.databases
        .filter((d) => d.id !== id)
        .map((d) => {
          const hasBrokenRel = d.fields.some(
            (f) => f.type === 'relation' && f.targetDatabaseId === id
          );
          if (!hasBrokenRel) return d;
          for (const f of d.fields) {
            if (f.type === 'relation' && f.targetDatabaseId === id) {
              removedRelationFieldIds.add(f.id);
            }
          }
          return {
            ...d,
            fields: d.fields.filter(
              (f) => !(f.type === 'relation' && f.targetDatabaseId === id)
            ),
          };
        });

      const nextEntities = s.entities
        .filter((e) => e.databaseId !== id)
        .map((e) => {
          let changed = false;
          const nextValues = { ...e.values };
          for (const fId of removedRelationFieldIds) {
            if (fId in nextValues) {
              delete nextValues[fId];
              changed = true;
            }
          }
          if (removedEntityIds.size > 0) {
            for (const [k, v] of Object.entries(nextValues)) {
              if (Array.isArray(v) && v.some((refId) => removedEntityIds.has(refId))) {
                nextValues[k] = v.filter((refId) => !removedEntityIds.has(refId));
                changed = true;
              }
            }
          }
          return changed ? { ...e, values: nextValues } : e;
        });

      set({
        databases: nextDatabases,
        entities: nextEntities,
        views: s.views.filter((v) => v.databaseId !== id),
      });

      const knowledge = useKnowledgeStore.getState();
      knowledge._cleanupWhiteboardsForEntitiesRaw(removedEntityIds);
      knowledge._removeFavoritesRaw(
        (f) =>
          (f.kind === 'database' && f.id === id) ||
          (f.kind === 'entity' && removedEntityIds.has(f.id))
      );
    });
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  addField: (databaseId, fieldInput) => {
    const field: FieldDefinition = {
      ...fieldInput,
      id: uid('f'),
    };
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId ? { ...db, fields: [...db.fields, field] } : db
        ),
      }));
    });
    return field;
  },

  updateField: (databaseId, fieldId, patch) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? {
                ...db,
                fields: db.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
              }
            : db
        ),
      }));
    });
  },

  deleteField: (databaseId, fieldId) => {
    commitWorkspaceMutation(() => {
      const s = get();
      const sourceDb = s.databases.find((d) => d.id === databaseId);
      const field = sourceDb?.fields.find((f) => f.id === fieldId);
      set({
        databases: s.databases.map((db) => {
          if (db.id === databaseId) {
            return { ...db, fields: db.fields.filter((f) => f.id !== fieldId) };
          }
          if (
            field?.type === 'relation' &&
            field.targetDatabaseId === db.id &&
            field.reverseFieldId
          ) {
            return { ...db, fields: db.fields.filter((f) => f.id !== field.reverseFieldId) };
          }
          return db;
        }),
      });
    });
  },

  addRelation: (sourceDbId, targetDbId, sourceFieldName, targetFieldName) => {
    const sourceFieldId = uid('f');
    const targetFieldId = uid('f');
    const isSelf = sourceDbId === targetDbId;
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) => {
          if (isSelf && db.id === sourceDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: sourceFieldId,
                  name: sourceFieldName,
                  type: 'relation',
                  targetDatabaseId: targetDbId,
                },
              ],
            };
          }
          if (db.id === sourceDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: sourceFieldId,
                  name: sourceFieldName,
                  type: 'relation',
                  targetDatabaseId: targetDbId,
                  reverseFieldId: targetFieldId,
                },
              ],
            };
          }
          if (db.id === targetDbId) {
            return {
              ...db,
              fields: [
                ...db.fields,
                {
                  id: targetFieldId,
                  name: targetFieldName,
                  type: 'relation',
                  targetDatabaseId: sourceDbId,
                  reverseFieldId: sourceFieldId,
                },
              ],
            };
          }
          return db;
        }),
      }));
    });
  },

  addAutomation: (databaseId, rule) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? { ...db, automations: [...(db.automations ?? []), { ...rule, id: uid('auto') }] }
            : db
        ),
      }));
    });
  },

  toggleAutomation: (databaseId, ruleId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? {
                ...db,
                automations: (db.automations ?? []).map((r) =>
                  r.id === ruleId ? { ...r, enabled: !r.enabled } : r
                ),
              }
            : db
        ),
      }));
    });
  },

  deleteAutomation: (databaseId, ruleId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? { ...db, automations: (db.automations ?? []).filter((r) => r.id !== ruleId) }
            : db
        ),
      }));
    });
  },

  addButton: (databaseId, button) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? { ...db, buttons: [...(db.buttons ?? []), { ...button, id: uid('btn') }] }
            : db
        ),
      }));
    });
  },

  deleteButton: (databaseId, buttonId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? { ...db, buttons: (db.buttons ?? []).filter((b) => b.id !== buttonId) }
            : db
        ),
      }));
    });
  },

  addDatabaseTemplate: (databaseId, tpl) => {
    const now = new Date().toISOString();
    const created: EntityTemplate = {
      ...tpl,
      id: uid('dtpl'),
      name: tpl.name.trim() || 'Novo Template',
      defaultProperties: { ...(tpl.defaultProperties ?? {}) },
      defaultContent: tpl.defaultContent || '<p></p>',
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) => {
          if (db.id !== databaseId) return db;
          const prevList = db.templates ?? [];
          const normalized = created.isDefault
            ? prevList.map((t) => ({ ...t, isDefault: false }))
            : prevList;
          return { ...db, templates: [...normalized, created] };
        }),
      }));
    });
    return created;
  },

  updateDatabaseTemplate: (databaseId, templateId, patch) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) => {
          if (db.id !== databaseId) return db;
          const prevList = db.templates ?? [];
          return {
            ...db,
            templates: prevList.map((t) => {
              if (t.id === templateId) {
                return {
                  ...t,
                  ...patch,
                  updatedAt: now,
                };
              }
              if (patch.isDefault === true && t.isDefault) {
                return { ...t, isDefault: false };
              }
              return t;
            }),
          };
        }),
      }));
    });
  },

  deleteDatabaseTemplate: (databaseId, templateId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? { ...db, templates: (db.templates ?? []).filter((t) => t.id !== templateId) }
            : db
        ),
      }));
    });
  },

  setDefaultDatabaseTemplate: (databaseId, templateId) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        databases: s.databases.map((db) =>
          db.id === databaseId
            ? {
                ...db,
                templates: (db.templates ?? []).map((t) => ({
                  ...t,
                  isDefault: templateId !== null && t.id === templateId,
                  updatedAt: t.id === templateId ? now : t.updatedAt,
                })),
              }
            : db
        ),
      }));
    });
  },

  createEntityFromTemplate: (databaseId, templateId, nameOverride) => {
    const db = get().databases.find((d) => d.id === databaseId);
    const tpl = db?.templates?.find((t) => t.id === templateId);
    if (!db || !tpl) return null;
    const clonedProps: Record<string, FieldValue> = {};
    for (const [k, v] of Object.entries(tpl.defaultProperties ?? {})) {
      clonedProps[k] = Array.isArray(v) ? [...v] : v;
    }
    return get().createEntity(databaseId, nameOverride?.trim() || tpl.name, clonedProps, {
      skipDefaultTemplate: true,
      content: tpl.defaultContent || '<p></p>',
      icon: tpl.icon,
    });
  },

  createEntity: (databaseId, name, initialValues = {}, options) => {
    const now = new Date().toISOString();
    const dbForTpl = get().databases.find((d) => d.id === databaseId);
    const defaultTpl = options?.skipDefaultTemplate
      ? undefined
      : dbForTpl?.templates?.find((t) => t.isDefault);

    const mergedValues: Record<string, FieldValue> = {};
    if (defaultTpl?.defaultProperties) {
      for (const [k, v] of Object.entries(defaultTpl.defaultProperties)) {
        mergedValues[k] = Array.isArray(v) ? [...v] : v;
      }
    }
    Object.assign(mergedValues, initialValues);

    const entityName = name.trim() || defaultTpl?.name || 'Untitled';
    const dbFallbackIcon =
      dbForTpl?.icon && dbForTpl.icon !== 'database' ? dbForTpl.icon : undefined;

    const baseEntity: Entity = {
      id: uid('ent'),
      databaseId,
      name: entityName,
      icon: options?.icon || defaultTpl?.icon || dbFallbackIcon || pickDefaultIcon('entity', entityName),
      values: mergedValues,
      content: options?.content ?? defaultTpl?.defaultContent ?? '<p></p>',
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      const s = get();
      const db = s.databases.find((d) => d.id === databaseId);
      const { entity: finalEntity, newInbox } = db
        ? applyAutomations(db, baseEntity, 'entity_created')
        : { entity: baseEntity, newInbox: [] };
      set({ entities: [...s.entities, finalEntity] });
      useKnowledgeStore.getState()._pushInboxRaw([
        ...newInbox,
        {
          id: uid('inbox'),
          title: `Novo registro: ${finalEntity.name}`,
          description: `Criado no banco ${db?.name ?? 'Database'}.`,
          targetRoute: { page: 'entity', id: finalEntity.id },
          read: false,
          createdAt: now,
        },
      ]);
    });
    return baseEntity;
  },

  updateEntity: (id, patch) => {
    const now = new Date().toISOString();
    const patchKeys = Object.keys(patch);
    const isContinuousTextOnly = patchKeys.length === 1 && patchKeys[0] === 'content';
    commitWorkspaceMutation(
      () => {
        set((s) => ({
          entities: s.entities.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: now } : e)),
        }));
      },
      { recordHistory: !isContinuousTextOnly }
    );
  },

  setEntityFieldValue: (entityId, fieldId, value) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      const s = get();
      const target = s.entities.find((e) => e.id === entityId);
      if (!target) return false;
      const db = s.databases.find((d) => d.id === target.databaseId);
      const updatedBase: Entity = {
        ...target,
        values: { ...target.values, [fieldId]: value },
        updatedAt: now,
      };
      const { entity: finalEntity, newInbox } = db
        ? applyAutomations(db, updatedBase, 'field_changed', fieldId, value)
        : { entity: updatedBase, newInbox: [] };

      set({
        entities: s.entities.map((e) => (e.id === entityId ? finalEntity : e)),
      });
      if (newInbox.length) {
        useKnowledgeStore.getState()._pushInboxRaw(newInbox);
      }
    });
  },

  runActionButton: (entityId, button) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      const s = get();
      const ent = s.entities.find((e) => e.id === entityId);
      if (!ent) return false;
      const db = s.databases.find((d) => d.id === ent.databaseId);

      if (button.actionType === 'duplicate') {
        const copy: Entity = {
          ...ent,
          id: uid('ent'),
          name: `${ent.name} (cópia)`,
          values: { ...ent.values },
          createdAt: now,
          updatedAt: now,
        };
        set({ entities: [...s.entities, copy] });
        return;
      }

      if (button.actionType === 'set_field' && button.targetFieldId) {
        const field = db?.fields.find((f) => f.id === button.targetFieldId);
        const coerced = coerceRuleValue(button.targetValue, field?.type);
        const updatedBase: Entity = {
          ...ent,
          values: { ...ent.values, [button.targetFieldId]: coerced },
          updatedAt: now,
        };
        const { entity: finalEntity, newInbox } = db
          ? applyAutomations(db, updatedBase, 'field_changed', button.targetFieldId, coerced)
          : { entity: updatedBase, newInbox: [] };
        set({
          entities: s.entities.map((e) => (e.id === entityId ? finalEntity : e)),
        });
        if (newInbox.length) useKnowledgeStore.getState()._pushInboxRaw(newInbox);
        return;
      }

      if (button.actionType === 'notify_inbox') {
        useKnowledgeStore.getState()._pushInboxRaw([
          {
            id: uid('inbox'),
            title: `${button.icon} ${button.name}: ${ent.name}`,
            description: button.message || `Botão acionado em ${ent.name}.`,
            targetRoute: { page: 'entity', id: ent.id },
            read: false,
            createdAt: now,
          },
        ]);
        return;
      }

      return false;
    });
  },

  toggleRelationLink: (entityId, fieldId, targetEntityId) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      const s = get();
      const entity = s.entities.find((e) => e.id === entityId);
      if (!entity) return false;
      const db = s.databases.find((d) => d.id === entity.databaseId);
      const field = db?.fields.find((f) => f.id === fieldId);
      if (!field || field.type !== 'relation') return false;

      const currentLinks = Array.isArray(entity.values[fieldId])
        ? (entity.values[fieldId] as string[])
        : [];
      const exists = currentLinks.includes(targetEntityId);
      const nextLinks = exists
        ? currentLinks.filter((id) => id !== targetEntityId)
        : [...currentLinks, targetEntityId];

      set({
        entities: s.entities.map((e) => {
          if (e.id === entityId) {
            return { ...e, values: { ...e.values, [fieldId]: nextLinks }, updatedAt: now };
          }
          if (e.id === targetEntityId && field.reverseFieldId) {
            const revLinks = Array.isArray(e.values[field.reverseFieldId])
              ? (e.values[field.reverseFieldId] as string[])
              : [];
            const nextRev = exists
              ? revLinks.filter((id) => id !== entityId)
              : revLinks.includes(entityId)
                ? revLinks
                : [...revLinks, entityId];
            return {
              ...e,
              values: { ...e.values, [field.reverseFieldId]: nextRev },
              updatedAt: now,
            };
          }
          return e;
        }),
      });
    });
  },

  deleteEntity: (id) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      const s = get();
      const removedIds = new Set([id]);
      const marked = s.entities.map((e) => (e.id === id ? { ...e, deletedAt: now } : e));
      const cleaned = stripRelationRefsFromEntities(s.databases, marked, removedIds);
      set({ entities: cleaned });
      const knowledge = useKnowledgeStore.getState();
      knowledge._cleanupWhiteboardsForEntitiesRaw(removedIds);
      knowledge._removeFavoritesRaw((f) => f.kind === 'entity' && f.id === id);
    });
  },

  restoreEntity: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        entities: s.entities.map((e) => (e.id === id ? { ...e, deletedAt: undefined } : e)),
      }));
    });
  },

  purgeEntity: (id) => {
    commitWorkspaceMutation(() => {
      const s = get();
      const removedIds = new Set([id]);
      const remaining = s.entities.filter((e) => e.id !== id);
      const cleaned = stripRelationRefsFromEntities(s.databases, remaining, removedIds);
      set({ entities: cleaned });
      const knowledge = useKnowledgeStore.getState();
      knowledge._cleanupWhiteboardsForEntitiesRaw(removedIds);
      knowledge._removeFavoritesRaw((f) => f.kind === 'entity' && f.id === id);
    });
  },

  emptyTrash: () => {
    commitWorkspaceMutation(() => {
      const s = get();
      const purgedEntityIds = new Set(
        s.entities.filter((e) => Boolean(e.deletedAt)).map((e) => e.id)
      );
      const remaining = s.entities.filter((e) => !e.deletedAt);
      const cleaned = stripRelationRefsFromEntities(s.databases, remaining, purgedEntityIds);
      set({ entities: cleaned });
      const knowledge = useKnowledgeStore.getState();
      knowledge._cleanupWhiteboardsForEntitiesRaw(purgedEntityIds);
      knowledge._purgeDeletedDocumentsRaw();
    });
  },

  importCsvIntoDatabase: (databaseId, csvText) => {
    const parsed = parseCsv(csvText);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) return 0;

    const s = get();
    const db = s.databases.find((d) => d.id === databaseId);
    if (!db) return 0;

    const now = new Date().toISOString();
    const nameColIdx = Math.max(
      0,
      parsed.headers.findIndex((h) =>
        ['name', 'nome', 'title', 'titulo', 'título'].includes(h.toLowerCase())
      )
    );

    const existingFields = [...db.fields];
    const colToFieldId: Record<number, string> = {};

    parsed.headers.forEach((header, idx) => {
      if (idx === nameColIdx || !header.trim()) return;
      const match = existingFields.find((f) => f.name.toLowerCase() === header.toLowerCase());
      if (match) {
        colToFieldId[idx] = match.id;
      } else {
        const sample = parsed.rows.map((r) => r[idx]).find((v) => v && v.trim() !== '') ?? '';
        const isDate = /^\d{4}-\d{2}-\d{2}$/.test(sample);
        const isNum = sample !== '' && !Number.isNaN(Number(sample));
        const isBool = ['true', 'false', 'sim', 'não', 'nao'].includes(sample.toLowerCase());
        const newField: FieldDefinition = {
          id: uid('f'),
          name: header.trim(),
          type: isDate ? 'date' : isBool ? 'checkbox' : isNum ? 'number' : 'text',
        };
        existingFields.push(newField);
        colToFieldId[idx] = newField.id;
      }
    });

    const newEntities: Entity[] = parsed.rows.map((row) => {
      const values: Record<string, FieldValue> = {};
      for (const [colIdxStr, fieldId] of Object.entries(colToFieldId)) {
        const colIdx = Number(colIdxStr);
        const raw = row[colIdx] ?? '';
        const field = existingFields.find((f) => f.id === fieldId);
        if (!field || raw === '') continue;
        if (field.type === 'number') {
          const n = Number(raw.replace(',', '.'));
          values[fieldId] = Number.isNaN(n) ? null : n;
        } else if (field.type === 'checkbox') {
          values[fieldId] = ['true', '1', 'sim', 'yes'].includes(raw.toLowerCase());
        } else if (field.type === 'select') {
          const opt = field.options?.find((o) => o.label.toLowerCase() === raw.toLowerCase());
          if (opt) values[fieldId] = opt.id;
        } else {
          values[fieldId] = raw;
        }
      }
      const itemName = row[nameColIdx]?.trim() || 'Imported Item';
      return {
        id: uid('ent'),
        databaseId,
        name: itemName,
        icon: (db.icon && db.icon !== 'database' ? db.icon : null) || pickDefaultIcon('entity', itemName),
        values,
        content: '<p></p>',
        createdAt: now,
        updatedAt: now,
      };
    });

    commitWorkspaceMutation(() => {
      set((cur) => ({
        databases: cur.databases.map((d) =>
          d.id === databaseId ? { ...d, fields: existingFields } : d
        ),
        entities: [...cur.entities, ...newEntities],
      }));
      useKnowledgeStore.getState()._pushInboxRaw([
        {
          id: uid('inbox'),
          title: `CSV importado em ${db.name}`,
          description: `${newEntities.length} registros importados com sucesso.`,
          targetRoute: { page: 'database', id: db.id, tab: 'fields' },
          read: false,
          createdAt: now,
        },
      ]);
    });

    return newEntities.length;
  },

  createView: (spaceId, databaseId, name, type, groupByFieldId) => {
    const cleanName = name.trim() || 'New View';
    const view: DatabaseView = {
      id: uid('view'),
      spaceId,
      databaseId,
      name: cleanName,
      icon: pickDefaultIcon('view', cleanName, type),
      type,
      groupByFieldId,
      createdAt: new Date().toISOString(),
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ views: [...s.views, view] }));
    });
    useNavigationStore.getState().setRoute({ page: 'view', id: view.id });
    return view;
  },

  updateView: (id, patch) => {
    const now = new Date().toISOString();
    commitWorkspaceMutation(() => {
      set((s) => ({
        views: s.views.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: now } : v)),
      }));
    });
  },

  moveViewToSpace: (viewId, targetSpaceId) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        views: s.views.map((v) => (v.id === viewId ? { ...v, spaceId: targetSpaceId } : v)),
      }));
    });
  },

  duplicateView: (viewId) => {
    const orig = get().views.find((v) => v.id === viewId);
    if (!orig) return null;
    const copy: DatabaseView = {
      ...orig,
      id: uid('view'),
      name: `${orig.name} (copy)`,
      createdAt: new Date().toISOString(),
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ views: [...s.views, copy] }));
    });
    useNavigationStore.getState().setRoute({ page: 'view', id: copy.id });
    return copy;
  },

  deleteView: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({ views: s.views.filter((v) => v.id !== id) }));
      useKnowledgeStore
        .getState()
        ._removeFavoritesRaw((f) => f.kind === 'view' && f.id === id);
    });
    useNavigationStore.getState().setRoute({ page: 'home' });
  },

  createInvestigationCase: (title, code) => {
    const now = new Date().toISOString();
    const newCase: InvestigationCase = {
      id: uid('inv'),
      title: title.trim() || 'Novo Caso Investigativo',
      code: code?.trim() || `CASO-${String(get().investigations.length + 1).padStart(3, '0')}`,
      status: 'Em andamento',
      summary: '',
      nodes: [],
      edges: [],
      timeline: [],
      evidences: [],
      hypotheses: [
        { id: uid('hyp'), title: 'H1 — Hipótese Principal' },
        { id: uid('hyp'), title: 'H2 — Hipótese Alternativa' },
      ],
      achMatrix: {},
      createdAt: now,
      updatedAt: now,
    };
    commitWorkspaceMutation(() => {
      set((s) => ({ investigations: [newCase, ...s.investigations] }));
    });
    return newCase;
  },

  updateInvestigationCase: (id, patch) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        investigations: s.investigations.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
        ),
      }));
    });
  },

  deleteInvestigationCase: (id) => {
    commitWorkspaceMutation(() => {
      set((s) => ({
        investigations: s.investigations.filter((c) => c.id !== id),
      }));
    });
  },
}));
