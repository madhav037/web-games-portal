import { ApiError } from '@wgp/api-contract';
import {
  type AdminApiClient,
  createAdminApiClient,
  type GameStatus,
  type HiddenReason,
} from '@wgp/api-contract/admin';
import { browserClientOptions } from './browser-api';

export function adminApi(signal?: AbortSignal): AdminApiClient {
  return createAdminApiClient(browserClientOptions(signal));
}

export type AdminGate = 'not-found' | 'setup-required' | 'required' | 'unavailable';

const gates: Partial<Record<string, AdminGate>> = {
  NOT_SIGNED_IN: 'not-found',
  NOT_FOUND: 'not-found',
  SECOND_FACTOR_SETUP_REQUIRED: 'setup-required',
  SECOND_FACTOR_REQUIRED: 'required',
  ADMIN_NOT_CONFIGURED: 'unavailable',
};

export function adminGate(error: unknown): AdminGate | undefined {
  return error instanceof ApiError ? gates[error.code] : undefined;
}

const hiddenReasons: Record<HiddenReason, string> = {
  manual: 'Hidden by an admin',
  brand: 'Brand filter',
  notFamilySafe: 'Family-safe filter',
  unsupportedHost: 'Unsupported host',
  removedFromFeed: 'Removed by its Feed',
};

export function statusReason(status: GameStatus, reason: HiddenReason | null): string | null {
  if (status === 'broken') return 'Health check';
  return status === 'hidden' && reason ? hiddenReasons[reason] : null;
}

export const groupedKey = (key: string): string => key.match(/.{1,4}/g)?.join(' ') ?? key;
