import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, prismaProvider],
  exports: [CatalogService],
})
export class CatalogModule {}
