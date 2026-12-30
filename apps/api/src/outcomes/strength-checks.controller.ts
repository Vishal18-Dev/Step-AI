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

const count = z.number().int().min(0).max(60);
export const strengthCheckSchema = z
  .object({ id: z.uuid(), stands: count, counted: count, measuredAt: z.iso.datetime() })
  .meta({ id: 'StrengthCheck' });
const strengthChecksSchema = z
  .object({
    isOn: z.boolean().meta({ description: 'Whether their clinician has switched the check on' }),
    items: z.array(strengthCheckSchema).meta({ description: 'Oldest first' }),
  })
  .meta({ id: 'StrengthChecks' });
const newCheckSchema = z
  .object({
    id: z.uuid().meta({ description: 'Created by the client. Repeating it has no second effect.' }),
    stands: count.meta({ description: 'What the patient confirmed' }),
    counted: count.meta({ description: 'What the phone counted' }),
    measuredAt: isoMomentSchema,
  })
  .meta({ id: 'NewStrengthCheck' });

/** Standing up from a chair as often as possible in 30 seconds. A measurement, never a diagnosis. */
@ApiTags('outcomes')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/strength-checks')
export class StrengthChecksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @AllowRoles('clinician', 'patient')
  @ApiReturns(strengthChecksSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof strengthChecksSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const { strengthCheckOnAt, strengthChecks } = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      select: {
        strengthCheckOnAt: true,
        strengthChecks: { orderBy: [{ measuredAt: 'asc' }, { id: 'asc' }] },
      },
    });
    await this.audit.record({
      action: 'strength_check.listed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });
    return { isOn: strengthCheckOnAt !== null, items: strengthChecks.map(toStrengthCheck) };
  }

  @Post()
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(strengthChecksSchema)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newCheckSchema) body: z.infer<typeof newCheckSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof strengthChecksSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    await this.prisma.$transaction(async (tx) => {
      const isOn = await tx.patientProfile.count({
        where: { id: patientId, strengthCheckOnAt: { not: null } },
      });
      if (!isOn) throw ApiError.conflict('STRENGTH_CHECK_OFF', 'The strength check is switched off.');
      const { count: added } = await tx.strengthCheck.createMany({
        data: { ...body, patientId },
        skipDuplicates: true,
      });
      if (added === 0) {
        const own = await tx.strengthCheck.count({ where: { id: body.id, patientId } });
        if (!own) throw ApiError.conflict('ID_ALREADY_USED', 'This id was used for something else.');
        return;
      }
      await this.audit.record(
        {
          action: 'strength_check.recorded',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId: requestIdOf(request),
        },
        tx,
      );
    });
    return this.list(principal, patientId, request);
  }

  /** The clinician decides for whom the check is suitable. It is off for everyone else. */
  @Post('switch')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(strengthChecksSchema)
  async switch(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(z.object({ on: z.boolean() }).meta({ id: 'StrengthCheckSwitch' })) { on }: { on: boolean },
    @Req() request: Request,
  ): Promise<z.infer<typeof strengthChecksSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    await this.prisma.$transaction(async (tx) => {
      await tx.patientProfile.update({
        where: { id: patientId },
        data: { strengthCheckOnAt: on ? new Date() : null },
      });
      await this.audit.record(
        {
          action: 'strength_check.switched',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId: requestIdOf(request),
        },
        tx,
      );
    });
    return this.list(principal, patientId, request);
  }
}

export function toStrengthCheck(row: {
  id: string;
  stands: number;
  counted: number;
  measuredAt: Date;
}): z.infer<typeof strengthCheckSchema> {
  return {
    id: row.id,
    stands: row.stands,
    counted: row.counted,
    measuredAt: row.measuredAt.toISOString(),
  };
}
