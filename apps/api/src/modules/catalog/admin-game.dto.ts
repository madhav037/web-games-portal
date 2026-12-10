import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import type { GameStatus, HiddenReason } from '@wgp/db';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { queryBoolean } from '../../common/query-boolean.js';

const gameStatuses = ['active', 'hidden', 'broken'] as const satisfies GameStatus[];
const hiddenReasons = [
  'brand',
  'notFamilySafe',
  'unsupportedHost',
  'removedFromFeed',
  'manual',
] as const satisfies HiddenReason[];

@ApiSchema({ name: 'AdminGame' })
export class AdminGameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uri' })
  thumbnailUrl!: string;

  @ApiProperty({ enum: gameStatuses, enumName: 'GameStatus' })
  status!: GameStatus;

  @ApiProperty({ enum: hiddenReasons, enumName: 'HiddenReason', nullable: true })
  hiddenReason!: HiddenReason | null;

  @ApiProperty()
  featured!: boolean;

  @ApiProperty()
  sameScreenTwoPlayer!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

@ApiSchema({ name: 'AdminGameDetail' })
export class AdminGameDetailDto extends AdminGameDto {
  @ApiProperty({ type: String, nullable: true, description: "The Feed's description" })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The Feed's how-to-play text" })
  howToPlay!: string | null;

  @ApiProperty()
  feedName!: string;

  @ApiProperty({ format: 'uri', description: "The Game's public page" })
  publicUrl!: string;
}

export class ListAdminGamesQuery {
  @ApiPropertyOptional({ description: '`meta.nextCursor` from the previous page' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  @ApiPropertyOptional({ maxLength: 100, description: 'Part of the title or slug' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: gameStatuses, enumName: 'GameStatus' })
  @IsOptional()
  @IsIn(gameStatuses)
  status?: GameStatus;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true: only Same-screen 2-player Games; false: only the rest',
  })
  @IsOptional()
  @Transform(queryBoolean)
  @IsBoolean()
  sameScreen?: boolean;
}

@ApiSchema({ name: 'AdminGameList' })
export class AdminGameList {
  @ApiProperty({ type: [AdminGameDto] })
  data!: AdminGameDto[];

  @ApiProperty()
  meta!: PageMeta;
}

@ApiSchema({ name: 'AdminGameResponse' })
export class AdminGameResponse {
  @ApiProperty()
  data!: AdminGameDetailDto;
}
