import 'reflect-metadata';
import { SentryEnv } from '@wgp/observability';
import { Expose, plainToInstance, Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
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

const thumbnailStorageNames = [
  'THUMBNAIL_STORAGE_ENDPOINT',
  'THUMBNAIL_STORAGE_BUCKET',
  'THUMBNAIL_STORAGE_ACCESS_KEY_ID',
  'THUMBNAIL_STORAGE_SECRET_ACCESS_KEY',
] as const;

const anyThumbnailStorageSet = (env: Env) =>
  thumbnailStorageNames.some((name) => Boolean(env[name]));

const withOtherStorageSettings = {
  message: '$property must be set with the other THUMBNAIL_STORAGE_* settings, or all left empty',
};

export class Env extends SentryEnv {
  @Expose()
  @IsUrl({ protocols: ['postgres', 'postgresql'], require_protocol: true, require_tld: false })
  DATABASE_URL!: string;

  @Expose()
  @IsUrl({ protocols: ['redis', 'rediss'], require_protocol: true, require_tld: false })
  REDIS_URL!: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.PLAYGAMA_FEED))
  @IsIn(['on', 'off'])
  PLAYGAMA_FEED?: string;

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
  @ValidateIf((env: Env) => Boolean(env.GAMEDISTRIBUTION_FEED))
  @IsIn(['on', 'off'])
  GAMEDISTRIBUTION_FEED?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.GAMEDISTRIBUTION_FEED_URL))
  @IsUrl(httpUrl)
  GAMEDISTRIBUTION_FEED_URL?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.GAMEDISTRIBUTION_GAME_ORIGIN))
  @IsUrl(httpUrl)
  GAMEDISTRIBUTION_GAME_ORIGIN?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.WEB_INTERNAL_URL))
  @IsUrl(httpUrl)
  WEB_INTERNAL_URL?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.REVALIDATE_SECRET))
  @MinLength(32)
  REVALIDATE_SECRET?: string;

  @Expose()
  @ValidateIf((env: Env) => Boolean(env.SITE_URL) || env.GAMEDISTRIBUTION_FEED === 'on')
  @IsNotEmpty({
    message:
      'SITE_URL must be set while GAMEDISTRIBUTION_FEED is on, because GameDistribution embed URLs carry our Game page URL',
  })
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
  @ValidateIf(anyThumbnailStorageSet)
  @IsNotEmpty(withOtherStorageSettings)
  @IsUrl(httpUrl)
  THUMBNAIL_STORAGE_ENDPOINT?: string;

  @Expose()
  @ValidateIf(anyThumbnailStorageSet)
  @IsNotEmpty(withOtherStorageSettings)
  THUMBNAIL_STORAGE_BUCKET?: string;

  @Expose()
  @ValidateIf(anyThumbnailStorageSet)
  @IsNotEmpty(withOtherStorageSettings)
  THUMBNAIL_STORAGE_ACCESS_KEY_ID?: string;

  @Expose()
  @ValidateIf(anyThumbnailStorageSet)
  @IsNotEmpty(withOtherStorageSettings)
  THUMBNAIL_STORAGE_SECRET_ACCESS_KEY?: string;

  @Expose()
  @IsOptional()
  @IsString()
  THUMBNAIL_STORAGE_REGION?: string;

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

export interface ThumbnailStorageSettings {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

export function thumbnailStorageSettings(env: Env): ThumbnailStorageSettings | null {
  const {
    THUMBNAIL_STORAGE_ENDPOINT: endpoint,
    THUMBNAIL_STORAGE_BUCKET: bucket,
    THUMBNAIL_STORAGE_ACCESS_KEY_ID: accessKeyId,
    THUMBNAIL_STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
  } = env;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return {
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region: env.THUMBNAIL_STORAGE_REGION || 'auto',
  };
}
