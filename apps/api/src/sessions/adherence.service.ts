import { Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { addDays } from '../common/dates.js';
import { PrismaService } from '../database/prisma.service.js';
import type { PatientQuery } from '../patients/patient.schemas.js';
import { PatientsService } from '../patients/patients.service.js';
import { weekDays } from '../programs/schedule.js';
import { DayPlans, type Slot } from './day-plans.js';
import { toPerformed } from './performed-session.js';
import type { Adherence, PatientOverviewPage, Progress, Tally } from './session.schemas.js';
import { MISSED_AFTER_DAYS, planStatus } from './session-status.js';

/** Long enough for a twelve-week program, with room for a break. */
const WEEKS_SHOWN = 16;

@Injectable()
export class AdherenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly patients: PatientsService,
    private readonly plans: DayPlans,
  ) {}

  /** What was planned and what was reported, for the Monday to Sunday week that contains a day. */
  async progress(
    principal: Principal,
    patientId: string,
    weekOf: string | undefined,
    requestId?: string,
  ): Promise<Progress> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const today = await this.plans.today(patientId);
    const days = weekDays(weekOf ?? today);
    const plan = await this.plans.forDays(patientId, days);
    await this.record('progress.viewed', principal, patientId, requestId);
    return {
      today,
      days: days.map((date) => ({
        date,
        items: (plan.get(date) ?? []).map(({ prescribed, occurrence, session }) => ({
          name: prescribed.name,
          kind: prescribed.kind,
          occurrence,
          prescribedSessionId: prescribed.id,
          status: planStatus(session?.status ?? null, date, today),
          performed: session && toPerformed(session),
        })),
      })),
    };
  }

  /** Counts for each week. Never a score: what is good enough is for the clinician to judge. */
  async weekly(principal: Principal, patientId: string, requestId?: string): Promise<Adherence> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const today = await this.plans.today(patientId);
    const weeks = Array.from({ length: WEEKS_SHOWN }, (_, index) => weekDays(addDays(today, -7 * index)));
    const plan = await this.plans.forDays(patientId, weeks.flat());
    await this.record('adherence.viewed', principal, patientId, requestId);

    const firstWeek = weeks.findLastIndex((days) => days.some((day) => plan.get(day)?.length));
    return {
      today,
      missedAfterDays: MISSED_AFTER_DAYS,
      weeks: weeks.slice(0, firstWeek + 1).map((days) => ({
        startsOn: days[0] ?? '',
        session: tally(plan, days, 'session', today),
        snack: tally(plan, days, 'snack', today),
      })),
    };
  }

  async overview(
    principal: Principal,
    query: PatientQuery,
    requestId?: string,
  ): Promise<PatientOverviewPage> {
    const page = await this.patients.list(principal, query, requestId);
    const unreviewed = await this.prisma.discomfortReport.groupBy({
      by: ['patientId'],
      where: { patientId: { in: page.items.map(({ id }) => id) }, review: null },
      _count: true,
    });
    const reports = new Map(unreviewed.map((row) => [row.patientId, row._count]));

    const items = await Promise.all(
      page.items.map(async (patient) => {
        const today = await this.plans.today(patient.id);
        const days = Array.from({ length: 7 }, (_, index) => addDays(today, -index));
        const plan = await this.plans.forDays(patient.id, days);
        return {
          ...patient,
          lastSevenDays: tally(plan, days, 'session', today),
          unreviewedReports: reports.get(patient.id) ?? 0,
        };
      }),
    );
    return { items, nextCursor: page.nextCursor };
  }

  private record(
    action: 'adherence.viewed' | 'progress.viewed',
    principal: Principal,
    patientId: string,
    requestId?: string,
  ): Promise<void> {
    return this.audit.record({
      action,
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId,
    });
  }
}

function tally(
  plan: Map<string, Slot[]>,
  days: string[],
  kind: Slot['prescribed']['kind'],
  today: string,
): Tally {
  const counts: Tally = {
    due: 0,
    completed: 0,
    partially_completed: 0,
    skipped: 0,
    in_progress: 0,
    missed: 0,
  };
  for (const day of days) {
    for (const { prescribed, session } of plan.get(day) ?? []) {
      if (prescribed.kind !== kind) continue;
      const status = planStatus(session?.status ?? null, day, today);
      if (status === 'planned') continue;
      counts.due += 1;
      counts[status] += 1;
    }
  }
  return counts;
}
