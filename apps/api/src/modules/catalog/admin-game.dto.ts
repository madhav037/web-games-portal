import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { type GameStatus, HiddenReason, type SwipeFeedRule, swipeFeedRules } from '@wgp/db';
import {
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { BooleanQuery } from '../../common/boolean-query.js';
import { type TurnedDownReasonKey, turnedDownReasonKeys } from './turned-down-reasons.js';

const gameStatuses = ['active', 'hidden', 'broken'] as const satisfies GameStatus[];
const hiddenReasons = Object.values(HiddenReason);

const swipeFeedReviews = ['suggested', 'approved', 'declined'] as const;

@ApiSchema({ name: 'AdminGame' })
export class AdminGameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uri' })
  thumbnailUrl!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'srcset of our Thumbnail copy at every width; null while the art comes from the Feed',
  })
  thumbnailSrcSet!: string | null;

  @ApiProperty({ enum: gameStatuses, enumName: 'GameStatus' })
  status!: GameStatus;

  @ApiProperty({ enum: hiddenReasons, enumName: 'HiddenReason', nullable: true })
  hiddenReason!: HiddenReason | null;

  @ApiProperty({
    description:
      'A broken Game that left the Feed or was filtered out and is back: an admin checks it before it goes live',
  })
  needsCheck!: boolean;

  @ApiProperty()
  featured!: boolean;

  @ApiProperty()
  sameScreenTwoPlayer!: boolean;

  @ApiProperty({ description: 'The Feed sync suggests the Game for the Swipe feed' })
  swipeFeedSuggested!: boolean;

  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: 'true: approved for the Swipe feed; false: turned down; null: not reviewed',
  })
  swipeFeedApproved!: boolean | null;

  @ApiProperty({
    enum: turnedDownReasonKeys,
    enumName: 'SwipeFeedTurnedDownReason',
    nullable: true,
    description: 'Why an admin turned the Game down; null: not turned down, or no reason given',
  })
  swipeFeedTurnedDownReason!: TurnedDownReasonKey | null;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

@ApiSchema({ name: 'SwipeFeedCheck' })
export class SwipeFeedCheckDto {
  @ApiProperty({ enum: swipeFeedRules, enumName: 'SwipeFeedRule' })
  rule!: SwipeFeedRule;

  @ApiProperty()
  passed!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The orientation, or the Tag or word that matched',
  })
  match!: string | null;
}

@ApiSchema({ name: 'AdminGameDetail' })
export class AdminGameDetailDto extends AdminGameDto {
  @ApiProperty({
    type: [SwipeFeedCheckDto],
    description: "The Swipe feed suggestion's rules, checked on read from the Feed's data",
  })
  swipeFeedReasons!: SwipeFeedCheckDto[];

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: 5,
    nullable: true,
    description: 'Review order set by the Feed sync, 1 is the strongest; null: not a candidate',
  })
  swipeFeedRank!: number | null;

  @ApiProperty({ type: String, nullable: true, description: "The Feed's description" })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The Feed's how-to-play text" })
  howToPlay!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "Our description, shown instead of the Feed's",
  })
  descriptionOverride!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "Our how-to-play text, shown instead of the Feed's",
  })
  howToPlayOverride!: string | null;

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
    description: 'true: only returned broken Games waiting for an admin; false: only the rest',
  })
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  needsCheck?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'Only Featured Games, or only the others' })
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true: only Same-screen 2-player Games; false: only the rest',
  })
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  sameScreen?: boolean;

  @ApiPropertyOptional({
    enum: swipeFeedReviews,
    description:
      'suggested: suggested by the Feed sync and not reviewed; approved: approved for the Swipe feed; declined: turned down',
  })
  @IsOptional()
  @IsIn(swipeFeedReviews)
  swipeFeed?: (typeof swipeFeedReviews)[number];
}

export class TurnDownSwipeFeedQuery {
  @ApiPropertyOptional({
    enum: turnedDownReasonKeys,
    enumName: 'SwipeFeedTurnedDownReason',
    description: 'Without it a reason recorded earlier stays',
  })
  @IsOptional()
  @IsIn(turnedDownReasonKeys)
  reason?: TurnedDownReasonKey;
}

export const gameTextMaxLength = 2000;

const trimmedOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  return value.trim() || null;
};

@ApiSchema({ name: 'GameText' })
export class GameTextBody {
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: gameTextMaxLength,
    description: "Our plain-text description; null or empty goes back to the Feed's",
  })
  @Transform(trimmedOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(gameTextMaxLength)
  description!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: gameTextMaxLength,
    description: "Our plain-text how-to-play; null or empty goes back to the Feed's",
  })
  @Transform(trimmedOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(gameTextMaxLength)
  howToPlay!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description:
      '`updatedAt` of the Game as the admin read it; GAME_CHANGED when it moved on since',
  })
  @Type(() => Date)
  @IsDate()
  updatedAt!: Date;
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
