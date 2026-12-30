import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { type AccountCode, accountCodeSchema, AccountCodesService } from './account-codes.service.js';
import { Accounts } from './accounts.js';

const teamSchema = z
  .object({
    members: z.array(
      z
        .object({
          clinicianId: z.uuid(),
          name: z.string(),
          email: z.string(),
          isLead: z.boolean(),
          isActive: z.boolean(),
          twoFactorEnabled: z.boolean(),
          patientCount: z.int(),
        })
        .meta({ id: 'TeamMember' }),
    ),
    invitations: z.array(
      z
        .object({ id: z.uuid(), name: z.string(), expiresAt: z.iso.datetime() })
        .meta({ id: 'StaffInvitation' }),
    ),
  })
  .meta({ id: 'Team' });

const inviteSchema = z.object({ name: z.string().trim().min(1).max(120) }).meta({ id: 'InviteClinician' });
const resetSchema = z.object({ lostAuthenticator: z.boolean() }).meta({ id: 'ResetClinician' });
const activeSchema = z.object({ isActive: z.boolean() }).meta({ id: 'SetClinicianActive' });
const savedSchema = z.object({ saved: z.literal(true) }).meta({ id: 'Saved' });

const IdParam = (name: string) => ApiParam({ name, schema: { type: 'string', format: 'uuid' } });

/**
 * The clinical lead looks after the accounts of the other clinicians. Leads themselves, and who is one,
 * can only be changed by an operator, so no signed-in person can give anyone a lead's access.
 */
@ApiTags('team')
@Controller('team')
@AllowRoles('clinician')
export class TeamController {
  private readonly accounts: Accounts;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly codes: AccountCodesService,
  ) {
    this.accounts = new Accounts(prisma, audit);
  }

  @Get()
  @ApiReturns(teamSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<z.infer<typeof teamSchema>> {
    requireLead(principal);
    const members = await this.prisma.clinicianProfile.findMany({
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      include: {
        user: { select: { email: true, deactivatedAt: true, twoFactorEnabled: true } },
        _count: { select: { assignments: { where: { endedAt: null } } } },
      },
    });
    const invitations = await this.prisma.staffInvitation.findMany({
      where: { usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'asc' },
    });
    await this.audit.record({
      action: 'clinician.listed',
      actorUserId: principal.userId,
      requestId: requestIdOf(request),
    });
    return {
      members: members.map((member) => ({
        clinicianId: member.id,
        name: member.displayName,
        email: member.user.email,
        isLead: member.canApproveExercises,
        isActive: member.user.deactivatedAt === null,
        twoFactorEnabled: member.user.twoFactorEnabled,
        patientCount: member._count.assignments,
      })),
      invitations: invitations.map(({ id, name, expiresAt }) => ({
        id,
        name,
        expiresAt: expiresAt.toISOString(),
      })),
    };
  }

  @Post('invitations')
  @HttpCode(200)
  @ApiReturns(accountCodeSchema)
  invite(
    @CurrentPrincipal() principal: Principal,
    @ZodBody(inviteSchema) { name }: z.infer<typeof inviteSchema>,
    @Req() request: Request,
  ): Promise<AccountCode> {
    requireLead(principal);
    return this.codes.inviteClinician({ name, canApproveExercises: false }, origin(principal, request));
  }

  @Post('invitations/:invitationId/revoke')
  @HttpCode(200)
  @IdParam('invitationId')
  @ApiReturns(savedSchema)
  async revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('invitationId', new ZodPipe(z.uuid())) id: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof savedSchema>> {
    requireLead(principal);
    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.staffInvitation.updateMany({
        where: { id, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count !== 1) throw ApiError.notFound();
      await this.audit.record({ action: 'clinician.invitation_revoked', ...origin(principal, request) }, tx);
    });
    return { saved: true };
  }

  @Post(':clinicianId/password-reset')
  @HttpCode(200)
  @IdParam('clinicianId')
  @ApiReturns(accountCodeSchema)
  async reset(
    @CurrentPrincipal() principal: Principal,
    @Param('clinicianId', new ZodPipe(z.uuid())) clinicianId: string,
    @ZodBody(resetSchema) { lostAuthenticator }: z.infer<typeof resetSchema>,
    @Req() request: Request,
  ): Promise<AccountCode> {
    const user = await this.managed(principal, clinicianId);
    if (user.deactivatedAt) {
      throw ApiError.conflict('NO_ACTIVE_ACCOUNT', 'This account is deactivated.');
    }
    return this.codes.createReset(
      user.id,
      { resetsTwoFactor: lostAuthenticator },
      origin(principal, request),
    );
  }

  @Post(':clinicianId/active')
  @HttpCode(200)
  @IdParam('clinicianId')
  @ApiReturns(savedSchema)
  async setActive(
    @CurrentPrincipal() principal: Principal,
    @Param('clinicianId', new ZodPipe(z.uuid())) clinicianId: string,
    @ZodBody(activeSchema) { isActive }: z.infer<typeof activeSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof savedSchema>> {
    const { email } = await this.managed(principal, clinicianId);
    await this.accounts.setActive(email, isActive, origin(principal, request));
    return { saved: true };
  }

  /** The account of a clinician whom this lead may manage. Never another lead, nor themselves. */
  private async managed(principal: Principal, clinicianId: string) {
    requireLead(principal);
    const clinician = await this.prisma.clinicianProfile.findUnique({
      where: { id: clinicianId },
      include: { user: true },
    });
    if (!clinician) throw ApiError.notFound();
    if (clinician.canApproveExercises) throw ApiError.forbidden();
    return clinician.user;
  }
}

function requireLead(principal: Principal): void {
  if (!principal.canApproveExercises) throw ApiError.forbidden();
}

const origin = (principal: Principal, request: Request) => ({
  actorUserId: principal.userId,
  requestId: requestIdOf(request),
});
