import { Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { addDays, fromDateColumn, toDateColumn } from '../common/dates.js';
import { type PageQuery, pageArgs, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrescribedSession } from '../programs/program.schemas.js';
import { type PrescribedSessionRow, ProgramsService } from '../programs/programs.service.js';
import { isPlannedOn, programWeek } from '../programs/schedule.js';
import { DayPlans } from './day-plans.js';
import { performed, type SessionRow, toPerformed } from './performed-session.js';
import { statusFromResults } from './session-status.js';
import type {
  PerformedSession,
  PerformedSessionPage,
  RecordExercise,
  StartSession,
  SubmitSession,
  Today,
  Upcoming,
} from './session.schemas.js';

/** How long the patient app can show each day's plan without a connection. */
const UPCOMING_DAYS = 14;

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly programs: ProgramsService,
    private readonly plans: DayPlans,
  ) {}

  /** One day's sessions. Today in the patient's timezone if no day is given. */
  async day(
    principal: Principal,
    patientId: string,
    day: string | undefined,
    requestId?: string,
  ): Promise<Today> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const date = day ?? (await this.plans.today(patientId));
    const [found] = await this.readDays(patientId, [date]);
    return found!;
  }

  /** Today and the days after it, for a phone to keep while it has no connection. */
  async upcoming(principal: Principal, patientId: string, requestId?: string): Promise<Upcoming> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const today = await this.plans.today(patientId);
    const dates = Array.from({ length: UPCOMING_DAYS }, (_, index) => addDays(today, index));
    return { days: await this.readDays(patientId, dates) };
  }

  private async readDays(patientId: string, dates: string[]): Promise<Today[]> {
    const [program, slots] = await Promise.all([
      this.programs.findCurrent(patientId),
      this.plans.forDays(patientId, dates),
    ]);
    // Most sessions repeat, and each exercise's media link is signed separately.
    const converted = new Map<string, Promise<PrescribedSession>>();
    const toPrescribed = (row: PrescribedSessionRow) => {
      const session = converted.get(row.id) ?? this.programs.toPrescribedSession(row);
      converted.set(row.id, session);
      return session;
    };
    return Promise.all(
      dates.map(async (date) => ({
        date,
        program: program && {
          name: program.name,
          week: programWeek(program, date),
          weeks: program.weeks,
          versionNumber: program.versionNumber,
          publishedAt: program.publishedAt,
        },
        sessions: await Promise.all(
          (slots.get(date) ?? []).map(async ({ prescribed, occurrence, session }) => ({
            prescribed: await toPrescribed(prescribed),
            occurrence,
            performed: session && toPerformed(session),
          })),
        ),
      })),
    );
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
          occurrence: input.occurrence,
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
          occurrence: input.occurrence,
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
          difficulty: input.difficulty,
          comment: input.comment,
        },
        include: performed,
      });
      await this.record('session.submitted', principal, patientId, requestId, tx);
      return toPerformed(submitted);
    });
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
    if (
      !planned ||
      input.occurrence > prescribed.timesPerDay ||
      input.scheduledOn > (await this.plans.today(patientId))
    ) {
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
