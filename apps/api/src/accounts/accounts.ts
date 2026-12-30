import type { AuditEntry, AuditService } from '../audit/audit.service.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * What an operator can do to accounts, from a command on the server. Only `setActive` is also on the
 * website, so no signed-in person can give themselves more access. Every change is in the audit log.
 */
export class Accounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async setApprover(email: string, canApproveExercises: boolean): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { userId } = await findClinician(tx, email);
      await tx.clinicianProfile.update({ where: { userId }, data: { canApproveExercises } });
      await this.audit.record(
        { action: 'account.approver_changed', targetType: 'user', targetId: userId },
        tx,
      );
    });
  }

  /** Works at once, also for someone who is signed in. Their history stays. */
  async setActive(
    email: string,
    isActive: boolean,
    origin: Pick<AuditEntry, 'actorUserId' | 'requestId'> = {},
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { id } = await findUser(tx, email);
      await tx.user.update({ where: { id }, data: { deactivatedAt: isActive ? null : new Date() } });
      if (!isActive) await tx.session.deleteMany({ where: { userId: id } });
      await this.audit.record(
        {
          action: isActive ? 'account.reactivated' : 'account.deactivated',
          targetType: 'user',
          targetId: id,
          ...origin,
        },
        tx,
      );
    });
  }

  /** The account to create a reset code for. */
  async userIdOf(email: string): Promise<string> {
    return (await findUser(this.prisma, email)).id;
  }

  /** Moves every patient of one clinician to another, such as when someone leaves. */
  async transferPatients(fromEmail: string, toEmail: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const [from, to] = [await findClinician(tx, fromEmail), await findClinician(tx, toEmail)];
      if (from.id === to.id) throw new Error('Name two different clinicians.');
      const open = { endedAt: null };
      const moving = await tx.patientAssignment.findMany({ where: { clinicianId: from.id, ...open } });
      await tx.patientAssignment.updateMany({
        where: { clinicianId: from.id, ...open },
        data: { endedAt: new Date() },
      });
      for (const { patientId } of moving) {
        const already = await tx.patientAssignment.count({
          where: { patientId, clinicianId: to.id, ...open },
        });
        if (!already) await tx.patientAssignment.create({ data: { patientId, clinicianId: to.id } });
        await this.audit.record(
          { action: 'patient.transferred', targetType: 'patient', targetId: patientId },
          tx,
        );
      }
      return moving.length;
    });
  }

  /** Everything stored about a patient, for when they ask for a copy. Holds no passwords or codes. */
  async exportPatient(patientId: string): Promise<object> {
    const patient = await this.prisma.patientProfile.findUnique({
      where: { id: patientId },
      include: {
        user: {
          select: {
            email: true,
            createdAt: true,
            sessions: { select: { createdAt: true, ipAddress: true, userAgent: true } },
          },
        },
        assignments: {
          select: { startedAt: true, endedAt: true, clinician: { select: { displayName: true } } },
        },
        privacyAcceptances: true,
        programAssignments: {
          include: {
            programVersion: {
              include: {
                sessions: {
                  include: { exercises: { include: { exerciseVersion: { select: { name: true } } } } },
                },
              },
            },
          },
        },
        exerciseSessions: { include: { records: true } },
        discomfortReports: { include: { review: true } },
      },
    });
    if (!patient) throw new Error('There is no patient with that id.');
    await this.audit.record({ action: 'patient.exported', targetType: 'patient', targetId: patientId });
    const accessLog = await this.prisma.auditLog.findMany({
      where: { targetType: 'patient', targetId: patientId },
      select: { occurredAt: true, action: true },
      orderBy: { id: 'asc' },
    });
    return { exportedAt: new Date(), patient, accessLog };
  }
}

async function findUser(tx: Prisma.TransactionClient, email: string) {
  const user = await tx.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw new Error(`No account has the email ${email}.`);
  return user;
}

async function findClinician(tx: Prisma.TransactionClient, email: string) {
  const clinician = await tx.clinicianProfile.findFirst({ where: { user: { email: email.toLowerCase() } } });
  if (!clinician) throw new Error(`No clinician has the email ${email}.`);
  return clinician;
}
