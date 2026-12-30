import { Inject, Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { type CodePurpose, hashCode, newCode } from '../invitations/invitation-code.js';
import { activationSchema } from '../invitations/invitations.service.js';

const INVITATION_DAYS = 7;
const RESET_HOURS = 24;

export const accountCodeSchema = z
  .object({
    code: z.string().meta({ description: 'Shown once. It cannot be read again.' }),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'AccountCode' });
export type AccountCode = z.infer<typeof accountCodeSchema>;

export const resetPasswordSchema = activationSchema
  .pick({ code: true, password: true })
  .meta({ id: 'ResetPassword' });

/** Who asked. Empty when an operator ran a command on the server. */
interface Origin {
  actorUserId?: string;
  requestId?: string;
}

/**
 * One-time codes with which people choose their own password, so nobody ever knows someone else's.
 * Callers decide who may create a code.
 */
@Injectable()
export class AccountCodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Pick<Env, 'BETTER_AUTH_SECRET'>,
  ) {}

  async inviteClinician(
    input: { name: string; canApproveExercises: boolean },
    { actorUserId, requestId }: Origin = {},
  ): Promise<AccountCode> {
    const { code, codeHash, expiresAt } = this.create('staff-invitation', INVITATION_DAYS * 24);
    await this.prisma.$transaction(async (tx) => {
      await tx.staffInvitation.create({
        data: { ...input, createdById: actorUserId, codeHash, expiresAt },
      });
      await this.audit.record({ action: 'clinician.invited', actorUserId, requestId }, tx);
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  /** Creates the clinician's account. They must still set up an authenticator app. */
  async acceptStaffInvitation(input: z.infer<typeof activationSchema>, requestId?: string): Promise<void> {
    const usable = this.usable('staff-invitation', input.code);
    // Checked before the slow password hash, so guessing codes costs the server little.
    if ((await this.prisma.staffInvitation.count({ where: usable })) === 0) throw invalidCode();
    const password = await hashPassword(input.password);

    await this.prisma.$transaction(async (tx) => {
      // Marking it used is what claims the code, so two people sending it at once cannot both win.
      const claimed = await tx.staffInvitation.updateMany({ where: usable, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw invalidCode();
      const { name, canApproveExercises } = await tx.staffInvitation.findUniqueOrThrow({
        where: { codeHash: usable.codeHash },
      });
      if (await tx.user.findUnique({ where: { email: input.email } })) {
        throw ApiError.conflict('EMAIL_IN_USE', 'That email already has an account.');
      }
      const user = await tx.user.create({
        data: {
          email: input.email,
          name,
          role: 'clinician',
          clinicianProfile: { create: { displayName: name, canApproveExercises } },
        },
      });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: 'credential', password },
      });
      await this.audit.record(
        {
          action: 'account.created',
          actorUserId: user.id,
          targetType: 'user',
          targetId: user.id,
          requestId,
        },
        tx,
      );
    });
  }

  /** Any earlier unused code stops working. The old password works until the new code is used. */
  async createReset(
    userId: string,
    { resetsTwoFactor }: { resetsTwoFactor: boolean },
    { actorUserId, requestId }: Origin = {},
  ): Promise<AccountCode> {
    const { code, codeHash, expiresAt } = this.create('password-reset', RESET_HOURS);
    await this.prisma.$transaction(async (tx) => {
      // Two requests at once wait for each other here, so only one code is left open.
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      await tx.passwordReset.updateMany({
        where: { userId, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.passwordReset.create({
        data: { userId, resetsTwoFactor, createdById: actorUserId, codeHash, expiresAt },
      });
      await this.audit.record(
        {
          action: 'account.reset_code_created',
          actorUserId,
          targetType: 'user',
          targetId: userId,
          requestId,
        },
        tx,
      );
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  /** Sets the new password and signs the person out everywhere. */
  async resetPassword(input: z.infer<typeof resetPasswordSchema>, requestId?: string): Promise<void> {
    const usable = { ...this.usable('password-reset', input.code), user: { deactivatedAt: null } };
    if ((await this.prisma.passwordReset.count({ where: usable })) === 0) throw invalidCode();
    const password = await hashPassword(input.password);

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordReset.updateMany({ where: usable, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw invalidCode();
      const { userId, resetsTwoFactor } = await tx.passwordReset.findUniqueOrThrow({
        where: { codeHash: usable.codeHash },
      });
      await tx.account.updateMany({ where: { userId, providerId: 'credential' }, data: { password } });
      await tx.session.deleteMany({ where: { userId } });
      if (resetsTwoFactor) {
        await tx.twoFactor.deleteMany({ where: { userId } });
        await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
      }
      await this.audit.record(
        {
          action: 'account.reset_code_used',
          actorUserId: userId,
          targetType: 'user',
          targetId: userId,
          requestId,
        },
        tx,
      );
    });
  }

  private create(purpose: CodePurpose, validForHours: number) {
    const code = newCode();
    const codeHash = hashCode(purpose, code, this.env.BETTER_AUTH_SECRET);
    return { code, codeHash, expiresAt: new Date(Date.now() + validForHours * 3_600_000) };
  }

  private usable(purpose: CodePurpose, code: string) {
    return {
      codeHash: hashCode(purpose, code, this.env.BETTER_AUTH_SECRET),
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    };
  }
}

/** One answer for wrong, used, replaced and expired codes, so a guess reveals nothing. */
function invalidCode() {
  return ApiError.conflict('CODE_INVALID', 'This code is not valid.');
}
