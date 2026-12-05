import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureDemoDataSeeded } from '../db/seed.ts';

export type UserRole = 'ADMIN' | 'HOD' | 'FACULTY';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: string;
  departmentId: number | null;
  designation: string;
  phone: string;
  isActive: boolean;
  canSelfApprove: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
  effectiveRole?: UserRole;
  effectiveDepartmentId?: number | null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;

    await ensureDemoDataSeeded();

    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      decodedToken.name || '',
      decodedToken.picture || ''
    );

    if (!dbUser.isActive) {
      return res.status(403).json({
        error: 'Your account has been deactivated by an administrator. Please contact your college admin.',
      });
    }

    req.dbUser = dbUser;

    // Server-side role resolution: only an authentic ADMIN can preview as HOD or FACULTY
    const rawRole = (dbUser.role || 'FACULTY').toUpperCase();
    const realRole: UserRole =
      rawRole === 'ADMIN' || rawRole === 'HOD' || rawRole === 'FACULTY'
        ? rawRole
        : 'FACULTY';

    let effectiveRole: UserRole = realRole;
    let effectiveDepartmentId: number | null = dbUser.departmentId ?? null;

    if (realRole === 'ADMIN') {
      const viewAsHeader = String(req.headers['x-view-as-role'] || '').toUpperCase();
      if (viewAsHeader === 'HOD' || viewAsHeader === 'FACULTY' || viewAsHeader === 'ADMIN') {
        effectiveRole = viewAsHeader;
      }
      const viewAsDeptHeader = req.headers['x-view-as-dept'];
      if (viewAsDeptHeader && !Number.isNaN(Number(viewAsDeptHeader))) {
        effectiveDepartmentId = Number(viewAsDeptHeader);
      }
    }

    req.effectiveRole = effectiveRole;
    req.effectiveDepartmentId = effectiveDepartmentId;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

export function requireRoles(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole;
    if (!role || !allowed.includes(role)) {
      return res.status(403).json({
        error: 'Forbidden: You do not have permission to perform this action.',
      });
    }
    next();
  };
}
