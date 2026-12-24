import { Global, Module } from '@nestjs/common';
import { APP_GUARD, DiscoveryModule } from '@nestjs/core';
import { AccessPolicyCheck } from './access-policy.check.js';
import { AccessGuard } from './access.guard.js';
import { PatientAccessService } from './patient-access.service.js';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [{ provide: APP_GUARD, useClass: AccessGuard }, AccessPolicyCheck, PatientAccessService],
  exports: [PatientAccessService],
})
export class AccessModule {}
