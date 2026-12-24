import { Global, Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ENV } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { AUTH, createAuth } from './auth.js';

@Global()
@Module({
  providers: [{ provide: AUTH, useFactory: createAuth, inject: [ENV, PrismaService, AuditService] }],
  exports: [AUTH],
})
export class AuthModule {}
