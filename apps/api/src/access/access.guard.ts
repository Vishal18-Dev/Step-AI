import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import { AUTH, type Auth } from '../auth/auth.js';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { ACCESS_POLICY, type AccessPolicy } from './access.decorator.js';
import type { AuthenticatedRequest, Principal } from './principal.js';

/** Runs on every route. A route without an access policy is refused. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<AccessPolicy | undefined>(ACCESS_POLICY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!policy) throw ApiError.forbidden();
    if (policy.kind === 'public') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    this.assertSameSite(request);
    const principal = await this.loadPrincipal(request);
    if (!principal) throw ApiError.unauthenticated();
    if (!policy.roles.includes(principal.role)) throw ApiError.forbidden();

    const isStaff = principal.role !== 'patient';
    if (isStaff && !principal.twoFactorEnabled && !policy.beforeTwoFactor) {
      throw ApiError.twoFactorSetupRequired();
    }

    request.principal = principal;
    return true;
  }

  /** Stops another website from making changes with a clinician's session cookie. */
  private assertSameSite(request: AuthenticatedRequest): void {
    const changesData = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
    const usesCookie = !request.headers.authorization;
    if (changesData && usesCookie && request.headers.origin !== new URL(this.env.WEB_ORIGIN).origin) {
      throw ApiError.forbidden();
    }
  }

  private async loadPrincipal(request: AuthenticatedRequest): Promise<Principal | null> {
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) return null;

    // Role and deactivation are read fresh, so a change applies to sessions that already exist.
    const user = await this.prisma.user.findUnique({
      where: { id: session.user.id, deactivatedAt: null },
      select: {
        id: true,
        name: true,
        role: true,
        twoFactorEnabled: true,
        patientProfile: { select: { id: true } },
        clinicianProfile: { select: { id: true, canApproveExercises: true } },
      },
    });
    if (!user) return null;

    return {
      userId: user.id,
      name: user.name,
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
      patientId: user.patientProfile?.id ?? null,
      clinicianId: user.clinicianProfile?.id ?? null,
      canApproveExercises: user.clinicianProfile?.canApproveExercises ?? false,
    };
  }
}
