import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../access/access.decorator.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { PrismaService } from '../database/prisma.service.js';

const healthSchema = z.object({ status: z.literal('ok') }).meta({ id: 'Health' });

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Public()
  @ApiReturns(healthSchema, { publicRoute: true })
  async check(): Promise<z.infer<typeof healthSchema>> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
