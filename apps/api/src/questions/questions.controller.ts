import { Controller, Get, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { PatientAccessService } from '../access/patient-access.service.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { isoMomentSchema } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { closestTopic } from './match.js';
import { urgentOption } from './urgent-words.js';

const questionText = z.string().trim().min(1).max(500);

const understoodSchema = z
  .object({
    outcome: z.enum(['urgent', 'ready_answer', 'needs_physio', 'not_understood']),
    urgentOptionId: z
      .string()
      .nullable()
      .meta({ description: 'For an urgent question: the choice to tick on the discomfort screen' }),
    topic: z
      .object({
        id: z.uuid(),
        question: z.string(),
        meaning: z.string().meta({ description: 'Completes "You want to know ..."' }),
        answer: z.string().nullable(),
        source: z.string().nullable(),
        isPlaceholder: z.boolean(),
      })
      .nullable(),
  })
  .meta({ id: 'UnderstoodQuestion' });

const questionSchema = z
  .object({
    id: z.uuid(),
    patientId: z.uuid(),
    patientName: z.string(),
    text: z.string(),
    reason: z.enum(['answered', 'not_understood', 'needs_physio', 'not_helped']),
    needsPhysio: z.string().nullable().meta({ description: 'Why this kind of question needs a person' }),
    shownAnswer: z.string().nullable().meta({ description: 'The ready answer the patient was given' }),
    exercise: z.string().nullable().meta({ description: 'The exercise that was open' }),
    askedAt: z.iso.datetime(),
    reply: z.object({ text: z.string(), by: z.string(), at: z.iso.datetime(), seen: z.boolean() }).nullable(),
  })
  .meta({ id: 'PatientQuestion' });
const questionListSchema = z.object({ items: z.array(questionSchema) }).meta({ id: 'PatientQuestionList' });

const newQuestionSchema = z
  .object({
    id: z.uuid().meta({ description: 'Created by the client. Repeating it has no second effect.' }),
    text: questionText,
    topicId: z.uuid().nullable().meta({ description: 'What the patient said they meant' }),
    helped: z.boolean().meta({ description: 'Whether the ready answer was what they needed' }),
    prescribedExerciseId: z.uuid().nullable(),
    askedAt: isoMomentSchema,
  })
  .refine(({ helped, topicId }) => !helped || topicId !== null, {
    message: 'needs the answer that helped',
    path: ['topicId'],
  })
  .meta({ id: 'NewPatientQuestion' });

const replySchema = z
  .object({
    reply: z.string().trim().min(1).max(2000),
    suggestAs: z
      .object({ question: questionText, meaning: questionText })
      .nullable()
      .meta({ description: 'Suggests the reply as a ready answer, under wording that names nobody' }),
  })
  .meta({ id: 'QuestionReply' });

/** More than a patient asks in a program. Older ones stay in the database. */
const SHOWN = 100;

/** Takes a patient's question to an answer their clinic approved, or to their physiotherapist. */
@ApiTags('questions')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/questions')
export class QuestionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Finds what a question is about. Nothing is stored, and a symptom never gets an answer. */
  @Post('understand')
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(understoodSchema)
  async understand(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(z.object({ text: questionText }).meta({ id: 'QuestionText' })) { text }: { text: string },
    @Req() request: Request,
  ): Promise<z.infer<typeof understoodSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const urgentOptionId = urgentOption(text);
    if (urgentOptionId) return { outcome: 'urgent', urgentOptionId, topic: null };
    const topics = await this.prisma.readyAnswer.findMany({
      where: this.usable(),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const topic = closestTopic(text, topics);
    if (!topic) return { outcome: 'not_understood', urgentOptionId: null, topic: null };
    const { id, question, meaning, answer, source, isPlaceholder } = topic;
    return {
      outcome: answer === null ? 'needs_physio' : 'ready_answer',
      urgentOptionId: null,
      topic: { id, question, meaning, answer, source, isPlaceholder },
    };
  }

  @Post()
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(questionSchema)
  async ask(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newQuestionSchema) body: z.infer<typeof newQuestionSchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof questionSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const { topicId, helped, ...question } = body;
    return this.prisma.$transaction(async (tx) => {
      const topic =
        topicId && (await tx.readyAnswer.findFirst({ where: { AND: [{ id: topicId }, this.usable()] } }));
      if (topicId && !topic) throw ApiError.conflict('ANSWER_CHANGED', 'This answer is no longer used.');
      if (helped && topic && topic.answer === null) {
        throw ApiError.conflict('ANSWER_CHANGED', 'This question has no ready answer.');
      }
      if (body.prescribedExerciseId) {
        const own = await tx.prescribedExercise.count({
          where: {
            id: body.prescribedExerciseId,
            prescribedSession: { programVersion: { program: { patientId } } },
          },
        });
        if (!own) throw ApiError.notFound();
      }
      const { count } = await tx.patientQuestion.createMany({
        data: {
          ...question,
          patientId,
          readyAnswerId: topicId,
          shownAnswer: topic ? topic.answer : null,
          reason: helped
            ? 'answered'
            : !topic
              ? 'not_understood'
              : topic.answer === null
                ? 'needs_physio'
                : 'not_helped',
        },
        skipDuplicates: true,
      });
      const saved = await tx.patientQuestion.findFirst({
        where: { id: body.id, patientId },
        include: withPeople,
      });
      if (!saved) throw ApiError.conflict('ID_ALREADY_USED', 'This id was used for something else.');
      if (count > 0) {
        await this.audit.record(
          {
            action: 'question.asked',
            actorUserId: principal.userId,
            targetType: 'patient',
            targetId: patientId,
            requestId: requestIdOf(request),
          },
          tx,
        );
      }
      return toQuestion(saved);
    });
  }

  @Get()
  @AllowRoles('clinician', 'patient')
  @ApiReturns(questionListSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<z.infer<typeof questionListSchema>> {
    await this.access.assertCanAccess(principal, patientId, requestIdOf(request));
    const rows = await this.prisma.patientQuestion.findMany({
      where: { patientId },
      include: withPeople,
      orderBy: [{ receivedAt: 'desc' }, { id: 'asc' }],
      take: SHOWN,
    });
    await this.audit.record({
      action: 'question.listed',
      actorUserId: principal.userId,
      targetType: 'patient',
      targetId: patientId,
      requestId: requestIdOf(request),
    });
    return { items: rows.map(toQuestion) };
  }

  /** Sends one reply. It can also be suggested as a ready answer, which the clinical lead decides on. */
  @Post(':questionId/reply')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(questionSchema)
  async reply(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Param('questionId', new ZodPipe(z.uuid())) questionId: string,
    @ZodBody(replySchema) body: z.infer<typeof replySchema>,
    @Req() request: Request,
  ): Promise<z.infer<typeof questionSchema>> {
    const { clinicianId, userId } = requireClinician(principal);
    const requestId = requestIdOf(request);
    await this.access.assertCanAccess(principal, patientId, requestId);
    return this.prisma.$transaction(async (tx) => {
      const where = { id: questionId, patientId };
      if (!(await tx.patientQuestion.count({ where }))) throw ApiError.notFound();
      const { count } = await tx.patientQuestion.updateMany({
        where: { ...where, repliedAt: null },
        data: { reply: body.reply, repliedById: clinicianId, repliedAt: new Date() },
      });
      if (count === 0) throw ApiError.conflict('ALREADY_REPLIED', 'Someone has already replied.');
      await this.audit.record(
        {
          action: 'question.replied',
          actorUserId: userId,
          targetType: 'patient',
          targetId: patientId,
          requestId,
        },
        tx,
      );
      if (body.suggestAs) {
        const { id } = await tx.readyAnswer.create({
          data: {
            ...body.suggestAs,
            answer: body.reply,
            isPlaceholder: false,
            suggestedById: clinicianId,
          },
        });
        await this.audit.record(
          {
            action: 'ready_answer.suggested',
            actorUserId: userId,
            targetType: 'ready_answer',
            targetId: id,
            requestId,
          },
          tx,
        );
      }
      return toQuestion(await tx.patientQuestion.findFirstOrThrow({ where, include: withPeople }));
    });
  }

  private usable(): Prisma.ReadyAnswerWhereInput {
    return {
      approvedAt: { not: null },
      ...(this.env.ALLOW_PLACEHOLDER_CONTENT ? {} : { isPlaceholder: false }),
    };
  }
}

/** Questions from every patient in a clinician's care. */
@ApiTags('questions')
@Controller('questions')
export class WaitingQuestionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
  ) {}

  /** Those waiting for a reply first, the longest wait on top. Then the latest replies. */
  @Get()
  @AllowRoles('clinician')
  @ApiReturns(questionListSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<z.infer<typeof questionListSchema>> {
    const patient = this.access.scope(principal);
    if (!patient) return { items: [] };
    const [waiting, replied] = await Promise.all([
      this.prisma.patientQuestion.findMany({
        where: { patient, ...WAITING },
        include: withPeople,
        orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }],
        take: SHOWN,
      }),
      this.prisma.patientQuestion.findMany({
        where: { patient, repliedAt: { not: null } },
        include: withPeople,
        orderBy: [{ repliedAt: 'desc' }, { id: 'asc' }],
        take: 20,
      }),
    ]);
    await this.audit.record({
      action: 'question.listed',
      actorUserId: principal.userId,
      requestId: requestIdOf(request),
    });
    return { items: [...waiting, ...replied].map(toQuestion) };
  }
}

/** Nobody has replied, and the patient needs someone to. */
export const WAITING = {
  repliedAt: null,
  reason: { not: 'answered' },
} satisfies Prisma.PatientQuestionWhereInput;

const withPeople = {
  patient: { select: { displayName: true } },
  repliedBy: { select: { displayName: true } },
  readyAnswer: { select: { needsPhysio: true } },
  prescribedExercise: { select: { exerciseVersion: { select: { name: true } } } },
} satisfies Prisma.PatientQuestionInclude;

type QuestionRow = Prisma.PatientQuestionGetPayload<{ include: typeof withPeople }>;

function toQuestion(row: QuestionRow): z.infer<typeof questionSchema> {
  return {
    id: row.id,
    patientId: row.patientId,
    patientName: row.patient.displayName,
    text: row.text,
    reason: row.reason,
    needsPhysio: row.readyAnswer?.needsPhysio ?? null,
    shownAnswer: row.shownAnswer,
    exercise: row.prescribedExercise?.exerciseVersion.name ?? null,
    askedAt: row.askedAt.toISOString(),
    reply:
      row.reply !== null && row.repliedAt && row.repliedBy
        ? {
            text: row.reply,
            by: row.repliedBy.displayName,
            at: row.repliedAt.toISOString(),
            seen: row.replySeenAt !== null,
          }
        : null,
  };
}
