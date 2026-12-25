import type { Prisma } from '../generated/prisma/client.js';

/** Makes changes to one patient's invitation or program wait for each other. */
export async function lockPatient(tx: Prisma.TransactionClient, patientId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM patient_profiles WHERE id = ${patientId}::uuid FOR UPDATE`;
}
