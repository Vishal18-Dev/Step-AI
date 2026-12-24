import { z } from 'zod';

export const patientSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
    timezone: z.string().meta({ description: 'IANA timezone name' }),
    activated: z.boolean().meta({ description: 'Whether the patient has a sign-in account' }),
  })
  .meta({ id: 'Patient' });

export const patientPageSchema = z
  .object({ items: z.array(patientSchema), nextCursor: z.uuid().nullable() })
  .meta({ id: 'PatientPage' });

export type Patient = z.infer<typeof patientSchema>;
export type PatientPage = z.infer<typeof patientPageSchema>;
