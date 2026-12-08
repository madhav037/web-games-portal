import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AppError } from '../../common/errors.js';
import { HealthService, type Readiness } from './health.service.js';

const notReadyMessages: Record<keyof Readiness, string> = {
  postgres: 'postgres is unreachable',
  migrations: 'migrations are not all applied',
  redis: 'redis is unreachable',
};

@ApiExcludeController()
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('health')
  @Header('Cache-Control', 'no-store')
  alive(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready(): Promise<Readiness> {
    const readiness = await this.health.readiness();
    const fields = Object.keys(notReadyMessages) as (keyof Readiness)[];
    const down = fields.filter((field) => readiness[field] === 'down');
    if (down.length > 0) {
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        'Not ready',
        down.map((field) => ({ field, message: notReadyMessages[field] })),
      );
    }
    return readiness;
  }
}
