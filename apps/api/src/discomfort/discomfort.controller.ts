import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { isoMomentSchema } from '../common/dates.js';
import { type PageQuery, pageArgs, pageQuerySchema, toPage } from '../common/pagination.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { WORDING } from '../wording/wording.js';

const reportSchema = z
  .object({
    id: z.uuid(),
    sessionId: z.uuid().nullable(),
    options: z.array(z.string()).meta({ description: 'The wording the patient chose' }),
    comment: z.string().nullable(),
    reportedAt: z.iso.datetime(),
    review: z.object({ by: z.string(), at: z.iso.datetime() }).nullable(),
  })
  .meta({ id: 'DiscomfortReport' });
const reportPageSchema = z
  .object({ items: z.array(reportSchema), nextCursor: z.uuid().nullable() })
  .meta({ id: 'DiscomfortReportPage' });

const newReportSchema = z
  .object({
    id: z.uuid().meta({ description: 'Created by the client. Repeating it has no second effect.' }),
    sessionId: z.uuid().nullable(),
    optionIds: z.array(z.string()).max(50),
    comment: z.string().trim().min(1).max(2000).nullable(),
    reportedAt: isoMomentSchema,
  })
  .refine(({ optionIds, comment }) => optionIds.length > 0 || comment !== null, {
    message: 'needs a choice or a comment',
    path: ['optionIds'],
  })
  .meta({ id: 'NewDiscomfortReport' });

/** Takes down what the patient says. It never judges how serious it is. */
@ApiTags('discomfort')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/discomfort-reports')
export class DiscomfortController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  @Post()
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(reportSchema)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newReportSchema) body: z.infer<typeof newReportSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof reportSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const { optionIds, ...report } = body;
    const options = optionIds.map((id) => WORDING.discomfort.options.find((option) => option.id === id));
    if (options.includes(undefined)) {
      throw ApiError.conflict('OPTIONS_CHANGED', 'The choices changed. Show them again.');
    }
    return this.prisma.$transaction(async (tx) => {
      if (body.sessionId) {
        const own = await tx.exerciseSession.count({ where: { id: body.sessionId, patientId } });
        if (!own) throw ApiError.notFound();
      }
      const { count } = await tx.discomfortReport.createMany({
        // The words are stored, not the ids, so a report still reads the same after they change.
        data: { ...report, patientId, options: options.flatMap((option) => option?.label ?? []) },
        skipDuplicates: true,
      });
      const saved = await tx.discomfortReport.findFirst({
        where: { id: body.id, patientId },
        include: withReview,
      });
      if (!saved) throw ApiError.conflict('ID_ALREADY_USED', 'This id was used for something else.');
      if (count > 0) {
        await this.audit.record(
          {
            action: 'discomfort.reported',
            actorUserId: principal.userId,
            targetType: 'patient',
            targetId: patientId,
            requestId: requestIdOf(request),
          },
          tx,
        );
      }
      return toReport(saved);
    });
  }

  @Get()
  @AllowRoles('clinician', 'patient')
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  })
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(reportPageSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Query(new ZodPipe(pageQuerySchema)) query: PageQuery,
    @Req() request: Request,
  ): Promise<z.infer<typeof reportPageSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const rows = await this.prisma.discomfortReport.findMany({
      where: { patientId },
      include: withReview,
      orderBy: [{ receivedAt: 'desc' }, { id: 'asc' }],
      ...pageArgs(query),
    });
    await this.audit.record({
      action: 'discomfort.listed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });
    return toPage(rows.map(toReport), query);
  }

  /** Says that a clinician has read a report. The first one to do so stays on record. */
  @Post(':reportId/review')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'reportId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(reportSchema)
  async review(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Param('reportId', new ZodPipe(z.uuid())) reportId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof reportSchema>> {
    const { clinicianId, userId } = requireClinician(principal);
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    return this.prisma.$transaction(async (tx) => {
      const where = { id: reportId, patientId };
      if (!(await tx.discomfortReport.count({ where }))) throw ApiError.notFound();
      const { count } = await tx.discomfortReview.createMany({
        data: { reportId, reviewedById: clinicianId },
        skipDuplicates: true,
      });
      if (count > 0) {
        await this.audit.record(
          {
            action: 'discomfort.reviewed',
            actorUserId: userId,
            targetType: 'patient',
            targetId: patientId,
            requestId: requestIdOf(request),
          },
          tx,
        );
      }
      return toReport(await tx.discomfortReport.findFirstOrThrow({ where, include: withReview }));
    });
  }
}

const withReview = {
  review: { include: { reviewedBy: { select: { displayName: true } } } },
} satisfies Prisma.DiscomfortReportInclude;

type ReportRow = Prisma.DiscomfortReportGetPayload<{ include: typeof withReview }>;

function toReport(row: ReportRow): z.infer<typeof reportSchema> {
  return {
    id: row.id,
    sessionId: row.sessionId,
    options: row.options,
    comment: row.comment,
    reportedAt: row.reportedAt.toISOString(),
    review: row.review && {
      by: row.review.reviewedBy.displayName,
      at: row.review.reviewedAt.toISOString(),
    },
  };
}
