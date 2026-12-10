import 'reflect-metadata';
import { SentryEnv } from '@wgp/observability';
import { Expose, plainToInstance, Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

const httpUrl = { protocols: ['http', 'https'], require_protocol: true, require_tld: false };

export class Env extends SentryEnv {
  @Expose()
  @IsUrl({ protocols: ['postgres', 'postgresql'], require_protocol: true, require_tld: false })
  DATABASE_URL!: string;

  @Expose()
  @IsUrl({ protocols: ['redis', 'rediss'], require_protocol: true, require_tld: false })
  REDIS_URL!: string;

  @Expose()
  @IsOptional()
  @IsUrl(httpUrl)
  PLAYGAMA_EXPORT_URL?: string;

  @Expose()
  @IsOptional()
  @IsUrl(httpUrl)
  PLAYGAMA_GAME_ORIGIN?: string;

  @Expose()
  @IsOptional()
  @IsString()
  PLAYGAMA_CLID?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.GAMEPIX_SID))
  @Matches(/^\S+$/, { message: 'GAMEPIX_SID must have no spaces' })
  GAMEPIX_SID?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.GAMEPIX_FEED_URL))
  @IsUrl(httpUrl)
  GAMEPIX_FEED_URL?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.GAMEPIX_GAME_ORIGIN))
  @IsUrl(httpUrl)
  GAMEPIX_GAME_ORIGIN?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.WEB_INTERNAL_URL))
  @IsUrl(httpUrl)
  WEB_INTERNAL_URL?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.REVALIDATE_SECRET))
  @MinLength(32)
  REVALIDATE_SECRET?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.SITE_URL))
  @IsUrl(httpUrl)
  SITE_URL?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.SITE_INDEXING))
  @IsIn(['on', 'off'])
  SITE_INDEXING?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.INDEXNOW_KEY))
  @Matches(/^[a-zA-Z0-9-]{8,128}$/, {
    message: 'INDEXNOW_KEY must be 8 to 128 letters, digits or dashes',
  })
  INDEXNOW_KEY?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.INDEXNOW_ENDPOINT))
  @IsUrl(httpUrl)
  INDEXNOW_ENDPOINT?: string;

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
