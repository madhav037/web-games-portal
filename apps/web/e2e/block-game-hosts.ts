import type { Page } from '@playwright/test';

export const gameHosts = /^https:\/\/([a-z0-9-]+\.)?(playgama|gamepix|gamedistribution)\.com\//;

export const blockGameHosts = ({ page }: { page: Page }) =>
  page.route(gameHosts, (route) => route.abort());
