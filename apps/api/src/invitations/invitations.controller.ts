import { Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles, Public } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { activationSchema, invitationSchema, InvitationsService } from './invitations.service.js';

const activatedSchema = z.object({ activated: z.literal(true) }).meta({ id: 'Activated' });

@ApiTags('invitations')
@Controller()
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('patients/:patientId/invitation')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(invitationSchema)
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof invitationSchema>> {
    return this.invitations.create(requireClinician(principal), patientId, requestIdOf(request));
  }

  @Post('invitations/activate')
  @HttpCode(200)
  @Public()
  @ApiReturns(activatedSchema, { publicRoute: true })
  async activate(
    @ZodBody(activationSchema) body: z.infer<typeof activationSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof activatedSchema>> {
    await this.invitations.activate(body, requestIdOf(request));
    return { activated: true };
  }
}
