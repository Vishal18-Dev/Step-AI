import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiResponse } from '@nestjs/swagger';
import type { z } from 'zod';
import { errorResponseSchema } from './api-error.js';

/** Documents a route's success shape and the error shape that every route shares. */
export function ApiReturns(schema: z.ZodType, { publicRoute = false } = {}) {
  return applyDecorators(
    ApiOkResponse({ standardSchema: schema }),
    ApiResponse({ status: 'default', description: 'Error', standardSchema: errorResponseSchema }),
    ...(publicRoute ? [] : [ApiBearerAuth()]),
  );
}
