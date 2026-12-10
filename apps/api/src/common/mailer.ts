import { Injectable, Logger } from '@nestjs/common';
import { Env } from './env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const sendTimeoutMs = 5_000;

@Injectable()
export class Mailer {
  private readonly logger = new Logger('Mailer');

  constructor(private readonly env: Env) {}

  async send(mail: Mail): Promise<boolean> {
    const { RESEND_API_KEY: key, RESEND_FROM: from, RESEND_BASE_URL: baseUrl } = this.env;
    if (!key || !from) {
      this.logger.warn('Email not sent: RESEND_API_KEY and RESEND_FROM must both be set');
      return false;
    }
    try {
      const response = await fetch(new URL('/emails', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ...mail, from, to: [mail.to] }),
        signal: AbortSignal.timeout(sendTimeoutMs),
      });
      if (response.ok) return true;
      this.logger.warn(`Email not sent: Resend answered ${response.status}`);
    } catch (error) {
      this.logger.warn(`Email not sent: ${error instanceof Error ? error.name : 'unknown error'}`);
    }
    return false;
  }
}
