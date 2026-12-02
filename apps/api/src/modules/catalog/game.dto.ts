import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import type { GameOrientation } from '@wgp/db';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { CategoryDto } from './category.dto.js';

@ApiSchema({ name: 'Game' })
export class GameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uri' })
  embedUrl!: string;

  @ApiProperty({ format: 'uri' })
  thumbnailUrl!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  publishedAt!: Date;
}

const gameOrientations = ['landscape', 'portrait', 'both'] as const satisfies GameOrientation[];

@ApiSchema({ name: 'GameDetail' })
export class GameDetailDto extends GameDto {
  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true })
  howToPlay!: string | null;

  @ApiProperty({ enum: gameOrientations, enumName: 'GameOrientation', nullable: true })
  orientation!: GameOrientation | null;

  @ApiProperty()
  playsOnPhone!: boolean;

  @ApiProperty()
  playsOnPc!: boolean;

  @ApiProperty()
  hasInGamePurchases!: boolean;

  @ApiProperty({ type: [CategoryDto], description: 'Most specific Category first' })
  categories!: CategoryDto[];
}

@ApiSchema({ name: 'GameResponse' })
export class GameResponse {
  @ApiProperty()
  data!: GameDetailDto;
}

@ApiSchema({ name: 'SimilarGame' })
export class SimilarGameDto extends GameDto {
  @ApiProperty({
    type: CategoryDto,
    nullable: true,
    description: 'The Game’s most specific Category',
  })
  category!: CategoryDto | null;
}

@ApiSchema({ name: 'SimilarGameList' })
export class SimilarGameList {
  @ApiProperty({ type: [SimilarGameDto] })
  data!: SimilarGameDto[];

  @ApiProperty()
  meta!: PageMeta;
}

export class SimilarGamesQuery {
  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 24, default: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  limit: number = 12;
}

@ApiSchema({ name: 'GameList' })
export class GameList {
  @ApiProperty({ type: [GameDto] })
  data!: GameDto[];

  @ApiProperty()
  meta!: PageMeta;
}

export class ListGamesQuery {
  @ApiPropertyOptional({ description: '`meta.nextCursor` from the previous page' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 100, default: 24 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 24;
}
