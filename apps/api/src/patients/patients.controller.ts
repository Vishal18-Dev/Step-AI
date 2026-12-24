import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { type PageQuery, pageQuerySchema } from '../common/pagination.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import {
  type NewPatient,
  newPatientSchema,
  type Patient,
  type PatientPage,
  patientPageSchema,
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
  @ApiReturns(patientPageSchema)
  list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(pageQuerySchema)) query: PageQuery,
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
