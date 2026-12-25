import { Body, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export class RequestValidationError extends Error {
  constructor(readonly fields: { path: string; message: string }[]) {
    super('Some of the values sent are not valid.');
  }
}

/** Validates a body, query or parameter against a Zod schema. */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new RequestValidationError(
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
}

/** Reads and validates the request body, and documents its shape. */
export const ZodBody = (schema: z.ZodType) => Body({ schema, pipes: [new ZodPipe(schema)] });
