import { type DynamicModule, Module } from '@nestjs/common';
import { Env } from './common/env.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({})
export class AppModule {
  static forEnv(env: Env): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [HealthModule],
      providers: [{ provide: Env, useValue: env }],
      exports: [Env],
    };
  }
}
