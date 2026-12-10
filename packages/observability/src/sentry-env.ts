import { Expose, Transform } from 'class-transformer';
import { IsNumber, Matches, Max, Min, ValidateIf } from 'class-validator';
import { sentryDsnPattern } from './sentry-options.js';

export class SentryEnv {
  @Expose()
  @ValidateIf((env: SentryEnv) => Boolean(env.SENTRY_DSN))
  @Matches(sentryDsnPattern, {
    message: 'SENTRY_DSN must look like https://<key>@<host>/<project id>',
  })
  SENTRY_DSN?: string;

  @Expose()
  @Transform(({ value }: { value: unknown }) => value || 'development')
  SENTRY_ENVIRONMENT: string = 'development';

  @Expose()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  SENTRY_RELEASE?: string;

  @Expose()
  @Transform(({ value }: { value: unknown }) => (value ? Number(value) : 0))
  @IsNumber()
  @Min(0)
  @Max(1)
  SENTRY_TRACES_SAMPLE_RATE: number = 0;
}
