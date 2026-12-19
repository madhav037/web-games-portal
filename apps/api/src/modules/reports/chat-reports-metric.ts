import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Gauge, metricNames, Registry } from '@wgp/observability';
import { ReportsService } from './reports.service.js';

@Injectable()
export class ChatReportsMetric implements OnModuleInit {
  constructor(
    private readonly registry: Registry,
    private readonly reports: ReportsService,
  ) {}

  onModuleInit(): void {
    const reports = this.reports;
    new Gauge({
      name: metricNames.chatReportsOldestOpen,
      help: 'Age in seconds of the oldest open chat report, 0 when none is open',
      registers: [this.registry],
      async collect() {
        this.set(await reports.oldestOpenChatReportSeconds());
      },
    });
  }
}
