import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { type PageQuery, pageArgs, pageQuerySchema, toPage } from '../common/pagination.js';
import { requestIdOf } from '../common/request-id.js';
import { ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';

const clinicianPageSchema = z
  .object({
    items: z.array(z.object({ id: z.uuid(), displayName: z.string() }).meta({ id: 'Clinician' })),
    nextCursor: z.uuid().nullable(),
  })
  .meta({ id: 'ClinicianPage' });

@ApiTags('clinicians')
@Controller('clinicians')
export class CliniciansController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @AllowRoles('admin')
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  })
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(clinicianPageSchema)
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(pageQuerySchema)) query: PageQuery,
    @Req() request: Request,
  ): Promise<z.infer<typeof clinicianPageSchema>> {
    const rows = await this.prisma.clinicianProfile.findMany({
      select: { id: true, displayName: true },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      ...pageArgs(query),
    });
    await this.audit.record({
      action: 'clinician.listed',
      actorUserId: principal.userId,
      requestId: requestIdOf(request),
    });
    return toPage(rows, query);
  }
}
