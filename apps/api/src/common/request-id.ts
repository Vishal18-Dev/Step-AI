import type { Request } from 'express';

/** Set by the request logger. Ties an error or an audit entry to its log lines. */
export function requestIdOf(request: Request): string | undefined {
  return typeof request.id === 'string' ? request.id : undefined;
}
