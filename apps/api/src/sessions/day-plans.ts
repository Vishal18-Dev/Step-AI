import { Injectable } from '@nestjs/common';
import { dayInTimezone, fromDateColumn, toDateColumn } from '../common/dates.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  type AssignmentRow,
  type PrescribedSessionRow,
  ProgramsService,
} from '../programs/programs.service.js';
import { isPlannedOn } from '../programs/schedule.js';
import { performed, type SessionRow } from './performed-session.js';

/** Works out what a patient's days hold. Callers must already have checked access to the patient. */
@Injectable()
export class DayPlans {
  constructor(
    private readonly prisma: PrismaService,
    private readonly programs: ProgramsService,
  ) {}

  /** The calendar day it is now for this patient. */
  async today(patientId: string): Promise<string> {
    const { timezone } = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      select: { timezone: true },
    });
    return dayInTimezone(new Date(), timezone);
  }

  /**
   * What each day holds: everything that was started, then what the program planned and nobody started.
   * A day follows the version that was assigned at its end, unless the patient had already started
   * an earlier one that day. Then they finish that one and the newer version begins the day after.
   * Otherwise they could be asked to exercise twice. Nothing is planned before the patient has an
   * account, because they could not have seen it.
   */
  async forDays(patientId: string, days: string[]): Promise<Map<string, Slot[]>> {
    const [assignments, started] = await Promise.all([
      this.programs.findAssignments(patientId),
      this.prisma.exerciseSession.findMany({
        where: { patientId, scheduledOn: { in: days.map(toDateColumn) } },
        include: performed,
        orderBy: { startReceivedAt: 'asc' },
      }),
    ]);

    return new Map(
      days.map((day): [string, Slot[]] => {
        const sessions = started.filter((session) => fromDateColumn(session.scheduledOn) === day);
        const startedVersion = sessions[0]?.prescribedSession.programVersionId;
        const assignment = assignments.find(
          ({ programVersionId, assignedAt, patient }) =>
            patient.user !== null &&
            dayInTimezone(patient.user.createdAt, patient.timezone) <= day &&
            (startedVersion === undefined || programVersionId === startedVersion) &&
            dayInTimezone(assignedAt, patient.timezone) <= day,
        );
        const planned = assignment ? plannedSlots(assignment, day) : [];
        const isStarted = (slot: Slot) =>
          sessions.some(
            (session) =>
              session.prescribedSessionId === slot.prescribed.id && session.occurrence === slot.occurrence,
          );
        return [
          day,
          [
            ...sessions.map((session) => ({
              prescribed: session.prescribedSession,
              occurrence: session.occurrence,
              session,
            })),
            ...planned.filter((slot) => !isStarted(slot)),
          ],
        ];
      }),
    );
  }
}

export interface Slot {
  prescribed: PrescribedSessionRow;
  occurrence: number;
  session: SessionRow | null;
}

function plannedSlots({ startsOn, programVersion }: AssignmentRow, day: string): Slot[] {
  const program = { startsOn: fromDateColumn(startsOn), weeks: programVersion.weeks };
  return programVersion.sessions
    .filter((prescribed) => isPlannedOn(program, prescribed, day))
    .flatMap((prescribed) =>
      Array.from({ length: prescribed.timesPerDay }, (_, index) => ({
        prescribed,
        occurrence: index + 1,
        session: null,
      })),
    );
}
