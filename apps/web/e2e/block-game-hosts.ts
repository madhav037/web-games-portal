import type { Page } from '@playwright/test';

export const blockGameHosts = ({ page }: { page: Page }) =>
  page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());
