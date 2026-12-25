import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import {
  type NewPatient,
  newPatientSchema,
  type Patient,
  type PatientPage,
  patientPageSchema,
  type PatientQuery,
  patientQuerySchema,
  patientSchema,
} from './patient.schemas.js';
import { PatientsService } from './patients.service.js';

@ApiTags('patients')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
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
  @ApiReturns(patientPageSchema)
  list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(patientQuerySchema)) query: PatientQuery,
    @Req() request: Request,
  ): Promise<PatientPage> {
    return this.patients.list(principal, query, requestIdOf(request));
  }

  @Post()
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(patientSchema)
  create(
    @CurrentPrincipal() principal: Principal,
    @ZodBody(newPatientSchema) body: NewPatient,
    @Req() request: Request,
  ): Promise<Patient> {
    return this.patients.create(requireClinician(principal), body, requestIdOf(request));
  }

  /** Corrects a wrong name or timezone. Days already recorded keep their dates. */
  @Post(':patientId/details')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(patientSchema)
  correct(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newPatientSchema) body: NewPatient,
    @Req() request: Request,
  ): Promise<Patient> {
    return this.patients.correct(principal, patientId, body, requestIdOf(request));
  }

  @Get(':patientId')
  @AllowRoles('clinician', 'patient')
  @ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(patientSchema)
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<Patient> {
    return this.patients.get(principal, patientId, requestIdOf(request));
  }
}
