import { eq, sql, ilike } from 'drizzle-orm';
import { db } from './index.ts';
import { auditLogs, notifications, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName?: string,
  avatarUrl?: string
) {
  try {
    const normalizedEmail = (email || '').trim().toLowerCase();

    // 1. Check if user already exists by Firebase UID
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existingByUid.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail || existingByUid[0].email,
          fullName: existingByUid[0].fullName || fullName || normalizedEmail.split('@')[0] || 'User',
          avatarUrl: avatarUrl || existingByUid[0].avatarUrl,
          lastLoginAt: new Date(),
        })
        .where(eq(users.id, existingByUid[0].id))
        .returning();
      return updated[0];
    }

    // 2. Check if an invited user exists by email (created by Admin/HOD prior to first Google sign-in)
    if (normalizedEmail) {
      const invited = await db
        .select()
        .from(users)
        .where(ilike(users.email, normalizedEmail))
        .limit(1);

      if (invited.length > 0) {
        const claimed = await db
          .update(users)
          .set({
            uid,
            fullName: invited[0].fullName || fullName || normalizedEmail.split('@')[0],
            avatarUrl: avatarUrl || invited[0].avatarUrl,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, invited[0].id))
          .returning();
        return claimed[0];
      }
    }

    // 3. Determine initial role: first real non-invited user or first user when no ADMIN exists becomes ADMIN
    const adminCountResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'ADMIN'));

    const hasAdmin = (adminCountResult[0]?.count ?? 0) > 0;
    const assignedRole = hasAdmin ? 'FACULTY' : 'ADMIN';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: fullName || normalizedEmail.split('@')[0] || 'User',
        avatarUrl: avatarUrl || '',
        role: assignedRole,
        designation: assignedRole === 'ADMIN' ? 'Controller of Examinations / Admin' : 'Assistant Professor',
        isActive: true,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          lastLoginAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to verify user account.', { cause: error });
  }
}

export async function recordAuditLog(params: {
  userId?: number | null;
  userEmail: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details: string;
}) {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId ?? null,
      userEmail: params.userEmail,
      userRole: params.userRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined ? String(params.entityId) : '',
      details: params.details,
    });
  } catch (error) {
    console.error('Failed to record audit log:', error);
  }
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type: string;
  relatedPaperId?: number | null;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      title: params.title,
      message: params.message,
      type: params.type,
      relatedPaperId: params.relatedPaperId ?? null,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}
