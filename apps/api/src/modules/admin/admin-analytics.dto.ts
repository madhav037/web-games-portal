import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { GameStatus } from '@wgp/db';
import { IsIn } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';

export const analyticsRanges = [7, 30, 90] as const;
export type AnalyticsRange = (typeof analyticsRanges)[number];

export const analyticsMetrics = [
  'plays',
  'minutes',
  'swipePlays',
  'swipeMinutes',
  'newAccounts',
  'likes',
  'dislikes',
  'roomsCreated',
  'messagesSent',
  'voiceJoins',
  'voiceMinutes',
] as const;
export type AnalyticsMetric = (typeof analyticsMetrics)[number];

export class AnalyticsRangeQuery {
  @ApiProperty({ type: 'integer', enum: analyticsRanges, description: 'Days up to today' })
  @Type(() => Number)
  @IsIn(analyticsRanges)
  days!: AnalyticsRange;
}

const Metric = (description: string) =>
  ApiProperty({
    type: 'integer',
    format: 'int64',
    nullable: true,
    description: `${description}; null when not measured that day`,
  });

@ApiSchema({ name: 'AdminAnalyticsDay' })
export class AdminAnalyticsDayDto implements Record<AnalyticsMetric, number | null> {
  @ApiProperty({ format: 'date', description: 'The UTC day' })
  date!: string;

  @Metric('Plays')
  plays!: number | null;

  @Metric('Minutes played')
  minutes!: number | null;

  @Metric('Plays from the Swipe feed')
  swipePlays!: number | null;

  @Metric('Minutes played in the Swipe feed')
  swipeMinutes!: number | null;

  @Metric('Accounts created')
  newAccounts!: number | null;

  @Metric('Likes given')
  likes!: number | null;

  @Metric('Dislikes given')
  dislikes!: number | null;

  @Metric('Rooms created')
  roomsCreated!: number | null;

  @Metric('Chat messages sent, hidden ones included')
  messagesSent!: number | null;

  @Metric('Voice joins')
  voiceJoins!: number | null;

  @Metric('Voice minutes')
  voiceMinutes!: number | null;
}

@ApiSchema({ name: 'AdminAnalyticsDaily' })
export class AdminAnalyticsDailyDto {
  @ApiProperty({
    type: [AdminAnalyticsDayDto],
    description: 'One entry per UTC day of the range, oldest first, today last and so far',
  })
  days!: AdminAnalyticsDayDto[];
}

@ApiSchema({ name: 'AdminAnalyticsMeta' })
export class AdminAnalyticsMeta {
  @ApiProperty({ format: 'date', description: 'Today in UTC; its numbers count so far' })
  today!: string;
}

@ApiSchema({ name: 'AdminAnalyticsDailyResponse' })
export class AdminAnalyticsDailyResponse {
  @ApiProperty()
  data!: AdminAnalyticsDailyDto;

  @ApiProperty()
  meta!: AdminAnalyticsMeta;
}

@ApiSchema({ name: 'AdminAnalyticsWaiting' })
export class AdminAnalyticsWaitingDto {
  @ApiProperty({ type: 'integer', description: 'Game reports waiting for review' })
  openGameReports!: number;

  @ApiProperty({ type: 'integer', description: 'Chat reports waiting for review' })
  openChatReports!: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When the oldest open Game report was made; null when none wait',
  })
  oldestGameReportAt!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When the oldest open chat report was made; null when none wait',
  })
  oldestChatReportAt!: string | null;
}

@ApiSchema({ name: 'AdminAnalyticsWaitingResponse' })
export class AdminAnalyticsWaitingResponse {
  @ApiProperty()
  data!: AdminAnalyticsWaitingDto;
}

@ApiSchema({ name: 'AdminAnalyticsGame' })
export class AdminAnalyticsGameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: GameStatus, enumName: 'GameStatus' })
  status!: GameStatus;

  @ApiProperty({ type: 'integer', format: 'int64', description: 'Plays in the range' })
  plays!: number;

  @ApiProperty({ type: 'integer', format: 'int64', description: 'Minutes played in the range' })
  minutes!: number;

  @ApiProperty({ description: 'Minutes per Play in the range, to two decimals' })
  minutesPerPlay!: number;
}

@ApiSchema({ name: 'AdminAnalyticsGames' })
export class AdminAnalyticsGamesDto {
  @ApiProperty({
    type: [AdminAnalyticsGameDto],
    description: 'At most 20 Games with the most Plays in the range, any status',
  })
  top!: AdminAnalyticsGameDto[];

  @ApiProperty({
    type: [AdminAnalyticsGameDto],
    description:
      'At most 20 active Games with at least 50 Plays and under 0.5 minutes per Play in the range, most Plays first',
  })
  fewMinutes!: AdminAnalyticsGameDto[];
}

@ApiSchema({ name: 'AdminAnalyticsGamesResponse' })
export class AdminAnalyticsGamesResponse {
  @ApiProperty()
  data!: AdminAnalyticsGamesDto;

  @ApiProperty()
  meta!: PageMeta;
}
