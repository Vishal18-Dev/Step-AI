import { randomBytes } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { AuditService } from '../audit/audit.service.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const newPassword = () => randomBytes(15).toString('base64url');

/**
 * What an operator can do to accounts, from a command on the server. There is no web page for it, so
 * no signed-in person can give themselves more access. Every change is in the audit log.
 */
export class Accounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Returns a password to hand over. The clinician must then set up an authenticator app. */
  async addClinician(input: { email: string; name: string; canApproveExercises: boolean }): Promise<string> {
    const email = input.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new Error('That email already has an account.');
    }
    const password = newPassword();
    const hash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          name: input.name,
          role: 'clinician',
          clinicianProfile: {
            create: { displayName: input.name, canApproveExercises: input.canApproveExercises },
          },
        },
      });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: 'credential', password: hash },
      });
      await this.audit.record({ action: 'account.created', targetType: 'user', targetId: user.id }, tx);
    });
    return password;
  }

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
  async setActive(email: string, isActive: boolean): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { id } = await findUser(tx, email);
      await tx.user.update({ where: { id }, data: { deactivatedAt: isActive ? null : new Date() } });
      if (!isActive) await tx.session.deleteMany({ where: { userId: id } });
      await this.audit.record(
        {
          action: isActive ? 'account.reactivated' : 'account.deactivated',
          targetType: 'user',
          targetId: id,
        },
        tx,
      );
    });
  }

  /**
   * For a lost password or authenticator app. Signs the person out everywhere and returns a new
   * password to hand over. Check who is asking first: this is as good as their old password.
   */
  async resetSignIn(email: string): Promise<string> {
    const password = newPassword();
    const hash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      const { id } = await findUser(tx, email);
      await tx.account.updateMany({
        where: { userId: id, providerId: 'credential' },
        data: { password: hash },
      });
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.twoFactor.deleteMany({ where: { userId: id } });
      await tx.user.update({ where: { id }, data: { twoFactorEnabled: false } });
      await this.audit.record({ action: 'account.sign_in_reset', targetType: 'user', targetId: id }, tx);
    });
    return password;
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
