import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AllowAnySignedIn } from '../access/access.decorator.js';
import { CurrentPrincipal, type Principal } from '../access/principal.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { Role } from '../generated/prisma/enums.js';

const meSchema = z
  .object({
    name: z.string(),
    role: z.enum(Role),
    patientId: z.uuid().nullable(),
    clinicianId: z.uuid().nullable(),
    canApproveExercises: z.boolean(),
    twoFactorSetupRequired: z.boolean(),
  })
  .meta({ id: 'Me' });

@ApiTags('me')
@Controller('me')
export class MeController {
  @Get()
  @AllowAnySignedIn()
  @ApiReturns(meSchema)
  get(@CurrentPrincipal() principal: Principal): z.infer<typeof meSchema> {
    return {
      name: principal.name,
      role: principal.role,
      patientId: principal.patientId,
      clinicianId: principal.clinicianId,
      canApproveExercises: principal.canApproveExercises,
      twoFactorSetupRequired: principal.role !== 'patient' && !principal.twoFactorEnabled,
    };
  }
}
