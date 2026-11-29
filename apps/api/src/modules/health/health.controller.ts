import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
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
    if (Object.values(readiness).includes('down')) throw new ServiceUnavailableException(readiness);
    return readiness;
  }
}
