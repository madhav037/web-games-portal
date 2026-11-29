import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';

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

@ApiSchema({ name: 'GameResponse' })
export class GameResponse {
  @ApiProperty()
  data!: GameDto;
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
