import 'reflect-metadata';
import { SentryEnv } from '@wgp/observability';
import { Expose, plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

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
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  THUMBNAIL_PUBLIC_URL?: string;

  @Expose()
  @IsIn(['on', 'off'], { message: 'FRIEND_ROOMS must be on or off' })
  FRIEND_ROOMS: 'on' | 'off' = 'off';

  @Expose()
  @IsIn(['on', 'off'], { message: 'SWIPE_FEED must be on or off' })
  SWIPE_FEED: 'on' | 'off' = 'off';

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  REALTIME_PUBLIC_URL: string = 'http://localhost:3008';

  @Expose()
  @Transform(({ value }: { value: unknown }) => (value ? Number(value) : undefined))
  @ValidateIf((env: Env) => env.METRICS_PORT !== undefined)
  @IsInt()
  @Min(1)
  @Max(65535)
  METRICS_PORT?: number;

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  RESEND_BASE_URL: string = 'https://api.resend.com';

  @Expose()
  @IsOptional()
  @IsString()
  RESEND_API_KEY?: string;

  @Expose()
  @IsOptional()
  @Matches(/^(?:[^<>]+ <[^\s@<>]+@[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+)$/, {
    message: 'RESEND_FROM must be an address such as playnest <sign-in@example.com>',
  })
  RESEND_FROM?: string;

  @Expose()
  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_ID?: string;

  @Expose()
  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_SECRET?: string;

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  GOOGLE_AUTHORIZATION_URL: string = 'https://accounts.google.com/o/oauth2/v2/auth';

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  GOOGLE_TOKEN_URL: string = 'https://oauth2.googleapis.com/token';

  @Expose()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  GOOGLE_USERINFO_URL: string = 'https://openidconnect.googleapis.com/v1/userinfo';

  @Expose()
  @IsOptional()
  @Matches(/^[A-Za-z0-9+/]{43}=$/, {
    message: 'ADMIN_TOTP_KEY must be 32 random bytes in base64 (openssl rand -base64 32)',
  })
  ADMIN_TOTP_KEY?: string;
}

function withoutEmptyValues(
  source: Record<string, string | undefined>,
): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const env = plainToInstance(Env, withoutEmptyValues(source), {
    excludeExtraneousValues: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(env);
  if (errors.length > 0) {
    const lines = errors.map(
      (error) => `  ${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`,
    );
    throw new Error(`Invalid environment variables (see .env.example):\n${lines.join('\n')}`);
  }
  return env;
}
