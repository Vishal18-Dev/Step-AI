import { Controller, Get, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { addDays, dayInTimezone, isoDateSchema } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { PrismaService } from '../database/prisma.service.js';
import { WAITING } from '../questions/questions.controller.js';
import { DayPlans } from '../sessions/day-plans.js';
import { DAY_STATES, dayState, MISSED_IN_A_ROW, missedInARow } from './today-list.js';

const entrySchema = z
  .object({
    patientId: z.uuid(),
    displayName: z.string(),
    reports: z
      .array(z.object({ id: z.uuid(), options: z.array(z.string()), reportedAt: z.iso.datetime() }))
      .meta({ description: 'Discomfort reports nobody has reviewed' }),
    missedInARow: z.number().int().meta({ description: '0 when too few to bring them up' }),
    questionsWaiting: z.number().int(),
    days: z
      .array(z.object({ date: isoDateSchema, state: z.enum(DAY_STATES) }))
      .meta({ description: 'The last 14 days, oldest first, up to yesterday' }),
  })
  .meta({ id: 'TodayListEntry' });
const todayListSchema = z
  .object({
    items: z.array(entrySchema),
    othersCount: z.number().int().meta({ description: 'Patients with nothing that needs an answer' }),
  })
  .meta({ id: 'TodayList' });

const DAYS_SHOWN = 14;
/** Far enough back to say how long someone has been away. */
const DAYS_READ = 28;

/**
 * Who a clinician may want to get in touch with first. The order is a fixed rule that they can read on
 * the page: discomfort, then sessions missed in a row, then questions. Nothing judges how serious
 * something is.
 */
@ApiTags('follow-ups')
@Controller('today-list')
export class TodayListController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly plans: DayPlans,
  ) {}

  @Get()
  @AllowRoles('clinician')
  @ApiReturns(todayListSchema)
  async get(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<z.infer<typeof todayListSchema>> {
    const scope = this.access.scope(principal);
    if (!scope) return { items: [], othersCount: 0 };
    const patients = await this.prisma.patientProfile.findMany({
      where: scope,
      select: {
        id: true,
        displayName: true,
        timezone: true,
        discomfortReports: {
          where: { review: null },
          select: { id: true, options: true, reportedAt: true },
          orderBy: { receivedAt: 'asc' },
        },
        followUps: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { questions: { where: WAITING } } },
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    });

    const entries: z.infer<typeof entrySchema>[] = [];
    // One patient at a time keeps the database connections free for everyone else.
    for (const patient of patients) {
      const today = dayInTimezone(new Date(), patient.timezone);
      const days = Array.from({ length: DAYS_READ }, (_, index) => addDays(today, -1 - index));
      const plan = await this.plans.forDays(patient.id, days);
      const [last] = patient.followUps;
      const missed = missedInARow(
        plan,
        days,
        today,
        last ? addDays(dayInTimezone(last.createdAt, patient.timezone), -1) : null,
      );
      entries.push({
        patientId: patient.id,
        displayName: patient.displayName,
        reports: patient.discomfortReports.map(({ id, options, reportedAt }) => ({
          id,
          options,
          reportedAt: reportedAt.toISOString(),
        })),
        missedInARow: missed >= MISSED_IN_A_ROW ? missed : 0,
        questionsWaiting: patient._count.questions,
        days: days
          .slice(0, DAYS_SHOWN)
          .toReversed()
          .map((date) => ({ date, state: dayState(plan.get(date), date, today) })),
      });
    }
    await this.audit.record({
      action: 'today_list.viewed',
      actorUserId: principal.userId,
      requestId: requestIdOf(request),
    });
    const items = entries.filter((entry) => group(entry) < NOTHING).sort((a, b) => group(a) - group(b));
    return { items, othersCount: entries.length - items.length };
  }
}

const NOTHING = 3;
const group = (entry: z.infer<typeof entrySchema>) =>
  entry.reports.length > 0 ? 0 : entry.missedInARow > 0 ? 1 : entry.questionsWaiting > 0 ? 2 : NOTHING;
