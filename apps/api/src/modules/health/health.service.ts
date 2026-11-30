import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Pool } from 'pg';

export type DependencyState = 'up' | 'down';

export interface Readiness {
  postgres: DependencyState;
  redis: DependencyState;
}

@Injectable()
export class HealthService implements OnModuleDestroy {
  constructor(
    private readonly pool: Pool,
    private readonly redis: Redis,
  ) {}

  async readiness(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([
      this.probe(() => this.pool.query('select 1')),
      this.probe(() => this.redis.ping()),
    ]);
    return { postgres, redis };
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
    await this.pool.end();
  }

  private async probe(check: () => Promise<unknown>): Promise<DependencyState> {
    try {
      await check();
      return 'up';
    } catch {
      return 'down';
    }
  }
}
