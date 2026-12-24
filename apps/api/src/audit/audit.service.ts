import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

export type AuditAction =
  'auth.session_created' | 'patient.listed' | 'patient.viewed' | 'patient.access_denied' | 'clinician.listed';

export interface AuditEntry {
  action: AuditAction;
  actorUserId: string;
  targetType?: 'patient';
  targetId?: string;
  requestId?: string;
}

/** Writes who did what. Never put names, clinical details or free text in an entry. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Throws if the entry cannot be written, so sensitive data is never served unaudited. */
  async record(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({ data: entry });
  }
}
