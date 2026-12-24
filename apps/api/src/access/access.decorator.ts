import { SetMetadata } from '@nestjs/common';
import type { Role } from '../generated/prisma/enums.js';

export type AccessPolicy =
  { kind: 'public' } | { kind: 'roles'; roles: readonly Role[]; beforeTwoFactor: boolean };

export const ACCESS_POLICY = 'step-ai:access-policy';

/** Anyone may call this route, signed in or not. */
export const Public = () => SetMetadata(ACCESS_POLICY, { kind: 'public' } satisfies AccessPolicy);

/**
 * Only these roles may call this route. This decides who may ask, not which records they get:
 * handlers must still scope patient data with PatientAccessService.
 */
export const AllowRoles = (...roles: [Role, ...Role[]]) =>
  SetMetadata(ACCESS_POLICY, { kind: 'roles', roles, beforeTwoFactor: false } satisfies AccessPolicy);

/** Any signed-in user, including staff who have not set up their authenticator app yet. */
export const AllowAnySignedIn = () =>
  SetMetadata(ACCESS_POLICY, {
    kind: 'roles',
    roles: ['patient', 'clinician', 'admin'],
    beforeTwoFactor: true,
  } satisfies AccessPolicy);
