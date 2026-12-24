import { Inject, Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { lockPatient } from '../patients/lock-patient.js';
import { hashInvitationCode, newInvitationCode } from './invitation-code.js';

const VALID_FOR_DAYS = 7;

export const invitationSchema = z
  .object({
    code: z.string().meta({ description: 'Shown once. It cannot be read again.' }),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'Invitation' });

export const activationSchema = z
  .object({
    code: z.string().min(1).max(40),
    email: z.email().max(254).toLowerCase(),
    password: z.string().min(12).max(128),
  })
  .meta({ id: 'Activation' });

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Creates a code for the clinician to hand over. Any earlier unused code stops working. */
  async create(
    principal: Principal & { clinicianId: string },
    patientId: string,
    requestId?: string,
  ): Promise<z.infer<typeof invitationSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const code = newInvitationCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + VALID_FOR_DAYS * 86_400_000);

    await this.prisma.$transaction(async (tx) => {
      await lockPatient(tx, patientId);
      const patient = await tx.patientProfile.findUniqueOrThrow({ where: { id: patientId } });
      if (patient.userId) {
        throw ApiError.conflict('ALREADY_ACTIVATED', 'This patient already has an account.');
      }
      await tx.invitation.updateMany({
        where: { patientId, usedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.invitation.create({
        data: {
          patientId,
          createdById: principal.clinicianId,
          codeHash: hashInvitationCode(code, this.env.BETTER_AUTH_SECRET),
          expiresAt,
        },
      });
      await this.audit.record(
        {
          action: 'invitation.created',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  /** Creates the account for the one patient the code belongs to. */
  async activate(input: z.infer<typeof activationSchema>, requestId?: string): Promise<void> {
    const codeHash = hashInvitationCode(input.code, this.env.BETTER_AUTH_SECRET);
    const usable = { codeHash, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } };

    // Checked before the slow password hash, so guessing codes costs the server little.
    if ((await this.prisma.invitation.count({ where: usable })) === 0) throw invalidInvitation();
    const password = await hashPassword(input.password);

    await this.prisma.$transaction(async (tx) => {
      // Marking it used is what claims the code, so two people sending it at once cannot both win.
      const claimed = await tx.invitation.updateMany({ where: usable, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw invalidInvitation();
      const { patient } = await tx.invitation.findUniqueOrThrow({
        where: { codeHash },
        select: { patient: true },
      });

      if (await tx.user.findUnique({ where: { email: input.email } })) {
        throw ApiError.conflict('EMAIL_IN_USE', 'That email already has an account.');
      }
      const user = await tx.user.create({
        data: { email: input.email, name: patient.displayName, role: 'patient' },
      });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: 'credential', password },
      });
      const linked = await tx.patientProfile.updateMany({
        where: { id: patient.id, userId: null },
        data: { userId: user.id },
      });
      if (linked.count !== 1) throw invalidInvitation();
      await this.audit.record(
        {
          action: 'invitation.used',
          actorUserId: user.id,
          targetType: 'patient',
          targetId: patient.id,
          requestId,
        },
        tx,
      );
    });
  }
}

/** One answer for wrong, used, replaced and expired codes, so a guess reveals nothing. */
function invalidInvitation() {
  return ApiError.conflict('INVITATION_INVALID', 'This invitation code is not valid.');
}
