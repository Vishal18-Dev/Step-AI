import { Inject, Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { dayInTimezone, fromDateColumn, toDateColumn } from '../common/dates.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { findPrescribable } from '../exercises/prescribable.js';
import type { Prisma } from '../generated/prisma/client.js';
import { mediaView } from '../media/media-links.js';
import { MediaStorage } from '../media/media-storage.js';
import { lockPatient } from '../patients/lock-patient.js';
import { programWeek } from './schedule.js';
import type { NewProgramVersion, PrescribedSession, Program, ProgramHistory } from './program.schemas.js';

@Injectable()
export class ProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorage,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async getCurrent(principal: Principal, patientId: string, requestId?: string): Promise<Program | null> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const program = await this.findCurrent(patientId);
    await this.recordViewed(principal, patientId, requestId);
    return program;
  }

  /** Every version the patient has followed, newest first. */
  async getHistory(
    principal: Principal,
    patientId: string,
    requestId?: string,
  ): Promise<ProgramHistory['items']> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const rows = await this.prisma.programAssignment.findMany({
      where: { patientId },
      orderBy: { programVersion: { versionNumber: 'desc' } },
      include: { programVersion: { include: { createdBy: { select: { displayName: true } } } } },
    });
    await this.recordViewed(principal, patientId, requestId);
    return rows.map(({ programVersion: version, ...assignment }) => ({
      versionId: version.id,
      versionNumber: version.versionNumber,
      name: version.name,
      weeks: version.weeks,
      startsOn: fromDateColumn(assignment.startsOn),
      publishedBy: version.createdBy.displayName,
      publishedAt: assignment.assignedAt.toISOString(),
      current: assignment.endedAt === null,
    }));
  }

  async getVersion(
    principal: Principal,
    patientId: string,
    versionId: string,
    requestId?: string,
  ): Promise<Program> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const program = await this.findAssigned({ patientId, programVersionId: versionId });
    if (!program) throw ApiError.notFound();
    await this.recordViewed(principal, patientId, requestId);
    return program;
  }

  /** Callers must have checked access to the patient. */
  findCurrent(patientId: string): Promise<Program | null> {
    return this.findAssigned({ patientId, endedAt: null });
  }

  private async findAssigned(where: Prisma.ProgramAssignmentWhereInput): Promise<Program | null> {
    const assignment = await this.prisma.programAssignment.findFirst({
      where,
      include: assignedProgram,
    });
    return assignment && this.toProgram(assignment);
  }

  /** The program the patient followed on each assignment, newest first. For working out past days. */
  async findAssignments(patientId: string): Promise<AssignmentRow[]> {
    return this.prisma.programAssignment.findMany({
      where: { patientId },
      orderBy: { assignedAt: 'desc' },
      include: assignedProgram,
    });
  }

  private async toProgram(assignment: AssignmentRow): Promise<Program> {
    const { programVersion: version, patient } = assignment;
    const startsOn = fromDateColumn(assignment.startsOn);
    const today = dayInTimezone(new Date(), patient.timezone);
    return {
      versionId: version.id,
      versionNumber: version.versionNumber,
      name: version.name,
      weeks: version.weeks,
      startsOn,
      currentWeek: programWeek({ startsOn, weeks: version.weeks }, today),
      publishedBy: version.createdBy.displayName,
      publishedAt: assignment.assignedAt.toISOString(),
      sessions: await Promise.all(version.sessions.map((row) => this.toPrescribedSession(row))),
    };
  }

  /**
   * Publishes a new version and makes it the one the patient follows. Earlier versions, and the
   * sessions recorded against them, stay exactly as they were.
   */
  async publish(
    principal: Principal & { clinicianId: string },
    patientId: string,
    input: NewProgramVersion,
    requestId?: string,
  ): Promise<Program> {
    await this.access.assertCanAccess(principal, patientId, requestId);

    await this.prisma.$transaction(async (tx) => {
      await lockPatient(tx, patientId);
      await this.assertStillCurrent(tx, patientId, input.replacesVersionId);
      await this.assertPrescribable(tx, input);

      const program = await tx.program.upsert({ where: { patientId }, create: { patientId }, update: {} });
      const newest = await tx.programVersion.aggregate({
        where: { programId: program.id },
        _max: { versionNumber: true },
      });
      const version = await tx.programVersion.create({
        data: {
          programId: program.id,
          versionNumber: (newest._max.versionNumber ?? 0) + 1,
          name: input.name,
          weeks: input.weeks,
          createdById: principal.clinicianId,
          sessions: {
            create: input.sessions.map(({ exercises, ...session }) => ({
              ...session,
              exercises: { create: exercises.map((item, index) => ({ ...item, position: index + 1 })) },
            })),
          },
        },
      });

      const now = new Date();
      // From here on the database refuses any change to this version.
      await tx.programVersion.update({ where: { id: version.id }, data: { publishedAt: now } });
      await tx.programAssignment.updateMany({ where: { patientId, endedAt: null }, data: { endedAt: now } });
      await tx.programAssignment.create({
        data: {
          patientId,
          programVersionId: version.id,
          startsOn: toDateColumn(input.startsOn),
          assignedAt: now,
        },
      });
      await this.audit.record(
        {
          action: 'program.published',
          actorUserId: principal.userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
    });

    const program = await this.findCurrent(patientId);
    if (!program) throw new Error('The program that was just published is missing');
    return program;
  }

  async toPrescribedSession(row: PrescribedSessionRow): Promise<PrescribedSession> {
    return {
      id: row.id,
      name: row.name,
      kind: row.kind,
      timesPerDay: row.timesPerDay,
      weekdays: row.weekdays,
      fromWeek: row.fromWeek,
      toWeek: row.toWeek,
      exercises: await Promise.all(
        row.exercises.map(async ({ exerciseVersion: version, ...item }) => ({
          id: item.id,
          exerciseId: version.exerciseId,
          exerciseVersionId: version.id,
          name: version.name,
          instructions: version.instructions,
          precautions: version.precautions,
          media: await mediaView(this.storage, version),
          isPlaceholder: version.isPlaceholder,
          sets: item.sets,
          repetitions: item.repetitions,
          durationSeconds: item.durationSeconds,
          restSeconds: item.restSeconds,
          intensity: item.intensity,
        })),
      ),
    };
  }

  private async recordViewed(principal: Principal, patientId: string, requestId?: string): Promise<void> {
    await this.audit.record({
      action: 'program.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId,
    });
  }

  /** Stops a clinician from silently replacing a version that a colleague published meanwhile. */
  private async assertStillCurrent(
    tx: Prisma.TransactionClient,
    patientId: string,
    expected: string | null,
  ): Promise<void> {
    const current = await tx.programAssignment.findFirst({ where: { patientId, endedAt: null } });
    if ((current?.programVersionId ?? null) !== expected) {
      throw ApiError.conflict('PROGRAM_CHANGED', 'The program changed after it was opened.');
    }
  }

  private async assertPrescribable(tx: Prisma.TransactionClient, input: NewProgramVersion): Promise<void> {
    const ids = new Set(
      input.sessions.flatMap((session) => session.exercises.map((item) => item.exerciseVersionId)),
    );
    const allowed = new Set((await findPrescribable(tx, this.env)).map(({ id }) => id));
    if ([...ids].some((id) => !allowed.has(id))) {
      throw ApiError.conflict(
        'EXERCISE_NOT_APPROVED',
        'Only the newest approved version of an exercise can be prescribed.',
      );
    }
  }
}

export const sessionsWithExercises = {
  orderBy: [{ fromWeek: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  include: {
    exercises: {
      orderBy: { position: 'asc' },
      include: { exerciseVersion: { include: { media: true } } },
    },
  },
} satisfies Prisma.ProgramVersion$sessionsArgs;

const assignedProgram = {
  patient: { select: { timezone: true, user: { select: { createdAt: true } } } },
  programVersion: {
    include: { sessions: sessionsWithExercises, createdBy: { select: { displayName: true } } },
  },
} satisfies Prisma.ProgramAssignmentInclude;

export type AssignmentRow = Prisma.ProgramAssignmentGetPayload<{ include: typeof assignedProgram }>;
export type PrescribedSessionRow = AssignmentRow['programVersion']['sessions'][number];
