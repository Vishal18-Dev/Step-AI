import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { AllowAnySignedIn } from '../access/access.decorator.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { WORDING, wordingSchema } from './wording.js';

@ApiTags('wording')
@Controller('wording')
export class WordingController {
  @Get()
  @AllowAnySignedIn()
  @ApiReturns(wordingSchema)
  get(): z.infer<typeof wordingSchema> {
    // Parsing leaves out the sources, which are for reviewers.
    return wordingSchema.parse(WORDING);
  }
}
