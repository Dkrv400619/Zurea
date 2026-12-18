import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MOBILE_NAV_ITEMS,
  MOBILE_NAV_MAX_ITEMS,
  MOBILE_NAV_MIN_ITEMS,
  MobileNavActionId,
  sanitizeMobileNavConfig,
} from './mobileNavConfig';

describe('sanitizeMobileNavConfig', () => {
  it('returns default 5-item config when input is undefined, null, or empty', () => {
    const fromUndefined = sanitizeMobileNavConfig(undefined);
    expect(fromUndefined.items).toEqual(DEFAULT_MOBILE_NAV_ITEMS);
    expect(fromUndefined.showLabels).toBe(true);

    const fromNull = sanitizeMobileNavConfig(null);
    expect(fromNull.items).toEqual(DEFAULT_MOBILE_NAV_ITEMS);

    const fromEmpty = sanitizeMobileNavConfig({ items: [], showLabels: false });
    expect(fromEmpty.items).toEqual(DEFAULT_MOBILE_NAV_ITEMS);
    expect(fromEmpty.showLabels).toBe(false);
  });

  it('removes unknown/invalid IDs and duplicates while preserving chosen order', () => {
    const result = sanitizeMobileNavConfig({
      items: [
        'graph',
        'unknown-action' as MobileNavActionId,
        'vault',
        'graph',
        '' as MobileNavActionId,
        'recent',
        'vault',
      ],
      showLabels: true,
      updatedAt: 1700000000000,
    });

    expect(result.items).toEqual(['graph', 'vault', 'recent']);
    expect(result.updatedAt).toBe(1700000000000);
  });

  it('enforces minimum of 3 items by completing from defaults without duplicating', () => {
    const oneItem = sanitizeMobileNavConfig({ items: ['vault'] });
    expect(oneItem.items).toHaveLength(MOBILE_NAV_MIN_ITEMS);
    expect(oneItem.items).toEqual(['vault', 'home', 'spaces']);

    const twoItems = sanitizeMobileNavConfig({ items: ['home', 'focus'] });
    expect(twoItems.items).toHaveLength(MOBILE_NAV_MIN_ITEMS);
    expect(twoItems.items).toEqual(['home', 'focus', 'spaces']);
  });

  it('enforces maximum of 5 items preserving the first 5 unique valid actions', () => {
    const tooMany = sanitizeMobileNavConfig({
      items: ['recent', 'databases', 'graph', 'vault', 'focus', 'home', 'settings'],
    });

    expect(tooMany.items).toHaveLength(MOBILE_NAV_MAX_ITEMS);
    expect(tooMany.items).toEqual(['recent', 'databases', 'graph', 'vault', 'focus']);
  });
});
