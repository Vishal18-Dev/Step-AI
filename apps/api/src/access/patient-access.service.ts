import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Principal } from './principal.js';

/** The single place that decides which patients a person can reach. */
@Injectable()
export class PatientAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** A filter for patient queries. Null means this person can reach no patients at all. */
  scope(principal: Principal): Prisma.PatientProfileWhereInput | null {
    if (principal.role === 'patient' && principal.patientId) {
      return { id: principal.patientId };
    }
    if (principal.role === 'clinician' && principal.clinicianId) {
      return { assignments: { some: { clinicianId: principal.clinicianId, endedAt: null } } };
    }
    return null;
  }

  /**
   * Refuses with "not found" when the patient is out of reach, so a caller cannot learn whether
   * someone else's record exists.
   */
  async assertCanAccess(principal: Principal, patientId: string, requestId?: string): Promise<void> {
    const scope = this.scope(principal);
    const reachable =
      scope !== null &&
      (await this.prisma.patientProfile.count({ where: { AND: [{ id: patientId }, scope] } })) > 0;
    if (reachable) return;

    await this.audit.record({
      action: 'patient.access_denied',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId,
    });
    throw ApiError.notFound();
  }
}
