import { ConsoleLogger } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

export class JsonLogger extends ConsoleLogger {
  constructor() {
    super({ json: true });
  }

  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    const requestId = currentRequestId();
    const logObject = super.getJsonLogObject(...args);
    return requestId === undefined ? logObject : { ...logObject, requestId };
  }
}
