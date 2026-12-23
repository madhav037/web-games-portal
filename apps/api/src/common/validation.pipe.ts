import { type ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { AppError, type ErrorDetail } from './errors.js';

function toDetails(errors: ValidationError[], parent = ''): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent + error.property;
    const own = error.constraints
      ? [{ field, message: Object.values(error.constraints).join('; ') }]
      : [];
    return [...own, ...toDetails(error.children ?? [], `${field}.`)];
  });
}

function nulFields(value: unknown, field: string): string[] {
  if (typeof value === 'string') return value.includes('\u0000') ? [field] : [];
  if (typeof value !== 'object' || value === null || Buffer.isBuffer(value)) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    key.includes('\u0000') ? [field] : nulFields(child, field ? `${field}.${key}` : key),
  );
}

class NoNulValidationPipe extends ValidationPipe {
  override async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    if (metadata.type !== 'custom') {
      const fields = nulFields(value, metadata.data ?? '');
      if (fields.length > 0) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Invalid request',
          fields.map((field) => ({ field, message: `${field} must not contain a NUL character` })),
        );
      }
    }
    return super.transform(value, metadata);
  }
}

export const validationPipe = new NoNulValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  exceptionFactory: (errors) =>
    new AppError('VALIDATION_FAILED', 'Invalid request', toDetails(errors)),
});
