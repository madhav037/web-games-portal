import { Injectable } from '@nestjs/common';
import { type GameStatus, PrismaClient, type SiteStatsDaily } from '@wgp/db';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { WithMeta } from '../../common/with-meta.js';
import {
  type AdminAnalyticsDailyDto,
  type AdminAnalyticsDayDto,
  type AdminAnalyticsGameDto,
  type AdminAnalyticsGamesDto,
  type AdminAnalyticsMeta,
  type AdminAnalyticsWaitingDto,
  type AnalyticsRange,
  analyticsMetrics,
} from './admin-analytics.dto.js';

const dayMs = 24 * 60 * 60 * 1000;

export const analyticsGamesLimit = 20;
export const fewMinutesMinimumPlays = 50;
export const fewMinutesMaximumPerPlay = 0.5;
export const analyticsGamesCacheSeconds = 5 * 60;

interface AnalyticsGameRow {
  list: 'top' | 'fewMinutes';
  slug: string;
  title: string;
  status: GameStatus;
  plays: bigint;
  minutes: bigint;
  minutesPerPlay: number;
}

const utcDay = (date: Date) => date.toISOString().slice(0, 10);

function analyticsDay(date: string, row: SiteStatsDaily | undefined): AdminAnalyticsDayDto {
  const metrics = analyticsMetrics.map((metric) => {
    const value = row?.[metric];
    return [metric, value === null || value === undefined ? null : Number(value)];
  });
  return { date, ...Object.fromEntries(metrics) } as AdminAnalyticsDayDto;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
    private readonly redis: Redis,
  ) {}

  async daily(days: AnalyticsRange): Promise<WithMeta<AdminAnalyticsDailyDto, AdminAnalyticsMeta>> {
    const today = utcDay(this.clock.now());
    const dates = Array.from({ length: days }, (_, index) =>
      utcDay(new Date(Date.parse(today) - (days - 1 - index) * dayMs)),
    );
    const rows = await this.prisma.siteStatsDaily.findMany({
      where: { date: { gte: new Date(dates[0] ?? today), lte: new Date(today) } },
    });
    const byDate = new Map(rows.map((row) => [utcDay(row.date), row]));
    return new WithMeta(
      { days: dates.map((date) => analyticsDay(date, byDate.get(date))) },
      { today },
    );
  }

  async waiting(): Promise<AdminAnalyticsWaitingDto> {
    const [games, chats] = await Promise.all([
      this.prisma.report.aggregate({
        where: { status: 'open' },
        _count: { _all: true },
        _min: { createdAt: true },
      }),
      this.prisma.chatReport.aggregate({
        where: { status: 'open' },
        _count: { _all: true },
        _min: { createdAt: true },
      }),
    ]);
    return {
      openGameReports: games._count._all,
      openChatReports: chats._count._all,
      oldestGameReportAt: games._min.createdAt?.toISOString() ?? null,
      oldestChatReportAt: chats._min.createdAt?.toISOString() ?? null,
    };
  }

  async games(
    days: AnalyticsRange,
  ): Promise<WithMeta<AdminAnalyticsGamesDto, { nextCursor: null }>> {
    const today = utcDay(this.clock.now());
    const key = `admin-analytics:games:${days}:${today}`;
    const hit = await this.redis.get(key).catch(() => null);
    const games =
      hit === null
        ? await this.rankGames(days, today)
        : (JSON.parse(hit) as AdminAnalyticsGamesDto);
    if (hit === null) {
      await this.redis
        .set(key, JSON.stringify(games), 'EX', analyticsGamesCacheSeconds)
        .catch(() => undefined);
    }
    return new WithMeta(games, { nextCursor: null });
  }

  private async rankGames(days: AnalyticsRange, today: string): Promise<AdminAnalyticsGamesDto> {
    const rows = await this.prisma.$queryRaw<AnalyticsGameRow[]>`
      with ranged as (
        select g.slug, g.title, g.status::text as status,
          sum(s.plays)::bigint as plays, sum(s.minutes)::bigint as minutes
        from game_stats_daily s join games g on g.id = s.game_id
        where s.date > ${today}::date - ${days}::int and s.date <= ${today}::date
        group by g.id),
      measured as (
        select *, coalesce(round(minutes::numeric / nullif(plays, 0), 2), 0)::float8 as "minutesPerPlay"
        from ranged)
      (select 'top' as list, * from measured
        order by plays desc, minutes desc, slug limit ${analyticsGamesLimit}::int)
      union all
      (select 'fewMinutes' as list, * from measured
        where status = 'active' and plays >= ${fewMinutesMinimumPlays}::int
          and minutes < plays * ${fewMinutesMaximumPerPlay}::numeric
        order by plays desc, slug limit ${analyticsGamesLimit}::int)`;
    const listed = (list: AnalyticsGameRow['list']): AdminAnalyticsGameDto[] =>
      rows
        .filter((row) => row.list === list)
        .map(({ slug, title, status, plays, minutes, minutesPerPlay }) => ({
          slug,
          title,
          status,
          plays: Number(plays),
          minutes: Number(minutes),
          minutesPerPlay,
        }));
    return { top: listed('top'), fewMinutes: listed('fewMinutes') };
  }
}
