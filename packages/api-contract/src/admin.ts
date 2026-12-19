import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type AdminMe = Schemas['AdminMe'];
export type SecondFactorState = Schemas['SecondFactorState'];
export type SecondFactorSetup = Schemas['SecondFactorSetup'];
export type AdminGame = Schemas['AdminGame'];
export type AdminGameDetail = Schemas['AdminGameDetail'];
export type GameText = Schemas['GameText'];
export type GameStatus = Schemas['GameStatus'];
export type HiddenReason = Schemas['HiddenReason'];
export type ListAdminGamesQuery = NonNullable<
  paths['/v1/admin/games']['get']['parameters']['query']
>;
export type AdminReportedGame = Schemas['AdminReportedGame'];
export type ReportReasonKey = Schemas['ReportReasonKey'];
export type ListAdminReportsQuery = NonNullable<
  paths['/v1/admin/reports']['get']['parameters']['query']
>;
export type AdminReportedAccount = Schemas['AdminReportedAccount'];
export type AdminAccountChatReports = Schemas['AdminAccountChatReports'];
export type AdminChatReport = Schemas['AdminChatReport'];
export type ChatReportEvidence = Schemas['ChatReportEvidence'];
export type ChatReportReasonKey = Schemas['ChatReportReasonKey'];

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
    async featureGame(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/feature', { params: { path: { slug } } }),
      ).data;
    },
    async unfeatureGame(slug: string): Promise<AdminGameDetail> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/unfeature', { params: { path: { slug } } }),
      ).data;
    },
    async listAdminReports(
      query: ListAdminReportsQuery = {},
    ): Promise<Schemas['AdminReportQueue']> {
      return unwrap(await client.GET('/v1/admin/reports', { params: { query } }));
    },
    async listAdminChatReports(
      query: ListAdminReportsQuery = {},
    ): Promise<Schemas['AdminChatReportQueue']> {
      return unwrap(await client.GET('/v1/admin/chat-reports', { params: { query } }));
    },
    async getAdminChatReports(memberId: string): Promise<AdminAccountChatReports> {
      return unwrap(
        await client.GET('/v1/admin/chat-reports/{memberId}', { params: { path: { memberId } } }),
      ).data;
    },
    async resolveReports(slug: string): Promise<Schemas['ResolvedReports']> {
      return unwrap(
        await client.POST('/v1/admin/games/{slug}/reports/resolve', {
          params: { path: { slug } },
        }),
      ).data;
    },
    async setGameText(slug: string, text: GameText): Promise<AdminGameDetail> {
      return unwrap(
        await client.PUT('/v1/admin/games/{slug}/text', {
          params: { path: { slug } },
          body: text,
        }),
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
