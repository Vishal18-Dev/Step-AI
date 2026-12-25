import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { isoDateSchema } from '../common/dates.js';
import { type PageQuery, pageQuerySchema } from '../common/pagination.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import {
  type PerformedSession,
  type PerformedSessionPage,
  performedSessionPageSchema,
  performedSessionSchema,
  type RecordExercise,
  recordExerciseSchema,
  type StartSession,
  startSessionSchema,
  type SubmitSession,
  submitSessionSchema,
  type Today,
  todaySchema,
  type Upcoming,
  upcomingSchema,
} from './session.schemas.js';
import { SessionsService } from './sessions.service.js';

const Id = (name: string) => Param(name, new ZodPipe(z.uuid()));

/** Only patients can record activity. Clinicians can read it. */
@ApiTags('sessions')
@ApiParam({ name: 'patientId', schema: { type: 'string', format: 'uuid' } })
@Controller('patients/:patientId')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get('today')
  @AllowRoles('patient')
  @ApiReturns(todaySchema)
  today(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Req() request: Request,
  ): Promise<Today> {
    return this.sessions.day(principal, patientId, undefined, requestIdOf(request));
  }

  /** The next two weeks, starting today, so that the app works without a connection. */
  @Get('upcoming')
  @AllowRoles('patient')
  @ApiReturns(upcomingSchema)
  upcoming(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Req() request: Request,
  ): Promise<Upcoming> {
    return this.sessions.upcoming(principal, patientId, requestIdOf(request));
  }

  /** An earlier day, so that a session can still be recorded after it. */
  @Get('days/:day')
  @AllowRoles('patient')
  @ApiParam({ name: 'day', schema: { type: 'string', format: 'date' } })
  @ApiReturns(todaySchema)
  day(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Param('day', new ZodPipe(isoDateSchema)) day: string,
    @Req() request: Request,
  ): Promise<Today> {
    return this.sessions.day(principal, patientId, day, requestIdOf(request));
  }

  @Get('sessions')
  @AllowRoles('clinician', 'patient')
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  })
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(performedSessionPageSchema)
  list(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Query(new ZodPipe(pageQuerySchema)) query: PageQuery,
    @Req() request: Request,
  ): Promise<PerformedSessionPage> {
    return this.sessions.list(principal, patientId, query, requestIdOf(request));
  }

  @Post('sessions')
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiReturns(performedSessionSchema)
  start(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @ZodBody(startSessionSchema) body: StartSession,
    @Req() request: Request,
  ): Promise<PerformedSession> {
    return this.sessions.start(principal, patientId, body, requestIdOf(request));
  }

  @Post('sessions/:sessionId/records')
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiParam({ name: 'sessionId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(performedSessionSchema)
  recordExercise(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Id('sessionId') sessionId: string,
    @ZodBody(recordExerciseSchema) body: RecordExercise,
    @Req() request: Request,
  ): Promise<PerformedSession> {
    return this.sessions.recordExercise(principal, patientId, sessionId, body, requestIdOf(request));
  }

  @Post('sessions/:sessionId/submit')
  @HttpCode(200)
  @AllowRoles('patient')
  @ApiParam({ name: 'sessionId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(performedSessionSchema)
  submit(
    @CurrentPrincipal() principal: Principal,
    @Id('patientId') patientId: string,
    @Id('sessionId') sessionId: string,
    @ZodBody(submitSessionSchema) body: SubmitSession,
    @Req() request: Request,
  ): Promise<PerformedSession> {
    return this.sessions.submit(principal, patientId, sessionId, body, requestIdOf(request));
  }
}
