import { type ApiClient, createApiClient } from '@wgp/api-contract';
import { readApiBaseUrl } from './env';

const requiredTimeoutMs = 5000;
const optionalTimeoutMs = 3000;

export function apiClient(signal = AbortSignal.timeout(requiredTimeoutMs)): ApiClient {
  return createApiClient({ baseUrl: readApiBaseUrl(process.env.API_BASE_URL), signal });
}

export async function loadOptional<T>(
  what: string,
  load: (api: ApiClient) => Promise<T[]>,
): Promise<T[]> {
  try {
    return await load(apiClient(AbortSignal.timeout(optionalTimeoutMs)));
  } catch (error) {
    console.error('%s unavailable, rendering the page without them', what, error);
    return [];
  }
}
