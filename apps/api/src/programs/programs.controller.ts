import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal, requireClinician } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import {
  currentProgramSchema,
  type NewProgramVersion,
  newProgramVersionSchema,
  type Program,
  type ProgramHistory,
  programHistorySchema,
  programSchema,
} from './program.schemas.js';
import { ProgramsService } from './programs.service.js';

@ApiTags('programs')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId/program')
export class ProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  @Get()
  @AllowRoles('clinician', 'patient')
  @ApiReturns(currentProgramSchema)
  async getCurrent(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<{ program: Program | null }> {
    return { program: await this.programs.getCurrent(principal, patientId, requestIdOf(request)) };
  }

  @Get('versions')
  @AllowRoles('clinician')
  @ApiReturns(programHistorySchema)
  async getHistory(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Req() request: Request,
  ): Promise<ProgramHistory> {
    return { items: await this.programs.getHistory(principal, patientId, requestIdOf(request)) };
  }

  @Get('versions/:versionId')
  @AllowRoles('clinician')
  @ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(programSchema)
  getVersion(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @Param('versionId', new ZodPipe(z.uuid())) versionId: string,
    @Req() request: Request,
  ): Promise<Program> {
    return this.programs.getVersion(principal, patientId, versionId, requestIdOf(request));
  }

  @Post('versions')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(programSchema)
  publish(
    @CurrentPrincipal() principal: Principal,
    @Param('patientId', new ZodPipe(z.uuid())) patientId: string,
    @ZodBody(newProgramVersionSchema) body: NewProgramVersion,
    @Req() request: Request,
  ): Promise<Program> {
    return this.programs.publish(requireClinician(principal), patientId, body, requestIdOf(request));
  }
}
