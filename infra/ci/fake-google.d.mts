export interface FakeGoogle {
  url: string;
  env: {
    GOOGLE_AUTHORIZATION_URL: string;
    GOOGLE_TOKEN_URL: string;
    GOOGLE_USERINFO_URL: string;
  };
  stop(): Promise<void>;
}

export function startFakeGoogle(port?: number): Promise<FakeGoogle>;
