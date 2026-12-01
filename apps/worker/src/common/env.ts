import 'reflect-metadata';
import { Expose, plainToInstance } from 'class-transformer';
import { IsOptional, IsString, IsUrl, validateSync } from 'class-validator';

export class Env {
  @Expose()
  @IsUrl({ protocols: ['postgres', 'postgresql'], require_protocol: true, require_tld: false })
  DATABASE_URL!: string;

  @Expose()
  @IsUrl({ protocols: ['redis', 'rediss'], require_protocol: true, require_tld: false })
  REDIS_URL!: string;

  @Expose()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  PLAYGAMA_EXPORT_URL?: string;

  @Expose()
  @IsOptional()
  @IsString()
  PLAYGAMA_CLID?: string;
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
