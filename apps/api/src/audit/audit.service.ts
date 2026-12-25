import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export type AuditAction =
  | 'auth.session_created'
  | 'adherence.viewed'
  | 'clinician.listed'
  | 'discomfort.listed'
  | 'discomfort.reported'
  | 'discomfort.reviewed'
  | 'exercise.approved'
  | 'exercise.retired'
  | 'exercise.restored'
  | 'invitation.created'
  | 'invitation.used'
  | 'patient.access_denied'
  | 'patient.created'
  | 'patient.listed'
  | 'patient.viewed'
  | 'privacy.accepted'
  | 'program.published'
  | 'program.viewed'
  | 'progress.viewed'
  | 'session.listed'
  | 'session.started'
  | 'session.submitted';

export interface AuditEntry {
  action: AuditAction;
  actorUserId: string;
  targetType?: 'patient' | 'exercise';
  targetId?: string;
  requestId?: string;
}

/** Writes who did what. Never put names, clinical details or free text in an entry. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Throws if the entry cannot be written, so sensitive data is never served unaudited. Pass the
   * transaction when recording a change, so both are saved together or not at all.
   */
  async record(entry: AuditEntry, transaction: Prisma.TransactionClient = this.prisma): Promise<void> {
    await transaction.auditLog.create({ data: entry });
  }
}
