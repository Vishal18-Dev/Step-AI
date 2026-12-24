import { hashPassword } from 'better-auth/crypto';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Role } from '../generated/prisma/enums.js';

/** Made-up people only. `.example` addresses can never reach a real inbox. */
export const SYNTHETIC = {
  admin: { email: 'admin@step-ai.example', name: 'Test Admin' },
  clinicianA: { email: 'clinician.a@step-ai.example', name: 'Test Clinician A' },
  clinicianB: { email: 'clinician.b@step-ai.example', name: 'Test Clinician B' },
  patientA: { email: 'patient.a@step-ai.example', name: 'Test Patient A' },
  patientB: { email: 'patient.b@step-ai.example', name: 'Test Patient B' },
} as const;

/**
 * Clinician A cares for patient A and may approve exercises. Clinician B cares for patient B.
 * One patient is not activated.
 */
export async function createSyntheticData(prisma: PrismaClient, password: string) {
  const passwordHash = await hashPassword(password);

  const createUser = async (person: { email: string; name: string }, role: Role) => {
    const user = await prisma.user.create({ data: { ...person, role, emailVerified: true } });
    await prisma.account.create({
      data: { userId: user.id, accountId: user.id, providerId: 'credential', password: passwordHash },
    });
    return user;
  };
  const createClinician = async (person: { email: string; name: string }, canApproveExercises = false) => {
    const user = await createUser(person, 'clinician');
    return prisma.clinicianProfile.create({
      data: { userId: user.id, displayName: person.name, canApproveExercises },
    });
  };
  const createPatient = async (person: { email: string; name: string }) => {
    const user = await createUser(person, 'patient');
    return prisma.patientProfile.create({
      data: { userId: user.id, displayName: person.name, timezone: 'Asia/Kolkata' },
    });
  };

  const admin = await createUser(SYNTHETIC.admin, 'admin');
  const clinicianA = await createClinician(SYNTHETIC.clinicianA, true);
  const clinicianB = await createClinician(SYNTHETIC.clinicianB);
  const patientA = await createPatient(SYNTHETIC.patientA);
  const patientB = await createPatient(SYNTHETIC.patientB);
  const patientNotActivated = await prisma.patientProfile.create({
    data: { displayName: 'Test Patient C (not activated)', timezone: 'Asia/Kolkata' },
  });

  await prisma.patientAssignment.createMany({
    data: [
      { clinicianId: clinicianA.id, patientId: patientA.id },
      { clinicianId: clinicianA.id, patientId: patientNotActivated.id },
      { clinicianId: clinicianB.id, patientId: patientB.id },
    ],
  });
  // Not a real exercise. A physiotherapist must supply and approve the actual library.
  const placeholder = await prisma.exercise.create({
    data: {
      versions: {
        create: {
          versionNumber: 1,
          name: 'Placeholder exercise',
          instructions: 'Placeholder text. A physiotherapist will supply the real instructions.',
          isPlaceholder: true,
          approvedAt: new Date(),
        },
      },
    },
    include: { versions: true },
  });

  return {
    placeholderVersionId: placeholder.versions[0]?.id ?? '',
    admin,
    clinicianA,
    clinicianB,
    patientA,
    patientB,
    patientNotActivated,
  };
}
