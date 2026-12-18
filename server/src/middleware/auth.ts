import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db.js';

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'disabled';

export interface AuthUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthUserPayload;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticação ausente.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, config.jwtAccessSecret) as {
      userId?: string;
      email?: string;
    };
    if (!decoded || typeof decoded.userId !== 'string') {
      res.status(401).json({ error: 'Token inválido.' });
      return;
    }

    const row = db
      .prepare('SELECT id, email, role, status FROM users WHERE id = ?')
      .get(decoded.userId) as
      | { id: string; email: string; role: string; status: string }
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Sessão inválida ou usuário removido.' });
      return;
    }

    if (row.status !== 'active') {
      res.status(403).json({
        error: 'Sua conta foi desativada pelo administrador deste servidor.',
      });
      return;
    }

    req.auth = {
      userId: row.id,
      email: row.email,
      role: row.role === 'admin' ? 'admin' : 'user',
      status: 'active',
    };
    next();
  } catch {
    res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    if (!req.auth || req.auth.role !== 'admin' || req.auth.status !== 'active') {
      res.status(403).json({
        error: 'Acesso restrito ao administrador (Master) do servidor.',
      });
      return;
    }
    next();
  });
}
