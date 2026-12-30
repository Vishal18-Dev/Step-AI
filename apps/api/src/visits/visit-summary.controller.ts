import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { addDays, dayInTimezone, isoDateSchema } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { DayPlans } from '../sessions/day-plans.js';
import { PLAN_STATUSES, planStatus } from '../sessions/session-status.js';

const LINES = ['done', 'missed', 'skipped', 'hard', 'strength', 'discomfort', 'questions'] as const;
type Line = (typeof LINES)[number];

const recordSchema = z.object({
  on: isoDateSchema,
  what: z.string(),
  status: z.enum(PLAN_STATUSES).nullable(),
  note: z.string().nullable().meta({ description: "The patient's own words" }),
});
const summarySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
    lines: z.array(
      z
        .object({
          line: z.enum(LINES),
          value: z.number().int(),
          compare: z.number().int().nullable().meta({
            description:
              'Sessions due for "done", sessions reported for "hard", the last value for "strength"',
          }),
          records: z.array(recordSchema).meta({ description: 'What the line was worked out from' }),
          isFlagged: z.boolean().meta({ description: 'A clinician said today that this line is wrong' }),
        })
        .meta({ id: 'VisitSummaryLine' }),
    ),
  })
  .meta({ id: 'VisitSummary' });
type Summary = z.infer<typeof summarySchema>;

const querySchema = z.object({ days: z.coerce.number().int().min(7).max(84).default(14) });

/**
 * What to know before seeing a patient. Every line is counted from the records it lists, so nothing in
 * it can be made up. It suggests no treatment.
 */
@ApiTags('visits')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/visit-summary')
export class VisitSummaryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly plans: DayPlans,
  ) {}

  @Get()
  @AllowRoles('clinician')
  @ApiQuery({
    name: 'days',
    required: false,
    schema: { type: 'integer', minimum: 7, maximum: 84, default: 14 },
  })
  @ApiReturns(summarySchema)
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Query(new ZodPipe(querySchema)) query: z.infer<typeof querySchema>,
    @Req() request: Request,
  ): Promise<Summary> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const today = await this.plans.today(patientId);
    const days = Array.from({ length: query.days }, (_, index) => addDays(today, -index));
    const from = days.at(-1) ?? today;
    const [plan, patient] = await Promise.all([
      this.plans.forDays(patientId, days),
      this.prisma.patientProfile.findUniqueOrThrow({
        where: { id: patientId },
        select: {
          timezone: true,
          strengthChecks: { orderBy: [{ measuredAt: 'desc' }, { id: 'asc' }], take: 2 },
          discomfortReports: { orderBy: { reportedAt: 'desc' } },
          questions: { orderBy: { askedAt: 'desc' } },
          summaryFlags: { orderBy: { createdAt: 'desc' }, take: 50 },
        },
      }),
    ]);
    await this.audit.record({
      action: 'visit_summary.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });

    const dayOf = (moment: Date) => dayInTimezone(moment, patient.timezone);
    const recent = <T>(rows: T[], when: (row: T) => Date) => rows.filter((row) => dayOf(when(row)) >= from);
    const sessions = days.flatMap((on) =>
      (plan.get(on) ?? [])
        .filter(({ prescribed }) => prescribed.kind === 'session')
        .map(({ prescribed, session }) => ({
          on,
          what: prescribed.name,
          status: planStatus(session?.status ?? null, on, today),
          note: session?.comment ?? null,
          difficulty: session?.difficulty ?? null,
        })),
    );
    const flagged = new Set(
      patient.summaryFlags.filter((flag) => dayOf(flag.createdAt) === today).map(({ line }) => line),
    );
    const line = (
      name: Line,
      records: Summary['lines'][number]['records'],
      compare: number | null = null,
    ) => ({
      line: name,
      value: records.length,
      compare,
      records,
      isFlagged: flagged.has(name),
    });
    const having = (...statuses: string[]) =>
      sessions
        .filter(({ status }) => statuses.includes(status))
        .map(({ on, what, status, note }) => ({ on, what, status, note }));

    const done = having('completed', 'partially_completed');
    const hard = sessions
      .filter(({ difficulty }) => difficulty === 'hard')
      .map(({ on, what, status, note }) => ({ on, what, status, note }));
    const [lastCheck, checkBefore] = patient.strengthChecks;
    const lines: Summary['lines'] = [
      line('done', done, sessions.filter(({ status }) => status !== 'planned').length),
      line('missed', having('missed')),
      line('skipped', having('skipped')),
      line('hard', hard, sessions.filter(({ difficulty }) => difficulty !== null).length),
      ...(lastCheck
        ? [
            {
              ...line(
                'strength',
                patient.strengthChecks.map(({ measuredAt, stands }) => ({
                  on: dayOf(measuredAt),
                  what: String(stands),
                  status: null,
                  note: null,
                })),
                checkBefore?.stands ?? null,
              ),
              value: lastCheck.stands,
            },
          ]
        : []),
      line(
        'discomfort',
        recent(patient.discomfortReports, (report) => report.reportedAt).map((report) => ({
          on: dayOf(report.reportedAt),
          what: report.options.join(', '),
          status: null,
          note: report.comment,
        })),
      ),
      line(
        'questions',
        recent(patient.questions, (question) => question.askedAt).map((question) => ({
          on: dayOf(question.askedAt),
          what: question.text,
          status: null,
          note: null,
        })),
      ),
    ];
    return { from, to: today, lines };
  }

  /** Keeps a note that a line was wrong, so that whoever looks after the rules can find out why. */
  @Post('flags')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(z.object({ line: z.enum(LINES) }).meta({ id: 'VisitSummaryFlag' }))
  async flag(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(z.object({ line: z.enum(LINES) }).meta({ id: 'VisitSummaryFlag' })) { line }: { line: Line },
    @Req() request: Request,
  ): Promise<{ line: Line }> {
    const { clinicianId, userId } = requireClinician(principal);
    const requestId = requestIdOf(request);
    await this.access.assertCanAccess(principal, patientId, requestId);
    await this.prisma.$transaction(async (tx) => {
      await tx.summaryFlag.create({ data: { patientId, clinicianId, line } });
      await this.audit.record(
        {
          action: 'visit_summary.flagged',
          actorUserId: userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
    });
    return { line };
  }
}
