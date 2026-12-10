import type { Request, Response, NextFunction } from 'express';
import { getSessionUser } from '../db/auth.ts';
import { ensureSchema, hasDatabaseConfig } from '../db/index.ts';
import type { AuthUser } from '../types/tier.ts';

export interface AuthRequest extends Request {
  user?: AuthUser;
  authToken?: string;
}

export const DATABASE_UNCONFIGURED_ERROR =
  'No database is configured on this deployment. Add DATABASE_URL (Vercel Postgres, Neon, or Supabase) in your hosting environment variables and redeploy.';

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!hasDatabaseConfig()) {
    res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty session token.' });
    return;
  }

  try {
    await ensureSchema();
    const user = await getSessionUser(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    req.user = user;
    req.authToken = token;
    next();
  } catch (error) {
    console.error('Error verifying session token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid session.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!hasDatabaseConfig()) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    await ensureSchema();
    const user = await getSessionUser(token);
    if (user) {
      req.user = user;
      req.authToken = token;
    }
  } catch {
    req.user = undefined;
  }
  next();
};
