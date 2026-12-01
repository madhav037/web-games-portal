import { type ApiClient, createApiClient } from '@wgp/api-contract';
import { readApiBaseUrl } from './env';

export function apiClient(signal?: AbortSignal): ApiClient {
  return createApiClient({ baseUrl: readApiBaseUrl(process.env.API_BASE_URL), signal });
}
