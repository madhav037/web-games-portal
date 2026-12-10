import 'reflect-metadata';
import { SentryEnv } from '@wgp/observability';
import { Expose, plainToInstance, Transform, Type } from 'class-transformer';
import { IsInt, IsUrl, Max, Min, ValidateIf, validateSync } from 'class-validator';

export class Env extends SentryEnv {
  @Expose()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @Expose()
  @IsUrl({ protocols: ['postgres', 'postgresql'], require_protocol: true, require_tld: false })
  DATABASE_URL!: string;

  @Expose()
  @IsUrl({ protocols: ['redis', 'rediss'], require_protocol: true, require_tld: false })
  REDIS_URL!: string;

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  WEB_ORIGIN!: string;

  @Expose()
  @Transform(({ value }: { value: unknown }) => (value ? Number(value) : undefined))
  @ValidateIf((env: Env) => env.METRICS_PORT !== undefined)
  @IsInt()
  @Min(1)
  @Max(65535)
  METRICS_PORT?: number;
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const env = plainToInstance(Env, source, { excludeExtraneousValues: true });
  const errors = validateSync(env);
  if (errors.length > 0) {
    const lines = errors.map(
      (error) => `  ${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`,
    );
    throw new Error(`Invalid environment variables (see .env.example):\n${lines.join('\n')}`);
  }
  return env;
}
