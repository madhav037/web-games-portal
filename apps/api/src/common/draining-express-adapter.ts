import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { ExpressAdapter } from '@nestjs/platform-express';

export class DrainingExpressAdapter extends ExpressAdapter {
  private readonly answering = new Set<ServerResponse>();
  private draining = false;

  constructor() {
    super();
    this.instance.use((_request: IncomingMessage, response: ServerResponse, next: () => void) => {
      if (this.draining) {
        response.setHeader('connection', 'close');
      } else {
        this.answering.add(response);
        response.on('close', () => this.answering.delete(response));
      }
      next();
    });
  }

  override async beforeClose(): Promise<void> {
    super.beforeClose();
    this.draining = true;
    for (const response of this.answering) {
      if (!response.headersSent) response.setHeader('connection', 'close');
    }
    const server = this.getHttpServer() as Server | undefined;
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
  }
}
