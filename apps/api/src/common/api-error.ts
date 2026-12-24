import { HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';

export const errorResponseSchema = z
  .object({
    error: z.object({
      /** Stable and machine-readable. Clients translate this; they do not show `message`. */
      code: z.string(),
      message: z.string(),
      requestId: z.string().nullable(),
      fields: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    }),
  })
  .meta({ id: 'ErrorResponse' });

export type ErrorResponse = z.infer<typeof errorResponseSchema>;

/** An error that is safe to show to the caller. */
export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
  ) {
    super(message, status);
  }

  static unauthenticated() {
    return new ApiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.');
  }
  static forbidden() {
    return new ApiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You do not have access to this.');
  }
  static twoFactorSetupRequired() {
    return new ApiError(
      HttpStatus.FORBIDDEN,
      'TWO_FACTOR_SETUP_REQUIRED',
      'Set up an authenticator app before continuing.',
    );
  }
  /** The request makes sense but does not fit the current state. */
  static conflict(code: string, message: string) {
    return new ApiError(HttpStatus.CONFLICT, code, message);
  }
  static notFound() {
    return new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found.');
  }
}
