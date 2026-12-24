import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError, type ErrorResponse } from './api-error.js';
import { requestIdOf } from './request-id.js';
import { RequestValidationError } from './zod-validation.pipe.js';

/** Gives every failure the same shape, and keeps internal details out of responses. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const requestId = requestIdOf(http.getRequest<Request>()) ?? null;
    const { status, error } = this.describe(exception);

    if (status >= 500) {
      const stack = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error({ requestId, stack }, 'Unhandled error');
    }
    http
      .getResponse<Response>()
      .status(status)
      .json({ error: { ...error, requestId } } satisfies ErrorResponse);
  }

  private describe(exception: unknown): { status: number; error: Omit<ErrorResponse['error'], 'requestId'> } {
    if (exception instanceof RequestValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        error: { code: 'INVALID_REQUEST', message: exception.message, fields: exception.fields },
      };
    }
    if (exception instanceof ApiError) {
      return { status: exception.getStatus(), error: { code: exception.code, message: exception.message } };
    }
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      return { status, error: { code: HttpStatus[status] ?? 'REQUEST_FAILED', message: exception.message } };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
    };
  }
}
