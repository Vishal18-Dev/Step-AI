import { Controller, Get, HttpCode, Param, Post, Put, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import {
  approvalSchema,
  type ExerciseApproval,
  type ExerciseChoices,
  exerciseChoicesSchema,
  type ExerciseContent,
  exerciseContentSchema,
  exerciseLibrarySchema,
  exerciseSchema,
  type ExerciseView,
} from './exercise.schemas.js';
import { ExercisesService } from './exercises.service.js';

const ExerciseId = () => Param('exerciseId', new ZodPipe(z.uuid()));
const ApiExerciseId = () => ApiParam({ name: 'exerciseId', schema: { type: 'string', format: 'uuid' } });
const discardedSchema = z.object({ discarded: z.literal(true) }).meta({ id: 'Discarded' });
const retirementSchema = z.object({ retired: z.boolean() }).meta({ id: 'ExerciseRetirement' });

/** The clinic's shared library. Patient-specific dosage never lives here. */
@ApiTags('exercises')
@Controller('exercises')
@AllowRoles('clinician')
export class ExercisesController {
  constructor(private readonly exercises: ExercisesService) {}

  @Get()
  @ApiReturns(exerciseLibrarySchema)
  async list(): Promise<z.infer<typeof exerciseLibrarySchema>> {
    return { items: await this.exercises.list() };
  }

  /** What a program can use now. */
  @Get('prescribable')
  @ApiReturns(exerciseChoicesSchema)
  async listPrescribable(): Promise<ExerciseChoices> {
    return { items: await this.exercises.listPrescribable() };
  }

  @Post()
  @HttpCode(200)
  @ApiReturns(exerciseSchema)
  create(
    @CurrentPrincipal() principal: Principal,
    @ZodBody(exerciseContentSchema) body: ExerciseContent,
  ): Promise<ExerciseView> {
    return this.exercises.create(requireClinician(principal), body);
  }

  @Get(':exerciseId')
  @ApiExerciseId()
  @ApiReturns(exerciseSchema)
  get(@ExerciseId() exerciseId: string): Promise<ExerciseView> {
    return this.exercises.get(exerciseId);
  }

  @Put(':exerciseId/draft')
  @ApiExerciseId()
  @ApiReturns(exerciseSchema)
  saveDraft(
    @CurrentPrincipal() principal: Principal,
    @ExerciseId() exerciseId: string,
    @ZodBody(exerciseContentSchema) body: ExerciseContent,
  ): Promise<ExerciseView> {
    return this.exercises.saveDraft(requireClinician(principal), exerciseId, body);
  }

  @Post(':exerciseId/draft/submit')
  @HttpCode(200)
  @ApiExerciseId()
  @ApiReturns(exerciseSchema)
  submitDraft(@ExerciseId() exerciseId: string): Promise<ExerciseView> {
    return this.exercises.submitDraft(exerciseId);
  }

  @Post(':exerciseId/draft/discard')
  @HttpCode(200)
  @ApiExerciseId()
  @ApiReturns(discardedSchema)
  async discardDraft(@ExerciseId() exerciseId: string): Promise<z.infer<typeof discardedSchema>> {
    await this.exercises.discardDraft(exerciseId);
    return { discarded: true };
  }

  /** Only for clinicians who hold the approval permission. */
  @Post(':exerciseId/draft/approve')
  @HttpCode(200)
  @ApiExerciseId()
  @ApiReturns(exerciseSchema)
  approve(
    @CurrentPrincipal() principal: Principal,
    @ExerciseId() exerciseId: string,
    @ZodBody(approvalSchema) body: ExerciseApproval,
    @Req() request: Request,
  ): Promise<ExerciseView> {
    return this.exercises.approve(requireClinician(principal), exerciseId, body, requestIdOf(request));
  }

  /** Only for clinicians who hold the approval permission. */
  @Put(':exerciseId/retirement')
  @ApiExerciseId()
  @ApiReturns(exerciseSchema)
  setRetired(
    @CurrentPrincipal() principal: Principal,
    @ExerciseId() exerciseId: string,
    @ZodBody(retirementSchema) body: z.infer<typeof retirementSchema>,
    @Req() request: Request,
  ): Promise<ExerciseView> {
    return this.exercises.setRetired(
      requireClinician(principal),
      exerciseId,
      body.retired,
      requestIdOf(request),
    );
  }
}
