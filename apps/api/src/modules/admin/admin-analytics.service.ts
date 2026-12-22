import { Injectable } from '@nestjs/common';
import { PrismaClient, type SiteStatsDaily } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { WithMeta } from '../../common/with-meta.js';
import {
  type AdminAnalyticsDailyDto,
  type AdminAnalyticsDayDto,
  type AdminAnalyticsMeta,
  type AdminAnalyticsWaitingDto,
  type AnalyticsRange,
  analyticsMetrics,
} from './admin-analytics.dto.js';

const dayMs = 24 * 60 * 60 * 1000;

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
}
