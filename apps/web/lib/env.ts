export function readApiBaseUrl(value: string | undefined): string {
  if (!value || !URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(
      `API_BASE_URL must be an http(s) URL such as http://localhost:3001 (see apps/web/.env.example), got: ${value === undefined ? 'nothing' : JSON.stringify(value)}`,
    );
  }
  return value;
}
