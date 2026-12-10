import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type AdminMe = Schemas['AdminMe'];
export type SecondFactorState = Schemas['SecondFactorState'];
export type SecondFactorSetup = Schemas['SecondFactorSetup'];
export type AdminGame = Schemas['AdminGame'];
export type AdminGameDetail = Schemas['AdminGameDetail'];
export type GameStatus = Schemas['GameStatus'];
export type HiddenReason = Schemas['HiddenReason'];
export type ListAdminGamesQuery = NonNullable<
  paths['/v1/admin/games']['get']['parameters']['query']
>;

export function createAdminApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  return {
    async getAdminMe(): Promise<AdminMe> {
      return unwrap(await client.GET('/v1/admin/me')).data;
    },
    async setUpSecondFactor(): Promise<SecondFactorSetup> {
      return unwrap(await client.POST('/v1/admin/second-factor/setup')).data;
    },
    async enableSecondFactor(code: string): Promise<AdminMe> {
      return unwrap(await client.POST('/v1/admin/second-factor/enable', { body: { code } })).data;
    },
    async verifySecondFactor(code: string): Promise<AdminMe> {
      return unwrap(await client.POST('/v1/admin/second-factor/verify', { body: { code } })).data;
    },
    async listAdminGames(query: ListAdminGamesQuery = {}): Promise<Schemas['AdminGameList']> {
      return unwrap(await client.GET('/v1/admin/games', { params: { query } }));
    },
    async getAdminGame(slug: string): Promise<AdminGameDetail> {
      return unwrap(await client.GET('/v1/admin/games/{slug}', { params: { path: { slug } } }))
        .data;
    },
    async hideGame(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/hide', { params: { path: { slug } } }),
      ).data;
    },
    async showGame(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/show', { params: { path: { slug } } }),
      ).data;
    },
    async markSameScreen(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/same-screen', { params: { path: { slug } } }),
      ).data;
    },
    async unmarkSameScreen(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.DELETE('/v1/admin/games/{slug}/same-screen', { params: { path: { slug } } }),
      ).data;
    },
  };
}

export type AdminApiClient = ReturnType<typeof createAdminApiClient>;
