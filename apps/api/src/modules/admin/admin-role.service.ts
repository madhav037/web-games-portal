import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { SessionsService } from '../auth/sessions.service.js';
import { UsersService } from '../users/users.service.js';

export const adminCommands = ['grant', 'revoke', 'reset-2fa'] as const;
export type AdminCommand = (typeof adminCommands)[number];

@Injectable()
export class AdminRoleService implements OnModuleDestroy {
  private readonly logger = new Logger('AdminRole');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
  ) {}

  async run(command: AdminCommand, email: string): Promise<boolean> {
    const userId =
      command === 'reset-2fa'
        ? await this.users.idOf(email)
        : await this.users.setRole(email, command === 'grant' ? 'admin' : 'player');
    if (!userId) return false;
    if (command !== 'grant') {
      await this.prisma.adminSecondFactor.deleteMany({ where: { userId } });
      await this.sessions.forgetSecondFactors(userId);
    }
    if (command === 'revoke') await this.sessions.endAll(userId);
    this.logger.log({ event: `admin-${command}`, userId });
    return true;
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
