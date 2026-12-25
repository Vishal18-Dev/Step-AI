import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { isoDateSchema } from '../common/dates.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodPipe } from '../common/zod-validation.pipe.js';
import { type PatientQuery, patientQuerySchema } from '../patients/patient.schemas.js';
import { AdherenceService } from './adherence.service.js';
import {
  type Adherence,
  adherenceSchema,
  type PatientOverviewPage,
  patientOverviewPageSchema,
  type Progress,
  progressSchema,
} from './session.schemas.js';

const progressQuerySchema = z.object({ weekOf: isoDateSchema.optional() });
const Id = (name: string) => Param(name, new ZodPipe(z.uuid()));

/** What was planned next to what was recorded. */
@ApiTags('adherence')
@Controller()
export class AdherenceController {
  constructor(private readonly adherence: AdherenceService) {}

  /** The clinician's patients, with what each did in the last seven days. */
  @Get('patient-overview')
  @AllowRoles('clinician')
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  })
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Part of the name',
    schema: { type: 'string', minLength: 1, maxLength: 120 },
  })
  @ApiReturns(patientOverviewPageSchema)
  overview(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(patientQuerySchema)) query: PatientQuery,
    @Req() request: Request,
  ): Promise<PatientOverviewPage> {
    return this.adherence.overview(principal, query, requestIdOf(request));
  }

  @Get('patients/:patientId/adherence')
  @AllowRoles('clinician')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(adherenceSchema)
  weekly(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Req() request: Request,
  ): Promise<Adherence> {
    return this.adherence.weekly(principal, patientId, requestIdOf(request));
  }

  @Get('patients/:patientId/progress')
  @AllowRoles('clinician', 'patient')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiQuery({
    name: 'weekOf',
    required: false,
    description: 'Any day of the week to show. The current week if left out.',
    schema: { type: 'string', format: 'date' },
  })
  @ApiReturns(progressSchema)
  progress(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Query(new ZodPipe(progressQuerySchema)) { weekOf }: z.infer<typeof progressQuerySchema>,
    @Req() request: Request,
  ): Promise<Progress> {
    return this.adherence.progress(principal, patientId, weekOf, requestIdOf(request));
  }
}
