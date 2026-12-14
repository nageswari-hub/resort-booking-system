import { Request } from 'express';
import { AuditLog } from '../models/AuditLog.js';

interface AuditInput {
  req?: Request;
  actorId?: string | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: input.actorId ?? input.req?.user?.userId ?? null,
      actorEmail: input.actorEmail ?? input.req?.user?.email ?? 'system',
      actorRole: input.actorRole ?? input.req?.user?.role ?? 'system',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      details: input.details,
    });
  } catch (err) {
    console.warn('[Audit] Failed to record audit log:', err);
  }
}
