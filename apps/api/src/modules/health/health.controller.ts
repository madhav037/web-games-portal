import { Controller, Get, Header } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import { HealthService, type Readiness } from './health.service.js';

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
    if (Object.values(readiness).includes('down')) {
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        'Not ready',
        Object.entries(readiness).map(([field, message]) => ({ field, message })),
      );
    }
    return readiness;
  }
}
