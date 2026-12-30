import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';

const followUpSchema = z
  .object({ kind: z.enum(['message', 'spoke']), at: z.iso.datetime() })
  .meta({ id: 'FollowUp' });
const newFollowUpSchema = followUpSchema.pick({ kind: true }).meta({ id: 'NewFollowUp' });

const inboxSchema = z
  .object({
    checkIn: z
      .object({ from: z.string(), at: z.iso.datetime() })
      .nullable()
      .meta({ description: 'Their clinician asked how they can help, and they have not opened it yet' }),
    newReplies: z.number().int(),
  })
  .meta({ id: 'Inbox' });

/** Getting in touch, and what is waiting for the patient when they open the app. */
@ApiTags('follow-ups')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId')
export class FollowUpsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  /** Takes the patient off today's list until they miss sessions again. */
  @Post('follow-ups')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(followUpSchema)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newFollowUpSchema) { kind }: z.infer<typeof newFollowUpSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof followUpSchema>> {
    const { clinicianId, userId } = requireClinician(principal);
    const requestId = requestIdOf(request);
    await this.access.assertCanAccess(principal, patientId, requestId);
    return this.prisma.$transaction(async (tx) => {
      const { createdAt } = await tx.followUp.create({ data: { patientId, clinicianId, kind } });
      await this.audit.record(
        {
          action: 'follow_up.recorded',
          actorUserId: userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
      return { kind, at: createdAt.toISOString() };
    });
  }

  @Get('inbox')
  @AllowRoles('patient')
  @ApiReturns(inboxSchema)
  async inbox(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof inboxSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const [message, newReplies] = await Promise.all([
      this.prisma.followUp.findFirst({
        where: { patientId, kind: 'message', seenAt: null },
        orderBy: { createdAt: 'desc' },
        include: { clinician: { select: { displayName: true } } },
      }),
      this.prisma.patientQuestion.count({
        where: { patientId, repliedAt: { not: null }, replySeenAt: null },
      }),
    ]);
    await this.audit.record({
      action: 'inbox.viewed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });
    return {
      checkIn: message && { from: message.clinician.displayName, at: message.createdAt.toISOString() },
      newReplies,
    };
  }

  /** The patient has opened what was waiting. */
  @Post('inbox/seen')
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(inboxSchema)
  async seen(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(z.object({ what: z.enum(['check_in', 'replies']) }).meta({ id: 'InboxSeen' }))
    { what }: { what: 'check_in' | 'replies' },
    @Req() request: Request,
  ): Promise<z.infer<typeof inboxSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const now = new Date();
    if (what === 'check_in') {
      await this.prisma.followUp.updateMany({
        where: { patientId, kind: 'message', seenAt: null },
        data: { seenAt: now },
      });
    } else {
      await this.prisma.patientQuestion.updateMany({
        where: { patientId, repliedAt: { not: null }, replySeenAt: null },
        data: { replySeenAt: now },
      });
    }
    return this.inbox(principal, patientId, request);
  }
}
