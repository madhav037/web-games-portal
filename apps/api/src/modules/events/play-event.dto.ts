import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import type { PlayEventType, PlaySource } from '@wgp/jobs';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { slugPattern } from '../../common/slug.js';

const playEventTypes = ['play_start', 'play_time'] as const satisfies PlayEventType[];
const playSources = ['swipe'] as const satisfies PlaySource[];

export const maxEventsPerBatch = 20;
const maxSeq = 10_000;
const maxDurationMs = 65_000;

const onlyOnPlayTime = ValidateBy({
  name: 'onlyOnPlayTime',
  validator: {
    validate: (_value, args) => (args?.object as PlayEventDto | undefined)?.type === 'play_time',
    defaultMessage: () => 'durationMs is sent with play_time only',
  },
});

@ApiSchema({ name: 'PlayEvent' })
export class PlayEventDto {
  @ApiProperty({ enum: playEventTypes, enumName: 'PlayEventType' })
  @IsIn(playEventTypes)
  type!: PlayEventType;

  @ApiProperty({ pattern: slugPattern.source, maxLength: 200 })
  @Matches(slugPattern, { message: 'gameSlug must be a Game slug' })
  @MaxLength(200)
  gameSlug!: string;

  @ApiProperty({ format: 'uuid', description: 'Random per page view, kept only in memory' })
  @IsUUID()
  viewId!: string;

  @ApiProperty({ minimum: 0, maximum: maxSeq, description: 'Counts up from 0 within a page view' })
  @IsInt()
  @Min(0)
  @Max(maxSeq)
  seq!: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: maxDurationMs,
    description: 'Visible milliseconds, required for play_time only',
  })
  @ValidateIf((event: PlayEventDto) => event.type === 'play_time' || event.durationMs !== undefined)
  @onlyOnPlayTime
  @IsInt()
  @Min(1)
  @Max(maxDurationMs)
  durationMs?: number;

  @ApiPropertyOptional({
    enum: playSources,
    enumName: 'PlaySource',
    description: 'Where the Play started; left out everywhere but the Swipe feed',
  })
  @ValidateIf((event: PlayEventDto) => event.source !== undefined)
  @IsIn(playSources)
  source?: PlaySource;
}

@ApiSchema({ name: 'PlayEventBatch' })
export class PlayEventBatchBody {
  @ApiProperty({ type: [PlayEventDto], minItems: 1, maxItems: maxEventsPerBatch })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(maxEventsPerBatch)
  @ValidateNested({ each: true })
  @Type(() => PlayEventDto)
  events!: PlayEventDto[];
}
