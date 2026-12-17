import { describe, expect, it } from 'vitest';
import { AnyWorkspaceState, mergeWorkspaceStates } from './mergeWorkspace.js';

describe('mergeWorkspaceStates', () => {
  it('applies LWW by updatedAt (newer client wins over server, newer server wins over client)', () => {
    const server: AnyWorkspaceState = {
      documents: [
        {
          id: 'doc-1',
          title: 'Server Old',
          content: '<p>old</p>',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-02T10:00:00.000Z',
        },
        {
          id: 'doc-2',
          title: 'Server Newer',
          content: '<p>newer on server</p>',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-05T10:00:00.000Z',
        },
      ],
    };

    const client: AnyWorkspaceState = {
      documents: [
        {
          id: 'doc-1',
          title: 'Client Newer',
          content: '<p>updated on client</p>',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-03T10:00:00.000Z',
        },
        {
          id: 'doc-2',
          title: 'Client Stale',
          content: '<p>stale</p>',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-02T10:00:00.000Z',
        },
      ],
    };

    const merged = mergeWorkspaceStates(server, client);
    const d1 = merged.documents?.find((d) => d.id === 'doc-1');
    const d2 = merged.documents?.find((d) => d.id === 'doc-2');

    expect(d1?.title).toBe('Client Newer');
    expect(d2?.title).toBe('Server Newer');
  });

  it('prevents stale payloads from resurrecting deleted items with newer deletedAt tombstones', () => {
    const server: AnyWorkspaceState = {
      documents: [
        {
          id: 'doc-del',
          title: 'Deleted Note',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-02T10:00:00.000Z',
          deletedAt: '2026-01-06T12:00:00.000Z',
        },
      ],
    };

    const staleClient: AnyWorkspaceState = {
      documents: [
        {
          id: 'doc-del',
          title: 'Deleted Note',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-04T12:00:00.000Z',
        },
      ],
    };

    const merged = mergeWorkspaceStates(server, staleClient);
    const doc = merged.documents?.find((d) => d.id === 'doc-del');
    expect(doc?.deletedAt).toBe('2026-01-06T12:00:00.000Z');
  });

  it('merges settings.homeConfig, appearance, views (calendar/timeline) and Vault encrypted docs safely', () => {
    const server: AnyWorkspaceState = {
      theme: 'graphite',
      settings: {
        appearance: { theme: 'graphite', accentColor: 'indigo', fontFamily: 'sans' },
        homeConfig: {
          showChartsWidget: true,
          charts: [{ id: 'c1', databaseId: 'db-1', chartType: 'bar', groupByPropertyId: 'none', metric: 'count' }],
        },
        vaultConfig: { enabled: true, kdfSalt: 'salt123', iterations: 310000 },
      },
      views: [
        {
          id: 'v-cal',
          type: 'calendar',
          calendarConfig: { datePropertyId: 'f-date', mode: 'month' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      documents: [
        {
          id: 'doc-vault',
          spaceId: 'sp-secret',
          isLocked: true,
          title: '',
          content: '',
          encryptedPayload: { iv: 'iv-old', ciphertext: 'ct-old' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    };

    const client: AnyWorkspaceState = {
      theme: 'amoled',
      settings: {
        appearance: { theme: 'amoled', accentColor: 'emerald' },
        homeConfig: {
          charts: [
            { id: 'c1', databaseId: 'db-1', chartType: 'donut', groupByPropertyId: 'f-status', metric: 'count' },
          ],
        },
      },
      views: [
        {
          id: 'v-cal',
          type: 'calendar',
          calendarConfig: { datePropertyId: 'f-date', mode: 'week' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-05T00:00:00.000Z',
        },
        {
          id: 'v-tl',
          type: 'timeline',
          timelineConfig: { startDatePropertyId: 'f-start', zoom: 'week' },
          createdAt: '2026-01-05T00:00:00.000Z',
          updatedAt: '2026-01-05T00:00:00.000Z',
        },
      ],
      documents: [
        {
          id: 'doc-vault',
          spaceId: 'sp-secret',
          isLocked: true,
          title: '',
          content: '',
          encryptedPayload: { iv: 'iv-new', ciphertext: 'ct-new' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-06T00:00:00.000Z',
        },
      ],
    };

    const merged = mergeWorkspaceStates(server, client);
    expect(merged.theme).toBe('amoled');
    const settings = merged.settings as Record<string, Record<string, unknown>>;
    expect(settings.appearance.fontFamily).toBe('sans');
    expect(settings.appearance.accentColor).toBe('emerald');
    expect(settings.homeConfig.showChartsWidget).toBe(true);
    expect(Array.isArray(settings.homeConfig.charts)).toBe(true);
    expect(settings.vaultConfig.enabled).toBe(true);

    const calView = merged.views?.find((v) => v.id === 'v-cal') as Record<string, unknown>;
    expect((calView.calendarConfig as Record<string, unknown>).mode).toBe('week');
    expect(merged.views?.some((v) => v.id === 'v-tl')).toBe(true);

    const vaultDoc = merged.documents?.find((d) => d.id === 'doc-vault') as Record<string, unknown>;
    expect(vaultDoc.isLocked).toBe(true);
    expect((vaultDoc.encryptedPayload as Record<string, unknown>).ciphertext).toBe('ct-new');
  });

  it('excludes ephemeral tutorial sandbox items from remote merged state', () => {
    const merged = mergeWorkspaceStates(
      {
        spaces: [{ id: 'space-tutoriais', name: 'Tutoriais', isTutorial: true }],
        documents: [{ id: 'doc-tutorial-01', title: 'Tutorial', isTutorial: true }],
      },
      {
        spaces: [{ id: 'sp-user', name: 'Pessoal' }],
        documents: [
          { id: 'doc-tutorial-12', title: 'Cofre', isTutorial: true },
          { id: 'doc-real', title: 'Nota Real' },
        ],
      }
    );

    expect(merged.spaces?.map((s) => s.id)).toEqual(['sp-user']);
    expect(merged.documents?.map((d) => d.id)).toEqual(['doc-real']);
  });
});
