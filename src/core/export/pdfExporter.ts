import { detectPlatformRuntime } from '../platform/runtime';
import { sanitizeFileName } from './markdownSerializer';
import { sanitizeHtml } from '../security/sanitize';

export interface PdfExportOptions {
  title: string;
  icon?: string;
  htmlContent: string;
  subtitle?: string;
  coverUrl?: string;
  includeCover?: boolean;
  includeMeta?: boolean;
  expandToggles?: boolean;
  margin?: 'normal' | 'compact';
  fontFamilyStack?: string;
}

export interface PdfExportResult {
  mode: 'print-iframe' | 'pdf-share' | 'pdf-download';
  fileName: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSafeCoverCssValue(val: string): boolean {
  if (/^#[0-9a-fA-F]{3,8}$/.test(val.trim())) return true;
  if (/^linear-gradient\([a-zA-Z0-9#%,.\s()-]+\)$/.test(val.trim())) return true;
  return false;
}

function isSafeCoverImageSrc(val: string): boolean {
  const trimmed = val.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

/**
 * Builds a clean, standalone A4 editorial HTML document for reliable multipage PDF printing.
 * Completely avoids SPA flex/overflow clipping on mobile and desktop browsers.
 */
export function buildEditorialPrintHtml(opts: PdfExportOptions): string {
  const safeTitle = escapeHtml(opts.title || 'Sem título');
  const iconPrefix = opts.icon ? `${escapeHtml(opts.icon)} ` : '';
  const marginCss = opts.margin === 'compact' ? '12mm 14mm' : '18mm 20mm';
  const fontSizeCss = opts.margin === 'compact' ? '13.5px' : '15px';
  const fontStack =
    opts.fontFamilyStack || "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  const coverHtml =
    opts.includeCover !== false && opts.coverUrl
      ? isSafeCoverCssValue(opts.coverUrl)
        ? `<div class="cover-banner" style="background:${escapeHtml(opts.coverUrl.trim())}"></div>`
        : isSafeCoverImageSrc(opts.coverUrl)
          ? `<div class="cover-banner"><img src="${escapeHtml(opts.coverUrl.trim())}" alt="" /></div>`
          : ''
      : '';

  const metaHtml =
    opts.includeMeta !== false && opts.subtitle
      ? `<div class="doc-meta">${escapeHtml(opts.subtitle)}</div>`
      : '';

  // Ensure collapsed toggles & folded headings expand cleanly when requested
  const expandCss =
    opts.expandToggles !== false
      ? `
        .zurea-toggle-block[data-open='false'] .zurea-toggle-content,
        .zurea-folded-hidden { display: block !important; }
      `
      : `
        .zurea-toggle-block[data-open='false'] .zurea-toggle-content { display: none !important; }
      `;

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4; margin: ${marginCss}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #141619;
      font-family: ${fontStack};
      font-size: ${fontSizeCss};
      line-height: 1.65;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-wrap { max-width: 100%; margin: 0 auto; }
    .cover-banner {
      width: 100%;
      height: 150px;
      border-radius: 10px;
      overflow: hidden;
      margin-bottom: 18px;
      break-inside: avoid;
    }
    .cover-banner img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .doc-title {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.2;
      margin: 0 0 8px 0;
      letter-spacing: -0.025em;
      color: #111318;
    }
    .doc-meta {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
    }
    h1 {
      font-size: 1.65em;
      font-weight: 800;
      margin: 1.25em 0 0.45em;
      padding-bottom: 0.2em;
      border-bottom: 1px solid #e2e8f0;
      break-after: avoid;
    }
    h2 {
      font-size: 1.32em;
      font-weight: 700;
      margin: 1.1em 0 0.4em;
      padding-left: 0.5em;
      border-left: 3px solid #6366f1;
      break-after: avoid;
    }
    h3 {
      font-size: 1.12em;
      font-weight: 650;
      margin: 0.9em 0 0.35em;
      break-after: avoid;
    }
    h4 {
      font-size: 0.95em;
      font-weight: 650;
      text-transform: uppercase;
      color: #475569;
      margin: 0.8em 0 0.3em;
      break-after: avoid;
    }
    p { margin: 0.55em 0; }
    ul, ol { margin: 0.5em 0; padding-left: 1.5em; }
    li { margin: 0.25em 0; }
    ul[data-type='taskList'] { list-style: none; padding-left: 0.2em; }
    ul[data-type='taskList'] li { display: flex; align-items: flex-start; gap: 8px; }
    blockquote {
      margin: 0.8em 0;
      padding: 0.4em 0.9em;
      border-left: 3px solid #94a3b8;
      color: #475569;
      background: #f8fafc;
      border-radius: 0 6px 6px 0;
      break-inside: avoid;
    }
    .zurea-callout {
      margin: 0.8em 0;
      padding: 10px 14px;
      border-radius: 8px;
      border-left: 3px solid #6366f1;
      background: #f5f7ff;
      break-inside: avoid;
    }
    .zurea-toggle-block {
      margin: 0.6em 0;
      padding: 6px 10px;
      border-left: 2px solid #cbd5e1;
    }
    .zurea-toggle-summary { font-weight: 600; margin-bottom: 4px; }
    mark {
      background: #fef08a;
      color: #141619;
      padding: 0 2px;
      border-radius: 3px;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.88em;
      background: #f1f5f9;
      padding: 1px 5px;
      border-radius: 4px;
    }
    pre {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
      break-inside: avoid;
    }
    pre code { background: transparent; padding: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.9em 0;
      font-size: 0.92em;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 9px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #f1f5f9; font-weight: 600; }
    tr { break-inside: avoid; }
    img { max-width: 100%; height: auto; border-radius: 6px; break-inside: avoid; }
    hr { border: 0; border-top: 1px solid #e2e8f0; margin: 1.2em 0; }
    button, .zurea-heading-toggle-btn { display: none !important; }
    ${expandCss}
  </style>
</head>
<body>
  <div class="page-wrap">
    ${coverHtml}
    <h1 class="doc-title" style="border:none;padding:0;margin-top:0;">${iconPrefix}${safeTitle}</h1>
    ${metaHtml}
    <div class="doc-body">${sanitizeHtml(opts.htmlContent || '<p></p>')}</div>
  </div>
</body>
</html>`;
}

// ==================== PURE TYPESCRIPT MULTIPAGE A4 PDF BUILDER ====================
// Used natively on Android Capacitor (where window.print() is a no-op) or as instant fallback.

interface PdfBlock {
  kind: 'title' | 'meta' | 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'li' | 'code' | 'hr';
  text: string;
}

function parseHtmlToPdfBlocks(title: string, subtitle: string | undefined, html: string): PdfBlock[] {
  const blocks: PdfBlock[] = [{ kind: 'title', text: title || 'Sem título' }];
  if (subtitle) blocks.push({ kind: 'meta', text: subtitle });

  if (typeof DOMParser === 'undefined') {
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (plain) blocks.push({ kind: 'p', text: plain });
    return blocks;
  }

  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const walk = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ kind: tag, text: txt });
      return;
    }
    if (tag === 'hr') {
      blocks.push({ kind: 'hr', text: '' });
      return;
    }
    if (tag === 'pre') {
      const txt = (el.textContent || '').replace(/\r\n/g, '\n').trim();
      if (txt) blocks.push({ kind: 'code', text: txt });
      return;
    }
    if (tag === 'li') {
      const isTask = el.getAttribute('data-type') === 'taskItem';
      const checked = el.getAttribute('data-checked') === 'true';
      const prefix = isTask ? (checked ? '[x] ' : '[ ] ') : '• ';
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ kind: 'li', text: `${prefix}${txt}` });
      return;
    }
    if (tag === 'p' || tag === 'blockquote') {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ kind: 'p', text: txt });
      return;
    }
    if (tag === 'tr') {
      const cells = Array.from(el.querySelectorAll('th, td')).map((c) =>
        (c.textContent || '').replace(/\s+/g, ' ').trim()
      );
      if (cells.some(Boolean)) {
        blocks.push({ kind: 'p', text: cells.join('  |  ') });
      }
      return;
    }
    for (const child of Array.from(el.children)) {
      walk(child);
    }
  };

  for (const child of Array.from(doc.body.children)) {
    walk(child);
  }
  if (blocks.length <= 2) {
    const plain = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    if (plain) blocks.push({ kind: 'p', text: plain });
  }
  return blocks;
}

/** Encodes a string into PDF WinAnsi (CP1252) octal/escaped literal supporting all Portuguese accents. */
function encodePdfText(input: string): string {
  const CP1252_EXTRA: Record<number, number> = {
    0x2013: 0x96, // –
    0x2014: 0x97, // —
    0x2018: 0x91, // ‘
    0x2019: 0x92, // ’
    0x201c: 0x93, // “
    0x201d: 0x94, // ”
    0x2022: 0x95, // •
    0x2026: 0x85, // …
    0x20ac: 0x80, // €
  };
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 0x5c) {
      out += '\\\\';
    } else if (code === 0x28) {
      out += '\\(';
    } else if (code === 0x29) {
      out += '\\)';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += input[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, '0')}`;
    } else if (CP1252_EXTRA[code] !== undefined) {
      out += `\\${CP1252_EXTRA[code].toString(8).padStart(3, '0')}`;
    } else if (code >= 0xd800 && code <= 0xdfff) {
      // skip emojis / surrogate pairs cleanly in Helvetica fallback
    } else {
      out += ' ';
    }
  }
  return out;
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function buildNativePdfBlob(opts: PdfExportOptions): Blob {
  const PAGE_W = 595.28; // A4 width in pt
  const PAGE_H = 841.89; // A4 height in pt
  const MARGIN_X = opts.margin === 'compact' ? 42 : 54;
  const MARGIN_TOP = opts.margin === 'compact' ? 46 : 56;
  const MARGIN_BOTTOM = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const blocks = parseHtmlToPdfBlocks(
    opts.title || 'Sem título',
    opts.includeMeta !== false ? opts.subtitle : undefined,
    opts.htmlContent
  );

  const pages: string[][] = [[]];
  let y = PAGE_H - MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN_BOTTOM) {
      pages.push([]);
      y = PAGE_H - MARGIN_TOP;
    }
  };

  const curPage = () => pages[pages.length - 1];

  for (const block of blocks) {
    if (block.kind === 'hr') {
      ensureSpace(16);
      y -= 6;
      curPage().push(`0.85 0.87 0.90 RG 0.7 w ${MARGIN_X} ${y.toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${y.toFixed(1)} l S`);
      y -= 10;
      continue;
    }

    const styleMap: Record<
      Exclude<PdfBlock['kind'], 'hr'>,
      { font: 'F1' | 'F2' | 'F3'; size: number; lead: number; before: number; after: number; indent: number; gray: number }
    > = {
      title: { font: 'F2', size: 20, lead: 25, before: 0, after: 8, indent: 0, gray: 0.08 },
      meta: { font: 'F1', size: 9.5, lead: 13, before: 0, after: 14, indent: 0, gray: 0.42 },
      h1: { font: 'F2', size: 15.5, lead: 20, before: 14, after: 5, indent: 0, gray: 0.08 },
      h2: { font: 'F2', size: 13, lead: 17, before: 11, after: 4, indent: 0, gray: 0.12 },
      h3: { font: 'F2', size: 11.2, lead: 15, before: 8, after: 3, indent: 0, gray: 0.16 },
      h4: { font: 'F2', size: 10, lead: 14, before: 6, after: 2, indent: 0, gray: 0.32 },
      p: { font: 'F1', size: 10.5, lead: 15, before: 2, after: 5, indent: 0, gray: 0.14 },
      li: { font: 'F1', size: 10.5, lead: 15, before: 1, after: 3, indent: 12, gray: 0.14 },
      code: { font: 'F3', size: 9.2, lead: 13, before: 4, after: 6, indent: 10, gray: 0.18 },
    };

    const st = styleMap[block.kind];
    const avgCharWidth = st.size * (st.font === 'F3' ? 0.6 : 0.52);
    const maxChars = Math.max(24, Math.floor((CONTENT_W - st.indent) / avgCharWidth));
    const lines = wrapTextLines(block.text, maxChars);

    y -= st.before;
    for (const line of lines) {
      ensureSpace(st.lead);
      y -= st.lead;
      const x = MARGIN_X + st.indent;
      curPage().push(
        `BT ${st.gray} g /${st.font} ${st.size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${encodePdfText(line)}) Tj ET`
      );
    }
    if (block.kind === 'h1') {
      curPage().push(
        `0.85 0.87 0.90 RG 0.6 w ${MARGIN_X} ${(y - 3).toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${(y - 3).toFixed(1)} l S`
      );
      y -= 4;
    }
    y -= st.after;
  }

  // Add subtle page footers ("Página X / N")
  const totalPages = pages.length;
  pages.forEach((cmds, idx) => {
    const label = `Zurea  •  Pagina ${idx + 1} de ${totalPages}`;
    cmds.push(
      `BT 0.50 g /F1 8.5 Tf ${MARGIN_X} 26 Td (${encodePdfText(label)}) Tj ET`
    );
  });

  // Assemble valid PDF 1.4 object stream
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');

  const pageObjIds: number[] = [];
  for (const cmds of pages) {
    const stream = cmds.join('\n');
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageObjIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

async function deliverPdfBlob(blob: Blob, fileName: string): Promise<'pdf-share' | 'pdf-download'> {
  // On mobile devices with Web Share Level 2, offer native Share Sheet (WhatsApp, Drive, Salvar em Arquivos)
  try {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ title: fileName.replace(/\.pdf$/i, ''), files: [file] });
      return 'pdf-share';
    }
  } catch (err) {
    // If user cancelled share sheet, don't trigger fallback download
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'pdf-share';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'pdf-download';
}

/**
 * Exports a note cleanly to PDF across ALL platforms:
 * - Android Capacitor APK (where window.print() is a no-op): builds a genuine multipage A4 PDF binary and shares/downloads it.
 * - Web / PWA / Desktop: prints a clean, isolated A4 editorial iframe so all pages render cleanly with the exact note title.
 */
export async function exportNoteToPdf(opts: PdfExportOptions): Promise<PdfExportResult> {
  const baseName = sanitizeFileName(opts.title || 'Sem título', 'Zurea');
  const fileName = `${baseName}.pdf`;
  const runtime = detectPlatformRuntime();

  // Android Capacitor WebView does not implement window.print() -> generate real PDF file directly!
  if (runtime === 'mobile-capacitor' || typeof window.print !== 'function') {
    const blob = buildNativePdfBlob(opts);
    const mode = await deliverPdfBlob(blob, fileName);
    return { mode, fileName };
  }

  // On Web / Desktop / Mobile Browser: print isolated A4 editorial HTML inside a hidden iframe
  const prevTitle = document.title;
  document.title = baseName;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    document.title = prevTitle;
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const iframeWin = iframe.contentWindow;
    if (!iframeDoc || !iframeWin) {
      cleanup();
      const blob = buildNativePdfBlob(opts);
      const mode = await deliverPdfBlob(blob, fileName);
      return { mode, fileName };
    }

    iframeDoc.open();
    iframeDoc.write(buildEditorialPrintHtml(opts));
    iframeDoc.close();

    iframeWin.onafterprint = cleanup;
    // Wait a tick for styles/images inside iframe to lay out, then print
    await new Promise<void>((resolve) => {
      window.setTimeout(() => {
        try {
          iframeWin.focus();
          iframeWin.print();
        } catch {
          // fallback handled below if print throws
        }
        resolve();
      }, 180);
    });

    // Safety cleanup after 60s in case browser doesn't fire afterprint
    window.setTimeout(cleanup, 60_000);
    return { mode: 'print-iframe', fileName };
  } catch {
    cleanup();
    const blob = buildNativePdfBlob(opts);
    const mode = await deliverPdfBlob(blob, fileName);
    return { mode, fileName };
  }
}
