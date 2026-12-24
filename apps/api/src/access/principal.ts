import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import type { Role } from '../generated/prisma/enums.js';

/** The signed-in person, loaded from the database on every request. */
export interface Principal {
  userId: string;
  name: string;
  role: Role;
  twoFactorEnabled: boolean;
  patientId: string | null;
  clinicianId: string | null;
  canApproveExercises: boolean;
}

export type AuthenticatedRequest = Request & { principal?: Principal };

export const CurrentPrincipal = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { principal } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!principal) throw new Error('CurrentPrincipal used on a route without a signed-in user');
  return principal;
});

/** For routes that only clinicians may call. Fails if the account has no clinician profile. */
export function requireClinician(principal: Principal): Principal & { clinicianId: string } {
  if (!principal.clinicianId) throw ApiError.forbidden();
  return { ...principal, clinicianId: principal.clinicianId };
}
