export interface FakeS3Object {
  body: Buffer;
  contentType: string;
  cacheControl: string | null;
}

export interface FakeS3 {
  url: string;
  objects: Map<string, FakeS3Object>;
  writes: string[];
  failNext(count?: number): void;
  stop(): Promise<void>;
}

export function startFakeS3(port?: number): Promise<FakeS3>;
