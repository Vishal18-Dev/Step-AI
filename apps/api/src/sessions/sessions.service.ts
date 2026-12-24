import { Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { dayInTimezone, fromDateColumn, toDateColumn } from '../common/dates.js';
import { type PageQuery, pageArgs, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ProgramsService, sessionsWithExercises, toPrescribedSession } from '../programs/programs.service.js';
import { isPlannedOn, programWeek } from '../programs/schedule.js';
import { statusFromResults } from './session-status.js';
import type {
  PerformedSession,
  PerformedSessionPage,
  RecordExercise,
  StartSession,
  SubmitSession,
  Today,
} from './session.schemas.js';

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly programs: ProgramsService,
  ) {}

  async today(principal: Principal, patientId: string, requestId?: string): Promise<Today> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const date = await this.todayFor(patientId);
    const program = await this.programs.findCurrent(patientId);
    const started = await this.prisma.exerciseSession.findMany({
      where: { patientId, scheduledOn: toDateColumn(date) },
      include: performed,
      orderBy: { startReceivedAt: 'asc' },
    });

    // If the program changed after the patient began today, they finish what they started and the new
    // version begins the next day. Otherwise they could be asked to exercise twice.
    const beganEarlierVersion = started.some(
      (session) => session.prescribedSession.programVersionId !== program?.versionId,
    );
    const planned =
      program && !beganEarlierVersion
        ? program.sessions.filter((session) => isPlannedOn(program, session, date))
        : [];
    const notStarted = planned.filter(
      (session) => !started.some((row) => row.prescribedSessionId === session.id),
    );

    return {
      date,
      program: program && {
        name: program.name,
        week: programWeek(program, date),
        weeks: program.weeks,
      },
      sessions: [
        ...started.map((row) => ({
          prescribed: toPrescribedSession(row.prescribedSession),
          performed: toPerformed(row),
        })),
        ...notStarted.map((prescribed) => ({ prescribed, performed: null })),
      ],
    };
  }

  async list(
    principal: Principal,
    patientId: string,
    query: PageQuery,
    requestId?: string,
  ): Promise<PerformedSessionPage> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const rows = await this.prisma.exerciseSession.findMany({
      where: { patientId },
      include: performed,
      orderBy: [{ scheduledOn: 'desc' }, { id: 'asc' }],
      ...pageArgs(query),
    });
    await this.record('session.listed', principal, patientId, requestId);
    return toPage(rows.map(toPerformed), query);
  }

  async start(
    principal: Principal,
    patientId: string,
    input: StartSession,
    requestId?: string,
  ): Promise<PerformedSession> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    await this.assertWasPlanned(patientId, input);

    return this.prisma.$transaction(async (tx) => {
      // Does nothing if this id, or this patient's session for the same day, is already there.
      const { count } = await tx.exerciseSession.createMany({
        data: {
          id: input.id,
          patientId,
          prescribedSessionId: input.prescribedSessionId,
          scheduledOn: toDateColumn(input.scheduledOn),
          startedAt: input.startedAt,
        },
        skipDuplicates: true,
      });
      const session = await tx.exerciseSession.findFirst({
        where: {
          id: input.id,
          patientId,
          prescribedSessionId: input.prescribedSessionId,
          scheduledOn: toDateColumn(input.scheduledOn),
        },
        include: performed,
      });
      if (!session) {
        throw ApiError.conflict('SESSION_ALREADY_STARTED', 'This session was already started.');
      }
      if (count > 0) await this.record('session.started', principal, patientId, requestId, tx);
      return toPerformed(session);
    });
  }

  async recordExercise(
    principal: Principal,
    patientId: string,
    sessionId: string,
    input: RecordExercise,
    requestId?: string,
  ): Promise<PerformedSession> {
    await this.access.assertCanAccess(principal, patientId, requestId);

    return this.prisma.$transaction(async (tx) => {
      const session = await lockSession(tx, patientId, sessionId);
      const earlier = await tx.exerciseRecord.findUnique({ where: { id: input.id } });
      if (earlier) {
        const isRepeat =
          earlier.sessionId === sessionId &&
          earlier.prescribedExerciseId === input.prescribedExerciseId &&
          earlier.result === input.result;
        if (!isRepeat) throw ApiError.conflict('ID_ALREADY_USED', 'This id was used for something else.');
        return toPerformed(session);
      }
      if (session.submittedAt) {
        throw ApiError.conflict('SESSION_SUBMITTED', 'This session was already submitted.');
      }
      const belongs = session.prescribedSession.exercises.some(
        (item) => item.id === input.prescribedExerciseId,
      );
      if (!belongs) throw ApiError.notFound();

      await tx.exerciseRecord.create({ data: { ...input, sessionId } });
      return toPerformed(
        await tx.exerciseSession.findUniqueOrThrow({ where: { id: sessionId }, include: performed }),
      );
    });
  }

  /** The patient's explicit confirmation. Nothing else ever finishes a session. */
  async submit(
    principal: Principal,
    patientId: string,
    sessionId: string,
    input: SubmitSession,
    requestId?: string,
  ): Promise<PerformedSession> {
    await this.access.assertCanAccess(principal, patientId, requestId);

    return this.prisma.$transaction(async (tx) => {
      const session = await lockSession(tx, patientId, sessionId);
      if (session.submittedAt) return toPerformed(session);

      const results = toPerformed(session).exercises.map((exercise) => exercise.result);
      const answered = results.filter((result) => result !== null);
      if (answered.length !== results.length) {
        throw ApiError.conflict('EXERCISES_NOT_RECORDED', 'Every exercise needs an answer first.');
      }
      const submitted = await tx.exerciseSession.update({
        where: { id: sessionId },
        data: {
          status: statusFromResults(answered),
          submittedAt: input.submittedAt,
          submitReceivedAt: new Date(),
        },
        include: performed,
      });
      await this.record('session.submitted', principal, patientId, requestId, tx);
      return toPerformed(submitted);
    });
  }

  private async todayFor(patientId: string): Promise<string> {
    const { timezone } = await this.prisma.patientProfile.findUniqueOrThrow({
      where: { id: patientId },
      select: { timezone: true },
    });
    return dayInTimezone(new Date(), timezone);
  }

  /**
   * Accepts any version that was ever assigned to this patient, not only the current one: a phone may
   * have been offline when the program changed. Late sessions are accepted for the same reason.
   */
  private async assertWasPlanned(patientId: string, input: StartSession): Promise<void> {
    const prescribed = await this.prisma.prescribedSession.findUnique({
      where: { id: input.prescribedSessionId },
      include: { programVersion: { include: { assignments: { where: { patientId } } } } },
    });
    const assignments = prescribed?.programVersion.assignments ?? [];
    if (!prescribed || assignments.length === 0) throw ApiError.notFound();

    const { weeks } = prescribed.programVersion;
    const planned = assignments.some((assignment) =>
      isPlannedOn({ startsOn: fromDateColumn(assignment.startsOn), weeks }, prescribed, input.scheduledOn),
    );
    if (!planned || input.scheduledOn > (await this.todayFor(patientId))) {
      throw ApiError.conflict('NOT_PLANNED', 'This session is not planned for that day.');
    }
  }

  private record(
    action: 'session.started' | 'session.submitted' | 'session.listed',
    principal: Principal,
    patientId: string,
    requestId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    return this.audit.record(
      { action, actorUserId: principal.userId, targetType: 'patient', targetId: patientId, requestId },
      tx,
    );
  }
}

const performed = {
  prescribedSession: {
    include: {
      ...sessionsWithExercises.include,
      programVersion: { select: { versionNumber: true } },
    },
  },
  records: { orderBy: { sequence: 'asc' } },
} satisfies Prisma.ExerciseSessionInclude;

type SessionRow = Prisma.ExerciseSessionGetPayload<{ include: typeof performed }>;

/** Holds the session until the transaction ends, so an answer cannot slip in while it is submitted. */
async function lockSession(
  tx: Prisma.TransactionClient,
  patientId: string,
  sessionId: string,
): Promise<SessionRow> {
  await tx.$queryRaw`SELECT 1 FROM exercise_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
  const session = await tx.exerciseSession.findFirst({
    where: { id: sessionId, patientId },
    include: performed,
  });
  if (!session) throw ApiError.notFound();
  return session;
}

function toPerformed(row: SessionRow): PerformedSession {
  // Records are in the order received, so the last answer for each exercise wins.
  const results = new Map(row.records.map((record) => [record.prescribedExerciseId, record.result]));
  return {
    id: row.id,
    prescribedSessionId: row.prescribedSessionId,
    name: row.prescribedSession.name,
    programVersionNumber: row.prescribedSession.programVersion.versionNumber,
    scheduledOn: fromDateColumn(row.scheduledOn),
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    exercises: row.prescribedSession.exercises.map((item) => ({
      prescribedExerciseId: item.id,
      name: item.exerciseVersion.name,
      result: results.get(item.id) ?? null,
    })),
  };
}
