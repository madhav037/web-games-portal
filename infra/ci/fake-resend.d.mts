export interface FakeEmail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

export interface FakeResend {
  url: string;
  emails: FakeEmail[];
  failNext(count?: number): void;
  stop(): Promise<void>;
}

export function startFakeResend(port?: number): Promise<FakeResend>;
