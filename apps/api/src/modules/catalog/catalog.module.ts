import { Module } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { Env } from '../../common/env.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';

@Module({
  controllers: [CatalogController],
  providers: [
    CatalogService,
    {
      provide: PrismaClient,
      inject: [Env],
      useFactory: (env: Env) => createPrismaClient(env.DATABASE_URL),
    },
  ],
})
export class CatalogModule {}
