export function readAdsenseClient(value: string | undefined): string | undefined {
  if (!value || value === 'off') return undefined;
  if (!/^ca-pub-\d{16}$/.test(value)) {
    throw new Error(
      `NEXT_PUBLIC_ADSENSE_CLIENT must be empty or ca-pub- and 16 digits, such as ca-pub-1234567890123456 (see apps/web/.env.example), got: ${JSON.stringify(value)}`,
    );
  }
  return value;
}

export const adsenseClient = readAdsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);
