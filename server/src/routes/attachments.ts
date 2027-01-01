import express, { Router, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db, getDynamicServerSettings } from '../db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const attachmentsRouter = Router();

attachmentsRouter.use(requireAuth);

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const ALLOWED_MIME_EXACT = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a',
  'video/mp4',
  'video/webm',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
]);

function normalizeMimeType(raw: string | undefined): string {
  if (!raw) return '';
  return raw.split(';')[0].trim().toLowerCase();
}

function isAllowedMimeType(mime: string): boolean {
  return ALLOWED_MIME_EXACT.has(mime);
}

/**
 * Verifies binary magic bytes for common image/PDF formats to prevent MIME spoofing
 * (e.g., disguising HTML/script payloads as image/png or application/pdf).
 */
function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (mime === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    return (
      buf.length >= 6 &&
      buf.subarray(0, 4).toString('ascii') === 'GIF8' &&
      (buf[4] === 0x37 || buf[4] === 0x39) &&
      buf[5] === 0x61
    );
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mime === 'image/avif') {
    if (buf.length < 12) return false;
    const ftyp = buf.subarray(4, 8).toString('ascii');
    const brand = buf.subarray(8, 12).toString('ascii');
    return ftyp === 'ftyp' && (brand === 'avif' || brand === 'avis' || brand === 'mif1');
  }
  if (mime === 'video/mp4' || mime === 'audio/mp4' || mime === 'audio/m4a' || mime === 'audio/x-m4a') {
    return buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (mime === 'video/webm' || mime === 'audio/webm') {
    // EBML header: 1A 45 DF A3
    return (
      buf.length >= 4 &&
      buf[0] === 0x1a &&
      buf[1] === 0x45 &&
      buf[2] === 0xdf &&
      buf[3] === 0xa3
    );
  }
  if (mime === 'audio/mpeg' || mime === 'audio/mp3') {
    if (buf.length < 3) return false;
    const isId3 = buf.subarray(0, 3).toString('ascii') === 'ID3';
    const isFrameSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    return isId3 || isFrameSync;
  }
  if (mime === 'audio/aac') {
    if (buf.length < 2) return false;
    // ADTS syncword 0xFFFx or ftyp M4A container
    const isAdts = buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0;
    const isFtyp = buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    return isAdts || isFtyp;
  }
  if (mime === 'audio/wav') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WAVE'
    );
  }
  if (mime === 'audio/ogg') {
    return buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS';
  }
  if (mime === 'application/json') {
    const head = buf.subarray(0, 64).toString('utf8').trimStart();
    return head.startsWith('{') || head.startsWith('[') || head.startsWith('"');
  }
  return true;
}

function shouldForceAttachmentDisposition(mime: string): boolean {
  const norm = normalizeMimeType(mime);
  return norm.startsWith('text/') || norm === 'application/json';
}

function sanitizeFileName(raw: string | undefined): string {
  const base = path.basename(String(raw || 'anexo')).replace(/[\r\n"\\/:*?<>|]/g, '_').trim();
  return (base || 'anexo').slice(0, 180);
}

function validateId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

interface AttachmentRow {
  id: string;
  user_id: string;
  sha256: string;
  mime_type: string;
  size_bytes: number;
  original_name: string;
  storage_path: string;
  created_at: string;
}

attachmentsRouter.head('/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  if (!validateId(id)) {
    res.status(400).end();
    return;
  }
  const row = db
    .prepare('SELECT id, mime_type, size_bytes, sha256 FROM attachments WHERE id = ? AND user_id = ?')
    .get(id, req.auth!.userId) as
    | { id: string; mime_type: string; size_bytes: number; sha256: string }
    | undefined;

  if (!row) {
    res.status(404).end();
    return;
  }

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('Content-Length', String(row.size_bytes));
  res.setHeader('ETag', `"${row.sha256}"`);
  res.status(200).end();
});

attachmentsRouter.get('/:id/meta', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  if (!validateId(id)) {
    res.status(400).json({ error: 'ID de anexo inválido.' });
    return;
  }
  const row = db
    .prepare(
      'SELECT id, sha256, mime_type, size_bytes, original_name, created_at FROM attachments WHERE id = ? AND user_id = ?'
    )
    .get(id, req.auth!.userId) as
    | {
        id: string;
        sha256: string;
        mime_type: string;
        size_bytes: number;
        original_name: string;
        created_at: string;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Anexo não encontrado.' });
    return;
  }

  res.json({
    id: row.id,
    sha256: row.sha256,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    originalName: row.original_name,
    createdAt: row.created_at,
  });
});

attachmentsRouter.post(
  '/:id',
  express.raw({ type: '*/*', limit: '25mb' }),
  (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!validateId(id)) {
      res.status(400).json({ error: 'ID de anexo inválido.' });
      return;
    }

    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Corpo binário do anexo ausente ou vazio.' });
      return;
    }

    if (body.length > config.maxAttachmentBytes) {
      res.status(413).json({ error: 'Arquivo excede o limite máximo permitido.' });
      return;
    }

    // Enforce optional per-user storage quota configured by server admin
    const { maxStorageMbPerUser } = getDynamicServerSettings();
    if (maxStorageMbPerUser > 0) {
      const usageRow = db
        .prepare('SELECT COALESCE(SUM(size_bytes), 0) as total FROM attachments WHERE user_id = ?')
        .get(req.auth!.userId) as { total: number } | undefined;
      const usedBytes = Number(usageRow?.total ?? 0);
      const quotaBytes = maxStorageMbPerUser * 1024 * 1024;
      if (usedBytes + body.length > quotaBytes) {
        res.status(413).json({
          error: `Limite de armazenamento por usuário atingido (${maxStorageMbPerUser} MB).`,
        });
        return;
      }
    }

    const mimeType = normalizeMimeType(req.headers['content-type']);
    if (!isAllowedMimeType(mimeType)) {
      res.status(415).json({ error: `Tipo de arquivo não suportado (${mimeType || 'desconhecido'}).` });
      return;
    }

    if (!matchesMagicBytes(body, mimeType)) {
      res.status(415).json({
        error: `Conteúdo binário incompatível com o tipo declarado (${mimeType}).`,
      });
      return;
    }

    const computedSha = crypto.createHash('sha256').update(body).digest('hex');
    const claimedSha = String(req.headers['x-attachment-sha256'] || '')
      .trim()
      .toLowerCase();
    if (claimedSha && /^[a-f0-9]{64}$/.test(claimedSha) && claimedSha !== computedSha) {
      res.status(400).json({ error: 'Integridade SHA-256 inválida para o anexo enviado.' });
      return;
    }

    const rawNameHeader = req.headers['x-attachment-name'];
    let decodedName = 'anexo';
    if (typeof rawNameHeader === 'string' && rawNameHeader.trim()) {
      try {
        decodedName = decodeURIComponent(rawNameHeader.trim());
      } catch {
        decodedName = rawNameHeader.trim();
      }
    }
    const originalName = sanitizeFileName(decodedName);

    // Ensure attachments directory exists and deduplicate storage by sha256
    if (!fs.existsSync(config.attachmentsDir)) {
      fs.mkdirSync(config.attachmentsDir, { recursive: true });
    }
    const baseDir = path.resolve(config.attachmentsDir);
    const storagePath = path.resolve(baseDir, computedSha);
    if (!storagePath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: 'Caminho de armazenamento inválido.' });
      return;
    }

    if (!fs.existsSync(storagePath)) {
      fs.writeFileSync(storagePath, body);
    }

    const now = new Date().toISOString();
    const userId = req.auth!.userId;

    const existing = db
      .prepare('SELECT id, user_id FROM attachments WHERE id = ?')
      .get(id) as { id: string; user_id: string } | undefined;

    if (existing && existing.user_id !== userId) {
      res.status(403).json({ error: 'Sem permissão para sobrescrever este anexo.' });
      return;
    }

    if (existing) {
      db.prepare(
        `UPDATE attachments
         SET sha256 = ?, mime_type = ?, size_bytes = ?, original_name = ?, storage_path = ?
         WHERE id = ? AND user_id = ?`
      ).run(computedSha, mimeType, body.length, originalName, storagePath, id, userId);
    } else {
      db.prepare(
        `INSERT INTO attachments (id, user_id, sha256, mime_type, size_bytes, original_name, storage_path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, userId, computedSha, mimeType, body.length, originalName, storagePath, now);
    }

    res.status(201).json({
      id,
      sha256: computedSha,
      mimeType,
      sizeBytes: body.length,
      originalName,
      createdAt: now,
    });
  }
);

attachmentsRouter.get('/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  if (!validateId(id)) {
    res.status(400).json({ error: 'ID de anexo inválido.' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM attachments WHERE id = ? AND user_id = ?')
    .get(id, req.auth!.userId) as AttachmentRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Anexo não encontrado.' });
    return;
  }

  const baseDir = path.resolve(config.attachmentsDir);
  const resolvedPath = path.resolve(row.storage_path);
  if (!resolvedPath.startsWith(baseDir + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Arquivo do anexo indisponível no servidor.' });
    return;
  }

  const safeName = sanitizeFileName(row.original_name);
  const encodedName = encodeURIComponent(safeName);

  const disposition = shouldForceAttachmentDisposition(row.mime_type) ? 'attachment' : 'inline';

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('Content-Length', String(row.size_bytes));
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodedName}`
  );
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('ETag', `"${row.sha256}"`);

  const stream = fs.createReadStream(resolvedPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erro ao ler o arquivo do anexo.' });
    } else {
      res.end();
    }
  });
  stream.pipe(res);
});
