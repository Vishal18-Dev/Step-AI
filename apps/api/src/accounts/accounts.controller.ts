import { Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles, Public } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { activationSchema } from '../invitations/invitations.service.js';
import { accountCodeSchema, AccountCodesService, resetPasswordSchema } from './account-codes.service.js';

const doneSchema = z.object({ done: z.literal(true) }).meta({ id: 'Done' });
const patientResetSchema = accountCodeSchema
  .extend({ email: z.string().meta({ description: 'What the patient signs in with.' }) })
  .meta({ id: 'PatientPasswordReset' });

@ApiTags('accounts')
@Controller()
export class AccountsController {
  constructor(
    private readonly codes: AccountCodesService,
    private readonly access: PatientAccessService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('staff-invitations/accept')
  @HttpCode(200)
  @Public()
  @ApiReturns(doneSchema, { publicRoute: true })
  async accept(
    @ZodBody(activationSchema) body: z.infer<typeof activationSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof doneSchema>> {
    await this.codes.acceptStaffInvitation(body, requestIdOf(request));
    return { done: true };
  }

  @Post('password-resets/use')
  @HttpCode(200)
  @Public()
  @ApiReturns(doneSchema, { publicRoute: true })
  async resetPassword(
    @ZodBody(resetPasswordSchema) body: z.infer<typeof resetPasswordSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof doneSchema>> {
    await this.codes.resetPassword(body, requestIdOf(request));
    return { done: true };
  }

  @Post('patients/:patientId/password-reset')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(patientResetSchema)
  async createForPatient(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof patientResetSchema>> {
    const requestId = requestIdOf(request);
    await this.access.assertCanAccess(principal, patientId, requestId);
    const { user } = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      select: { user: { select: { id: true, email: true, deactivatedAt: true } } },
    });
    if (!user || user.deactivatedAt) {
      throw ApiError.conflict('NO_ACTIVE_ACCOUNT', 'This patient has no active account.');
    }
    const code = await this.codes.createReset(
      user.id,
      { resetsTwoFactor: false },
      { actorUserId: principal.userId, requestId },
    );
    return { ...code, email: user.email };
  }
}
