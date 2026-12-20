export interface FakeCloudflareTurnRequest {
  keyId: string;
  authorization: string | undefined;
  body: unknown;
}

export interface FakeCloudflareTurn {
  url: string;
  keyId: string;
  apiToken: string;
  requests: FakeCloudflareTurnRequest[];
  failNext(status?: number, body?: unknown): void;
  delay(ms: number): void;
  stop(): Promise<void>;
}

export function startFakeCloudflareTurn(options?: {
  keyId?: string;
  apiToken?: string;
  port?: number;
}): Promise<FakeCloudflareTurn>;
