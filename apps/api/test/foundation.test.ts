import { Controller, Get, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccessPolicyCheck } from '../src/access/access-policy.check.js';
import { loadEnv } from '../src/config/env.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { type Harness, startHarness } from './support/harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(() => h?.stop());

describe('access policies', () => {
  it('stop the API from starting when a route has none', async () => {
    @Controller('forgotten')
    class ForgottenController {
      @Get()
      read() {
        return 'data';
      }
    }
    @Module({
      imports: [DiscoveryModule],
      controllers: [ForgottenController],
      providers: [AccessPolicyCheck],
    })
    class ForgottenModule {}

    const module = await Test.createTestingModule({ imports: [ForgottenModule] }).compile();
    await expect(module.init()).rejects.toThrow('GET ForgottenController.read');
  });
});

describe('database rules', () => {
  it('reject changes to the audit log', async () => {
    const entry = await h.prisma.auditLog.create({ data: { action: 'test' } });
    await expect(
      h.prisma.auditLog.update({ where: { id: entry.id }, data: { action: 'changed' } }),
    ).rejects.toThrow('append-only');
    await expect(h.prisma.auditLog.delete({ where: { id: entry.id } })).rejects.toThrow('append-only');
    await expect(h.prisma.$executeRaw`TRUNCATE audit_logs`).rejects.toThrow('append-only');
  });

  it('hold even if the API is taken over, because its role cannot switch them off', async () => {
    const api = h.app.get(PrismaService);
    await expect(api.auditLog.create({ data: { action: 'test' } })).resolves.toBeTruthy();
    for (const attempt of [
      'ALTER TABLE audit_logs DISABLE TRIGGER ALL',
      'UPDATE audit_logs SET action = action',
      'DELETE FROM audit_logs',
      'TRUNCATE exercise_records CASCADE',
      'DELETE FROM patient_profiles',
      'DROP TABLE discomfort_reports',
      'SELECT * FROM _prisma_migrations',
    ]) {
      await expect(api.$executeRawUnsafe(attempt), attempt).rejects.toThrow(
        /permission denied|must be owner/,
      );
    }
  });

  it('allow only one open assignment per patient and clinician', async () => {
    const pair = { patientId: h.people.patientA.id, clinicianId: h.people.clinicianA.id };
    await expect(h.prisma.patientAssignment.create({ data: pair })).rejects.toThrow();
    await h.prisma.patientAssignment.updateMany({ where: pair, data: { endedAt: new Date() } });
    await expect(h.prisma.patientAssignment.create({ data: pair })).resolves.toBeTruthy();
  });
});

describe('responses', () => {
  it('report health without signing in', async () => {
    await h.get('/health').expect(200, { status: 'ok' });
  });

  it('name the fields that are not valid', async () => {
    const token = await h.signIn(SYNTHETIC.patientA.email);
    const { body } = await h.get('/patients/not-an-id', token).expect(400);
    expect(body.error.code).toBe('INVALID_REQUEST');
    expect(body.error.requestId).toBeTruthy();
  });

  it('use the shared error shape for unknown routes', async () => {
    const { body } = await h.get('/nothing-here').expect(404);
    expect(body.error.code).toBe('NOT_FOUND');
  });
});

describe('configuration', () => {
  it('is refused without a strong secret, and the message does not repeat the value', () => {
    const weak = {
      DATABASE_URL: 'postgresql://localhost/x',
      WEB_ORIGIN: 'http://localhost:3000',
      BETTER_AUTH_SECRET: 'weak-value',
    };
    expect(() => loadEnv(weak)).toThrow('BETTER_AUTH_SECRET');
    expect(() => loadEnv(weak)).not.toThrow('weak-value');
  });
});
