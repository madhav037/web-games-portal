import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { migrationNames } from '@wgp/db';
import { Redis } from 'ioredis';
import { Pool } from 'pg';

export type DependencyState = 'up' | 'down';

export interface Readiness {
  postgres: DependencyState;
  migrations: DependencyState | 'unknown';
  redis: DependencyState;
}

@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly shippedMigrations = migrationNames();

  constructor(
    private readonly pool: Pool,
    private readonly redis: Redis,
  ) {}

  async readiness(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([
      this.probe(() => this.pool.query('select 1')),
      this.probe(() => this.redis.ping()),
    ]);
    const migrations = postgres === 'up' ? await this.probe(() => this.allMigrated()) : 'unknown';
    return { postgres, migrations, redis };
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
    await this.pool.end();
  }

  private async allMigrated(): Promise<void> {
    const { rows } = await this.pool.query<{ migration_name: string }>(
      'select migration_name from _prisma_migrations where finished_at is not null and rolled_back_at is null',
    );
    const applied = new Set(rows.map(({ migration_name }) => migration_name));
    const missing = this.shippedMigrations.filter((name) => !applied.has(name));
    if (missing.length > 0) throw new Error(`Migrations not applied: ${missing.join(', ')}`);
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
