import { Inject, Injectable } from '@nestjs/common';
import { PatientAccessService } from '../access/patient-access.service.js';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { fromDateColumn, toDateColumn } from '../common/dates.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { findPrescribable } from '../exercises/prescribable.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockPatient } from '../patients/lock-patient.js';
import type { NewProgramVersion, PrescribedSession, Program } from './program.schemas.js';

@Injectable()
export class ProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async getCurrent(principal: Principal, patientId: string, requestId?: string): Promise<Program | null> {
    await this.access.assertCanAccess(principal, patientId, requestId);
    const program = await this.findCurrent(patientId);
    await this.audit.record({
      action: 'program.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId,
    });
    return program;
  }

  /** Callers must have checked access to the patient. */
  async findCurrent(patientId: string): Promise<Program | null> {
    const assignment = await this.prisma.programAssignment.findFirst({
      where: { patientId, endedAt: null },
      include: { programVersion: { include: { sessions: sessionsWithExercises } } },
    });
    if (!assignment) return null;
    const { programVersion: version } = assignment;
    return {
      versionId: version.id,
      versionNumber: version.versionNumber,
      name: version.name,
      weeks: version.weeks,
      startsOn: fromDateColumn(assignment.startsOn),
      sessions: version.sessions.map(toPrescribedSession),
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
  include: { exercises: { orderBy: { position: 'asc' }, include: { exerciseVersion: true } } },
} satisfies Prisma.ProgramVersion$sessionsArgs;

type SessionRow = Prisma.PrescribedSessionGetPayload<{ include: typeof sessionsWithExercises.include }>;

export function toPrescribedSession(row: SessionRow): PrescribedSession {
  return {
    id: row.id,
    name: row.name,
    weekdays: row.weekdays,
    fromWeek: row.fromWeek,
    toWeek: row.toWeek,
    exercises: row.exercises.map((item) => ({
      id: item.id,
      name: item.exerciseVersion.name,
      instructions: item.exerciseVersion.instructions,
      precautions: item.exerciseVersion.precautions,
      isPlaceholder: item.exerciseVersion.isPlaceholder,
      sets: item.sets,
      repetitions: item.repetitions,
      durationSeconds: item.durationSeconds,
      restSeconds: item.restSeconds,
      intensity: item.intensity,
    })),
  };
}
