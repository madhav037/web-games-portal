import 'reflect-metadata';
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Clock } from './common/clock.js';
import { Env } from './common/env.js';
import { JsonLogger } from './common/json-logger.js';
import { prismaProvider } from './common/prisma.js';
import {
  adminCommands,
  type AdminCommand,
  AdminRoleService,
} from './modules/admin/admin-role.service.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsersModule } from './modules/users/users.module.js';

const usage = `Usage: pnpm admin:grant <email> | pnpm admin:revoke <email> | pnpm admin:reset-2fa <email>`;

const isAdminCommand = (value: string | undefined): value is AdminCommand =>
  adminCommands.some((command) => command === value);

export async function runAdminCommand(args: string[], env: Env): Promise<number> {
  const logger = new Logger('AdminCommand');
  const [command, email] = args;
  if (!isAdminCommand(command) || !email) {
    logger.error(usage);
    return 2;
  }

  @Module({
    imports: [AuthModule, UsersModule],
    providers: [
      AdminRoleService,
      prismaProvider,
      { provide: Env, useValue: env },
      { provide: Clock, useValue: new Clock() },
    ],
  })
  class AdminCommandModule {}

  const app = await NestFactory.createApplicationContext(
    { module: AdminCommandModule, global: true, exports: [Env, Clock] },
    { logger: new JsonLogger(), abortOnError: false },
  );
  try {
    if (await app.get(AdminRoleService).run(command, email)) return 0;
    logger.error('No Account has that email; sign in once on the site first');
    return 1;
  } finally {
    await app.close();
  }
}
