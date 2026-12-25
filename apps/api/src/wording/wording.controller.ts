import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { AllowAnySignedIn } from '../access/access.decorator.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ENV, type Env } from '../config/env.js';
import { wordingFor, wordingSchema } from './wording.js';

@ApiTags('wording')
@Controller('wording')
export class WordingController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Get()
  @AllowAnySignedIn()
  @ApiReturns(wordingSchema)
  get(): z.infer<typeof wordingSchema> {
    return wordingFor(this.env.PRIVACY_CONTACT);
  }
}
