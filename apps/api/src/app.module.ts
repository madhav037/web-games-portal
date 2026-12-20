import { type DynamicModule, Logger, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { MetricsEndpoint, metricsRegistry, Registry } from '@wgp/observability';
import { Clock } from './common/clock.js';
import { Env } from './common/env.js';
import { EnvelopeInterceptor } from './common/envelope.interceptor.js';
import { ErrorFilter } from './common/error.filter.js';
import { validationPipe } from './common/validation.pipe.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ChallengesModule } from './modules/challenges/challenges.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { FriendsModule } from './modules/friends/friends.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LibraryModule } from './modules/library/library.module.js';
import { RatingsModule } from './modules/ratings/ratings.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';

@Module({})
export class AppModule {
  static forEnv(
    env: Env,
    imports: DynamicModule['imports'] = [],
    clock: Clock = new Clock(),
  ): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        HealthModule,
        CatalogModule,
        ChallengesModule,
        EventsModule,
        ReportsModule,
        AuthModule,
        LibraryModule,
        RatingsModule,
        AdminModule,
        ...(env.FRIEND_ROOMS === 'on' ? [RoomsModule, FriendsModule] : []),
        ...imports,
      ],
      providers: [
        { provide: Env, useValue: env },
        { provide: Clock, useValue: clock },
        { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
        { provide: APP_FILTER, useClass: ErrorFilter },
        { provide: APP_PIPE, useValue: validationPipe },
        { provide: Registry, useFactory: metricsRegistry },
        {
          provide: MetricsEndpoint,
          inject: [Registry],
          useFactory: (registry: Registry) =>
            new MetricsEndpoint(env.METRICS_PORT, registry, new Logger('Metrics')),
        },
      ],
      exports: [Env, Clock, Registry],
    };
  }
}
