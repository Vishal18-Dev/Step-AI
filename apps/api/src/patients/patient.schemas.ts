import { z } from 'zod';
import { timezoneSchema } from '../common/dates.js';
import { pageQuerySchema } from '../common/pagination.js';

export const patientSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
    timezone: z.string().meta({ description: 'IANA timezone name' }),
    account: z
      .enum(['active', 'invited', 'invitation_expired', 'not_invited'])
      .meta({ description: 'How far the patient has got with creating their account' }),
  })
  .meta({ id: 'Patient' });

export const patientPageSchema = z
  .object({ items: z.array(patientSchema), nextCursor: z.uuid().nullable() })
  .meta({ id: 'PatientPage' });

export const patientQuerySchema = pageQuerySchema.extend({
  search: z.string().trim().min(1).max(120).optional(),
});

export const newPatientSchema = z
  .object({ displayName: z.string().trim().min(1).max(120), timezone: timezoneSchema })
  .meta({ id: 'NewPatient' });

export type PatientQuery = z.infer<typeof patientQuerySchema>;
export type NewPatient = z.infer<typeof newPatientSchema>;
export type Patient = z.infer<typeof patientSchema>;
export type PatientPage = z.infer<typeof patientPageSchema>;
