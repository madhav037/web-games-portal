export const isAdminPath = (path: string | null): boolean =>
  path !== null && /^\/admin(\/|$)/.test(path);
