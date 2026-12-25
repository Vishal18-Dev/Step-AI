import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { isoMomentSchema } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { WORDING } from '../wording/wording.js';

const onboardingSchema = z
  .object({
    privacyAccepted: z.boolean().meta({ description: 'Whether they accepted the current privacy notice' }),
    displayName: z.string(),
    timezone: z.string(),
    clinicians: z.array(z.string()),
  })
  .meta({ id: 'Onboarding' });

const acceptanceSchema = z
  .object({ version: z.string(), acceptedAt: isoMomentSchema })
  .meta({ id: 'PrivacyAcceptance' });

/** What a patient sees before their first session, and later on their profile. */
@ApiTags('onboarding')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/onboarding')
@AllowRoles('patient')
export class OnboardingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiReturns(onboardingSchema)
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof onboardingSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const patient = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      include: {
        privacyAcceptances: { where: { version: WORDING.privacy.version } },
        assignments: {
          where: { endedAt: null },
          orderBy: { startedAt: 'asc' },
          select: { clinician: { select: { displayName: true } } },
        },
      },
    });
    return {
      privacyAccepted: patient.privacyAcceptances.length > 0,
      displayName: patient.displayName,
      timezone: patient.timezone,
      clinicians: patient.assignments.map(({ clinician }) => clinician.displayName),
    };
  }

  @Post('privacy')
  @HttpCode(200)
  @ApiReturns(onboardingSchema)
  async acceptPrivacy(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(acceptanceSchema) body: z.infer<typeof acceptanceSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof onboardingSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    if (body.version !== WORDING.privacy.version) {
      throw ApiError.conflict('PRIVACY_NOTICE_CHANGED', 'The privacy notice changed. Show it again.');
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.privacyAcceptance.createMany({
        data: { patientId, ...body },
        skipDuplicates: true,
      });
      if (count === 0) return;
      await this.audit.record(
        {
          action: 'privacy.accepted',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId: requestIdOf(request),
        },
        tx,
      );
    });
    return this.get(principal, patientId, request);
  }
}
