import { AwsClient } from 'aws4fetch';
import type { ThumbnailStorageSettings } from '../common/env.js';

const requestTimeoutMs = 30_000;

export interface PutOptions {
  contentType: string;
  cacheControl: string;
}

export interface ObjectStorage {
  put(key: string, body: Uint8Array, options: PutOptions): Promise<void>;
  head(key: string): Promise<boolean>;
}

export class S3ObjectStorage implements ObjectStorage {
  private readonly client: AwsClient;
  private readonly bucketUrl: string;

  constructor({
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region,
  }: ThumbnailStorageSettings) {
    this.client = new AwsClient({
      accessKeyId,
      secretAccessKey,
      region,
      service: 's3',
      retries: 0,
    });
    this.bucketUrl = `${endpoint.replace(/\/+$/, '')}/${encodeURIComponent(bucket)}`;
  }

  async put(
    key: string,
    body: Uint8Array,
    { contentType, cacheControl }: PutOptions,
  ): Promise<void> {
    const response = await this.send(key, 'PUT', {
      body: new Uint8Array(body),
      headers: { 'content-type': contentType, 'cache-control': cacheControl },
    });
    if (!response.ok) {
      throw new Error(`Thumbnail storage answered HTTP ${response.status} to PUT ${key}`);
    }
  }

  async head(key: string): Promise<boolean> {
    const response = await this.send(key, 'HEAD', {});
    if (response.status === 404) {
      return false;
    }
    if (!response.ok) {
      throw new Error(`Thumbnail storage answered HTTP ${response.status} to HEAD ${key}`);
    }
    return true;
  }

  private async send(key: string, method: string, init: RequestInit): Promise<Response> {
    const response = await this.client.fetch(`${this.bucketUrl}/${key}`, {
      ...init,
      method,
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    await response.body?.cancel();
    return response;
  }
}
