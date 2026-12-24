import { Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { type PageQuery, pageArgs, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { PatientProfile } from '../generated/prisma/client.js';
import type { Patient, PatientPage } from './patient.schemas.js';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  async list(principal: Principal, query: PageQuery, requestId?: string): Promise<PatientPage> {
    const scope = this.access.scope(principal);
    if (!scope) return { items: [], nextCursor: null };

    const rows = await this.prisma.patientProfile.findMany({
      where: scope,
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      ...pageArgs(query),
    });
    await this.audit.record({ action: 'patient.listed', actorUserId: principal.userId, requestId });
    return toPage(rows.map(toPatient), query);
  }

  async get(principal: Principal, patientId: string, requestId?: string): Promise<Patient> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const patient = await this.prisma.patientProfile.findUniqueOrThrow({ where: { id: patientId } });
    await this.audit.record({
      action: 'patient.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId,
    });
    return toPatient(patient);
  }
}

function toPatient(row: PatientProfile): Patient {
  return {
    id: row.id,
    displayName: row.displayName,
    timezone: row.timezone,
    activated: row.userId !== null,
  };
}
