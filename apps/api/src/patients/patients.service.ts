import { Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { pageArgs, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { NewPatient, Patient, PatientPage, PatientQuery } from './patient.schemas.js';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  async list(principal: Principal, query: PatientQuery, requestId?: string): Promise<PatientPage> {
    const scope = this.access.scope(principal);
    if (!scope) return { items: [], nextCursor: null };

    const rows = await this.prisma.patientProfile.findMany({
      where: {
        AND: [scope, query.search ? { displayName: { contains: query.search, mode: 'insensitive' } } : {}],
      },
      include: withOpenInvitation,
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      ...pageArgs(query),
    });
    await this.audit.record({ action: 'patient.listed', actorUserId: principal.userId, requestId });
    return toPage(rows.map(toPatient), query);
  }

  /** Creates a patient in the clinician's care. The patient cannot sign in until they are invited. */
  async create(
    principal: Principal & { clinicianId: string },
    input: NewPatient,
    requestId?: string,
  ): Promise<Patient> {
    return this.prisma.$transaction(async (tx) => {
      const patient = await tx.patientProfile.create({
        data: { ...input, assignments: { create: { clinicianId: principal.clinicianId } } },
        include: withOpenInvitation,
      });
      await this.audit.record(
        {
          action: 'patient.created',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patient.id,
          requestId,
        },
        tx,
      );
      return toPatient(patient);
    });
  }

  async correct(
    principal: Principal,
    patientId: string,
    input: NewPatient,
    requestId?: string,
  ): Promise<Patient> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    return this.prisma.$transaction(async (tx) => {
      const patient = await tx.patientProfile.update({
        where: { id: patientId },
        // The account has a copy of the name, which the app greets the patient with.
        data: {
          ...input,
          ...((await hasAccount(tx, patientId)) ? { user: { update: { name: input.displayName } } } : {}),
        },
        include: withOpenInvitation,
      });
      await this.audit.record(
        {
          action: 'patient.corrected',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
      return toPatient(patient);
    });
  }

  async get(principal: Principal, patientId: string, requestId?: string): Promise<Patient> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const patient = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      include: withOpenInvitation,
    });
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

const hasAccount = async (tx: Prisma.TransactionClient, id: string) =>
  (await tx.patientProfile.count({ where: { id, userId: { not: null } } })) > 0;

const withOpenInvitation = {
  invitations: { where: { usedAt: null, revokedAt: null }, select: { expiresAt: true } },
} satisfies Prisma.PatientProfileInclude;

type PatientRow = Prisma.PatientProfileGetPayload<{ include: typeof withOpenInvitation }>;

function accountStatus(row: PatientRow): Patient['account'] {
  if (row.userId) return 'active';
  const [open] = row.invitations;
  if (!open) return 'not_invited';
  return open.expiresAt > new Date() ? 'invited' : 'invitation_expired';
}

function toPatient(row: PatientRow): Patient {
  return {
    id: row.id,
    displayName: row.displayName,
    timezone: row.timezone,
    account: accountStatus(row),
  };
}
