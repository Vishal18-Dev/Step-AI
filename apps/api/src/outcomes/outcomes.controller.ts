import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { dayInTimezone, fromDateColumn, isoDateSchema, toDateColumn } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import type { OutcomeRecord } from '../generated/prisma/client.js';
import { strengthCheckSchema, toStrengthCheck } from './strength-checks.controller.js';

const STAGES = ['start', 'middle', 'end'] as const;

/** The ranges only catch typing mistakes. They say nothing about what is healthy. */
const measured = z.object({
  stage: z.enum(STAGES),
  measuredOn: isoDateSchema,
  chairStands: z.number().int().min(0).max(60).nullable(),
  walkMetres: z.number().int().min(0).max(1000).nullable(),
  hba1c: z.number().min(3).max(20).multipleOf(0.1).nullable().meta({ description: 'In percent' }),
  healthRating: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .meta({ description: "The patient's own rating of their health" }),
  medicineChanged: z.boolean().meta({ description: 'Whether diabetes medicine changed since last time' }),
});
const newOutcomeSchema = measured
  .refine(
    ({ chairStands, walkMetres, hba1c, healthRating }) =>
      [chairStands, walkMetres, hba1c, healthRating].some((value) => value !== null),
    { message: 'needs at least one measurement', path: ['chairStands'] },
  )
  .meta({ id: 'NewOutcomeRecord' });
const outcomeSchema = measured
  .extend({ recordedBy: z.string(), recordedAt: z.iso.datetime() })
  .meta({ id: 'OutcomeRecord' });
const outcomesSchema = z
  .object({
    records: z.array(outcomeSchema).meta({ description: 'The latest for each stage, in order' }),
    strengthCheckIsOn: z.boolean(),
    strengthChecks: z.array(strengthCheckSchema).meta({ description: 'Oldest first' }),
    events: z
      .array(
        z.object({
          kind: z.enum(['program_changed', 'medicine_changed', 'discomfort']),
          on: isoDateSchema,
          about: z.string().meta({ description: 'The program or what the patient felt. May be empty' }),
        }),
      )
      .meta({ description: 'What else happened, newest first' }),
  })
  .meta({ id: 'Outcomes' });

/** What the clinic measured, next to what else happened. It never says that one caused the other. */
@ApiTags('outcomes')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/outcomes')
export class OutcomesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @AllowRoles('clinician')
  @ApiReturns(outcomesSchema)
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof outcomesSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const patient = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      select: {
        timezone: true,
        strengthCheckOnAt: true,
        strengthChecks: { orderBy: [{ measuredAt: 'asc' }, { id: 'asc' }] },
        outcomeRecords: {
          orderBy: { recordedAt: 'asc' },
          include: { recordedBy: { select: { displayName: true } } },
        },
        programAssignments: {
          where: { programVersion: { versionNumber: { gt: 1 } } },
          select: { assignedAt: true, programVersion: { select: { name: true } } },
        },
        discomfortReports: { select: { options: true, reportedAt: true } },
      },
    });
    await this.audit.record({
      action: 'outcome.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });
    const latest = new Map(patient.outcomeRecords.map((record) => [record.stage, record]));
    const records = STAGES.flatMap((stage) => latest.get(stage) ?? []);
    const dayOf = (moment: Date) => dayInTimezone(moment, patient.timezone);
    return {
      records: records.map(toOutcome),
      strengthCheckIsOn: patient.strengthCheckOnAt !== null,
      strengthChecks: patient.strengthChecks.map(toStrengthCheck),
      events: [
        ...patient.programAssignments.map(({ assignedAt, programVersion }) => ({
          kind: 'program_changed' as const,
          on: dayOf(assignedAt),
          about: programVersion.name,
        })),
        ...records
          .filter(({ medicineChanged }) => medicineChanged)
          .map(({ measuredOn }) => ({
            kind: 'medicine_changed' as const,
            on: fromDateColumn(measuredOn),
            about: '',
          })),
        ...patient.discomfortReports.map(({ options, reportedAt }) => ({
          kind: 'discomfort' as const,
          on: dayOf(reportedAt),
          about: options.join(', '),
        })),
      ].sort((a, b) => b.on.localeCompare(a.on)),
    };
  }

  /** Adds a row. Recording a stage again corrects it, and the earlier row stays in the database. */
  @Post()
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(outcomesSchema)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newOutcomeSchema) body: z.infer<typeof newOutcomeSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof outcomesSchema>> {
    const { clinicianId, userId } = requireClinician(principal);
    const requestId = requestIdOf(request);
    await this.access.assertCanAccess(principal, patientId, requestId);
    await this.prisma.$transaction(async (tx) => {
      const { timezone } = await tx.patientProfile.findUniqueOrThrow({ where: { id: patientId } });
      if (body.measuredOn > dayInTimezone(new Date(), timezone)) {
        throw ApiError.conflict('IN_THE_FUTURE', 'The day measured has not come yet.');
      }
      await tx.outcomeRecord.create({
        data: { ...body, measuredOn: toDateColumn(body.measuredOn), patientId, recordedById: clinicianId },
      });
      await this.audit.record(
        {
          action: 'outcome.recorded',
          actorUserId: userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
    });
    return this.get(principal, patientId, request);
  }
}

function toOutcome(
  row: OutcomeRecord & { recordedBy: { displayName: string } },
): z.infer<typeof outcomeSchema> {
  return {
    stage: row.stage,
    measuredOn: fromDateColumn(row.measuredOn),
    chairStands: row.chairStands,
    walkMetres: row.walkMetres,
    hba1c: row.hba1c?.toNumber() ?? null,
    healthRating: row.healthRating,
    medicineChanged: row.medicineChanged,
    recordedBy: row.recordedBy.displayName,
    recordedAt: row.recordedAt.toISOString(),
  };
}
