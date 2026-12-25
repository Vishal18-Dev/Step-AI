import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { prescribable } from './prescribable.js';

const exerciseListSchema = z
  .object({
    items: z.array(
      z
        .object({
          versionId: z.uuid(),
          name: z.string(),
          instructions: z.string(),
          isPlaceholder: z.boolean(),
        })
        .meta({ id: 'ExerciseChoice' }),
    ),
  })
  .meta({ id: 'ExerciseList' });

@ApiTags('exercises')
@Controller('exercises')
export class ExercisesController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** The newest approved version of each exercise a clinician may prescribe. */
  @Get()
  @AllowRoles('clinician')
  @ApiReturns(exerciseListSchema)
  async list(): Promise<z.infer<typeof exerciseListSchema>> {
    const newest = await this.prisma.exerciseVersion.findMany({
      where: prescribable(this.env),
      distinct: ['exerciseId'],
      orderBy: [{ exerciseId: 'asc' }, { versionNumber: 'desc' }],
    });
    return {
      items: newest
        .map(({ id, name, instructions, isPlaceholder }) => ({
          versionId: id,
          name,
          instructions,
          isPlaceholder,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
