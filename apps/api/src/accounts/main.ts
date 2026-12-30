import { parseArgs } from 'node:util';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { loadEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { AccountCodesService } from './account-codes.service.js';
import { Accounts } from './accounts.js';

const USAGE = `Usage: pnpm accounts <command>

  invite-clinician --name <name> [--approver]
                                       a link for a new account, valid for 7 days
  set-approver <email> yes|no          who may approve exercises
  deactivate <email>                   signs the person out and blocks them
  reactivate <email>
  reset-sign-in <email>                a code for a new password, and a new authenticator app
  transfer-patients <from> <to>        moves all patients to another clinician
  export-patient <patient id>          prints everything stored about a patient

Links and codes are shown once. Check who you give them to: they work for whoever has them.`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    approver: { type: 'boolean', default: false },
  },
});
const [command, first = '', second = ''] = positionals;

const env = loadEnv();
const prisma = new PrismaService(env);
const audit = new AuditService(prisma);
const accounts = new Accounts(prisma, audit);
const codes = new AccountCodesService(prisma, audit, env);

const commands: Record<string, () => Promise<string>> = {
  'invite-clinician': async () => {
    const name = z.string().trim().min(1).max(120).parse(values.name);
    const { code } = await codes.inviteClinician({ name, canApproveExercises: values.approver });
    return `Open this within 7 days to create the account:\n${env.WEB_ORIGIN}/join#${code}`;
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
  'reset-sign-in': async () => {
    const { code } = await codes.createReset(await accounts.userIdOf(first), { resetsTwoFactor: true });
    return `Within 24 hours, enter this code in the app or at ${env.WEB_ORIGIN}/reset-password\n${code}`;
  },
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
