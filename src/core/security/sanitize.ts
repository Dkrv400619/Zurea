import DOMPurify from 'dompurify';

const ALLOWED_IFRAME_PROTOCOLS = new Set(['https:', 'http:']);

export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';
  return DOMPurify.sanitize(dirtyHtml, {
    USE_PROFILES: { html: true },
    ADD_ATTR: [
      'data-callout',
      'data-variant',
      'data-icon',
      'data-column',
      'data-columns',
      'data-equation',
      'data-toggle-block',
      'data-toggle-summary',
      'data-toggle-content',
      'data-page-card',
      'data-fallback-title',
      'data-card-style',
      'data-database-chart',
      'data-database-id',
      'data-chart-type',
      'data-group-by',
      'data-metric',
      'data-value-property',
      'data-target-value',
      'data-title',
      'data-open',
      'data-collapsed',
      'data-comment-id',
      'data-wiki-link',
      'data-target-id',
      'data-target-type',
      'data-label',
      'data-fallback-label',
      'data-alias',
      'data-type',
      'data-checked',
      'target',
      'rel',
      'style',
    ],
    FORBID_TAGS: ['script', 'object', 'embed', 'form', 'input', 'textarea', 'select'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
  });
}

export function sanitizeSvg(dirtySvg: string): string {
  if (!dirtySvg) return '';
  return DOMPurify.sanitize(dirtySvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick'],
  });
}

export function isSafeEmbedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!ALLOWED_IFRAME_PROTOCOLS.has(parsed.protocol)) return false;
    // Disallow javascript: or data: sneaky URLs
    if (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
