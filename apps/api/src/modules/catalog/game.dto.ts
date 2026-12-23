import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  IntersectionType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  type CategorySlug,
  categorySlugList,
  type GameOrientation,
  gamesLikeLimit,
  sharedTagLimit,
} from '@wgp/db';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { CategoryDto } from './category.dto.js';
import { TagDto, TagNameDto } from './tag.dto.js';
import { slugPattern } from '../../common/slug.js';
import { BooleanQuery } from '../../common/boolean-query.js';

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

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'srcset of our Thumbnail copy at every width; null while the art comes from the Feed',
  })
  thumbnailSrcSet!: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uri',
    nullable: true,
    description: 'Square art for tiles; fall back to thumbnailUrl when missing',
  })
  squareThumbnailUrl?: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'srcset of our Thumbnail copy of the square art at every width; null while it comes from the Feed or is missing',
  })
  squareThumbnailSrcSet!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  publishedAt!: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the Feed last changed the Game',
  })
  updatedAt!: Date;

  @ApiProperty({ description: 'Hand-picked for the home page' })
  featured!: boolean;
}

const gameOrientations = ['landscape', 'portrait', 'both'] as const satisfies GameOrientation[];

@ApiSchema({ name: 'GameDetail' })
export class GameDetailDto extends GameDto {
  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    description:
      'A 1200 px JPEG of our Thumbnail copy for preview cards; null while the art comes from the Feed',
  })
  shareImageUrl!: string | null;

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

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'The whole-number share of Likes among Ratings; null below 20 Ratings',
  })
  likedPercent!: number | null;

  @ApiProperty({
    description: 'Whether the Game has an indexable "games like" page (enough close matches)',
  })
  hasGamesLikePage!: boolean;
}

@ApiSchema({ name: 'GameResponse' })
export class GameResponse {
  @ApiProperty()
  data!: GameDetailDto;
}

@ApiSchema({ name: 'RandomGameResponse' })
export class RandomGameResponse {
  @ApiProperty()
  data!: GameDto;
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
  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 48, default: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  limit: number = 12;
}

@ApiSchema({ name: 'GamesLikeItem' })
export class GamesLikeItemDto extends SimilarGameDto {
  @ApiProperty({
    type: [CategoryDto],
    description: 'Categories shared with the Game, most specific first',
  })
  sharedCategories!: CategoryDto[];

  @ApiProperty({
    type: [TagNameDto],
    maxItems: sharedTagLimit,
    description: 'Tags shared with the Game, most specific first',
  })
  sharedTags!: TagNameDto[];

  @ApiProperty()
  playsOnPhone!: boolean;

  @ApiProperty()
  playsOnPc!: boolean;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Minutes played in the last 7 days, null below the 10-play minimum',
  })
  minutesThisWeek!: number | null;
}

@ApiSchema({ name: 'GamesLikeGame' })
export class GamesLikeGameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uri' })
  thumbnailUrl!: string;

  @ApiProperty({ type: [CategoryDto], description: 'Most specific Category first' })
  categories!: CategoryDto[];

  @ApiProperty({ type: [TagDto], description: 'Most specific Tag first' })
  tags!: TagDto[];
}

@ApiSchema({ name: 'GamesLike' })
export class GamesLikeDto {
  @ApiProperty()
  game!: GamesLikeGameDto;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description: 'Close matches in the Catalog, before the list is capped',
  })
  matchCount!: number;

  @ApiProperty({ description: 'Whether the Game has enough close matches for an indexable page' })
  indexable!: boolean;

  @ApiProperty({
    type: [GamesLikeItemDto],
    maxItems: gamesLikeLimit,
    description: 'Closest matches first',
  })
  games!: GamesLikeItemDto[];
}

@ApiSchema({ name: 'GamesLikeResponse' })
export class GamesLikeResponse {
  @ApiProperty()
  data!: GamesLikeDto;
}

@ApiSchema({ name: 'GamesLikePage' })
export class GamesLikePageDto extends PickType(GameDto, ['slug', 'updatedAt'] as const) {}

@ApiSchema({ name: 'GamesLikePageList' })
export class GamesLikePageList {
  @ApiProperty({ type: [GamesLikePageDto] })
  data!: GamesLikePageDto[];

  @ApiProperty()
  meta!: PageMeta;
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

  @ApiPropertyOptional({ enum: categorySlugList, enumName: 'CategorySlug' })
  @IsOptional()
  @IsIn(categorySlugList)
  category?: CategorySlug;

  @ApiPropertyOptional({ description: 'A Tag slug' })
  @IsOptional()
  @Matches(slugPattern, { message: 'tag must be a Tag slug' })
  tag?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'Only Featured Games' })
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'Only Same-screen 2-player Games' })
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  sameScreen?: boolean;
}

export class SearchGamesQuery {
  @ApiProperty({ minLength: 1, maxLength: 100, description: 'What the player typed' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replaceAll('\u0000', '').trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  q!: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 48, default: 24 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  limit: number = 24;
}

@ApiSchema({ name: 'RankedGame' })
export class RankedGameDto extends GameDto {
  @ApiProperty({ type: 'integer', description: 'Plays in the ranking window' })
  plays!: number;

  @ApiProperty({ type: 'integer', description: 'Minutes played in the ranking window' })
  minutes!: number;
}

@ApiSchema({ name: 'RankedGameList' })
export class RankedGameList {
  @ApiProperty({ type: [RankedGameDto] })
  data!: RankedGameDto[];

  @ApiProperty({ description: '`nextCursor` is always null: a ranking is one short page' })
  meta!: PageMeta;
}

export class RankedGamesQuery {
  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 24, default: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  limit: number = 12;
}

@ApiSchema({ name: 'SwipeGame' })
export class SwipeGameDto extends IntersectionType(
  SimilarGameDto,
  PickType(GameDetailDto, ['howToPlay', 'orientation', 'likedPercent'] as const),
) {
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The Feed’s own muted gameplay clip shown as the card’s picture, or null to show the Thumbnail copy',
  })
  previewVideoUrl!: string | null;
}

@ApiSchema({ name: 'SwipeGameList' })
export class SwipeGameList {
  @ApiProperty({ type: [SwipeGameDto] })
  data!: SwipeGameDto[];

  @ApiProperty({ description: '`nextCursor` is always null: the Swipe feed is one short page' })
  meta!: PageMeta;
}
