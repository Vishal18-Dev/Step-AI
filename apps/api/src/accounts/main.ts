import { parseArgs } from 'node:util';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { loadEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { Accounts } from './accounts.js';

const USAGE = `Usage: pnpm accounts <command>

  add-clinician --email <email> --name <name> [--approver]
  set-approver <email> yes|no          who may approve exercises
  deactivate <email>                   signs the person out and blocks them
  reactivate <email>
  reset-sign-in <email>                new password, and a new authenticator app for staff
  transfer-patients <from> <to>        moves all patients to another clinician
  export-patient <patient id>          prints everything stored about a patient

Passwords are shown once. Hand them over in person or by phone, not by email.`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    approver: { type: 'boolean', default: false },
  },
});
const [command, first = '', second = ''] = positionals;

const prisma = new PrismaService(loadEnv());
const accounts = new Accounts(prisma, new AuditService(prisma));

const commands: Record<string, () => Promise<string>> = {
  'add-clinician': async () => {
    const input = z
      .object({ email: z.email().max(254), name: z.string().trim().min(1).max(120) })
      .parse(values);
    const password = await accounts.addClinician({ ...input, canApproveExercises: values.approver });
    return `Created. Password: ${password}`;
  },
  'set-approver': async () => {
    if (second !== 'yes' && second !== 'no') throw new Error('Say yes or no after the email.');
    await accounts.setApprover(first, second === 'yes');
    return second === 'yes' ? 'They can approve exercises now.' : 'They can no longer approve exercises.';
  },
  deactivate: async () => {
    await accounts.setActive(first, false);
    return 'Signed out and blocked.';
  },
  reactivate: async () => {
    await accounts.setActive(first, true);
    return 'They can sign in again.';
  },
  'reset-sign-in': async () => `New password: ${await accounts.resetSignIn(first)}`,
  'transfer-patients': async () => `Patients moved: ${await accounts.transferPatients(first, second)}`,
  'export-patient': async () => JSON.stringify(await accounts.exportPatient(z.uuid().parse(first)), null, 2),
};

try {
  const run = commands[command ?? ''];
  if (run) {
    console.log(await run());
  } else {
    console.error(USAGE);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(
    error instanceof z.ZodError ? z.prettifyError(error) : error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
