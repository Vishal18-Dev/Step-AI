import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const readyAnswerSchema = z
  .object({
    id: z.uuid(),
    question: z.string(),
    meaning: z.string(),
    answer: z.string().nullable(),
    needsPhysio: z
      .string()
      .nullable()
      .meta({ description: 'Set instead of an answer when the question always goes to a person' }),
    source: z.string().nullable(),
    isPlaceholder: z.boolean(),
    suggestedBy: z.string().nullable(),
    status: z.enum(['suggested', 'approved', 'declined']),
    decidedBy: z.string().nullable(),
  })
  .meta({ id: 'ReadyAnswer' });
const readyAnswerListSchema = z.object({ items: z.array(readyAnswerSchema) }).meta({ id: 'ReadyAnswerList' });
const decisionSchema = z.object({ approve: z.boolean() }).meta({ id: 'ReadyAnswerDecision' });

/** The answers that patients can get at once. Only the clinical lead decides what is on the list. */
@ApiTags('questions')
@Controller('ready-answers')
export class ReadyAnswersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @AllowRoles('clinician')
  @ApiReturns(readyAnswerListSchema)
  async list(): Promise<z.infer<typeof readyAnswerListSchema>> {
    const rows = await this.prisma.readyAnswer.findMany({
      include: withPeople,
      orderBy: [{ createdAt: 'desc' }, { question: 'asc' }],
    });
    return { items: rows.map(toReadyAnswer) };
  }

  @Post(':answerId/decision')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'answerId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(readyAnswerSchema)
  async decide(
    @CurrentPrincipal() principal: Principal,
    @Param('answerId', new ZodPipe(z.uuid())) answerId: string,
    @ZodBody(decisionSchema) { approve }: z.infer<typeof decisionSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof readyAnswerSchema>> {
    const { clinicianId, userId, canApproveExercises } = requireClinician(principal);
    if (!canApproveExercises) throw ApiError.forbidden();
    return this.prisma.$transaction(async (tx) => {
      if (!(await tx.readyAnswer.count({ where: { id: answerId } }))) throw ApiError.notFound();
      const { count } = await tx.readyAnswer.updateMany({
        where: { id: answerId, approvedAt: null, declinedAt: null },
        data: { decidedById: clinicianId, [approve ? 'approvedAt' : 'declinedAt']: new Date() },
      });
      if (count === 0) throw ApiError.conflict('ALREADY_DECIDED', 'This was already decided.');
      await this.audit.record(
        {
          action: approve ? 'ready_answer.approved' : 'ready_answer.declined',
          actorUserId: userId,
          targetType: 'ready_answer',
          targetId: answerId,
          requestId: requestIdOf(request),
        },
        tx,
      );
      return toReadyAnswer(
        await tx.readyAnswer.findUniqueOrThrow({ where: { id: answerId }, include: withPeople }),
      );
    });
  }
}

const withPeople = {
  suggestedBy: { select: { displayName: true } },
  decidedBy: { select: { displayName: true } },
} satisfies Prisma.ReadyAnswerInclude;

function toReadyAnswer(
  row: Prisma.ReadyAnswerGetPayload<{ include: typeof withPeople }>,
): z.infer<typeof readyAnswerSchema> {
  return {
    id: row.id,
    question: row.question,
    meaning: row.meaning,
    answer: row.answer,
    needsPhysio: row.needsPhysio,
    source: row.source,
    isPlaceholder: row.isPlaceholder,
    suggestedBy: row.suggestedBy?.displayName ?? null,
    status: row.approvedAt ? 'approved' : row.declinedAt ? 'declined' : 'suggested',
    decidedBy: row.decidedBy?.displayName ?? null,
  };
}
