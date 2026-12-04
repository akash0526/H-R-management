import { Request, Response, NextFunction } from 'express';
import { supabase } from './supabase';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
}

export function isConfiguredAdmin(userId?: string): boolean {
  const adminId = process.env.ADMIN_USER_ID?.trim();
  return Boolean(adminId && userId && userId === adminId);
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  req.userId = data.user.id;
  req.userEmail = data.user.email;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!isConfiguredAdmin(req.userId)) {
    res.status(403).json({ error: 'Forbidden: Admin access required.' });
    return;
  }
  next();
}
