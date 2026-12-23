import type { IncomingMessage, ServerResponse } from 'node:http';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { readCookie, sessionCookie } from '../auth/host-cookie.js';
import { SessionsService } from '../auth/sessions.service.js';
import { signedInAccount } from '../auth/signed-in.js';
import { UsersService } from '../users/users.service.js';
import type { SecondFactorState } from './admin.dto.js';
import { SecondFactorService } from './second-factor.service.js';

export interface AdminSession {
  userId: string;
  sessionToken: string;
  secondFactor: SecondFactorState;
}

export type AdminStep = 'any' | 'set-up' | 'verify' | 'panel';

const refusals: Record<AdminStep, Partial<Record<SecondFactorState, () => AppError>>> = {
  any: {},
  'set-up': {
    required: () =>
      new AppError('SECOND_FACTOR_REQUIRED', 'Enter a code from your authenticator app'),
    verified: () => new AppError('NOT_FOUND', 'Two-factor is already on'),
  },
  verify: {
    'setup-required': () =>
      new AppError('SECOND_FACTOR_SETUP_REQUIRED', 'Set up your authenticator app first'),
  },
  panel: {
    'setup-required': () =>
      new AppError('SECOND_FACTOR_SETUP_REQUIRED', 'Set up your authenticator app first'),
    required: () =>
      new AppError('SECOND_FACTOR_REQUIRED', 'Enter a code from your authenticator app'),
  },
};

@Injectable()
export class AdminAccess {
  constructor(
    private readonly sessions: SessionsService,
    private readonly users: UsersService,
    private readonly secondFactor: SecondFactorService,
    private readonly env: Env,
  ) {}

  async admit(
    request: IncomingMessage,
    response: ServerResponse,
    step: AdminStep,
  ): Promise<AdminSession> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    if (!(await this.users.isAdmin(userId))) throw new AppError('NOT_FOUND', 'Not found');
    if (!this.env.ADMIN_TOTP_KEY) {
      throw new AppError('ADMIN_NOT_CONFIGURED', 'The admin panel is not set up on this server');
    }
    const sessionToken = readCookie(request, sessionCookie) ?? '';
    const secondFactor = await this.secondFactor.state(userId, sessionToken);
    const refusal = refusals[step][secondFactor];
    if (refusal) throw refusal();
    return { userId, sessionToken, secondFactor };
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly access: AdminAccess) {}

  async canActivate(context: ExecutionContext): Promise<true> {
    const http = context.switchToHttp();
    await this.access.admit(http.getRequest(), http.getResponse(), 'any');
    return true;
  }
}
