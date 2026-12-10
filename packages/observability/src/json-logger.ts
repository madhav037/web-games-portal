import { ConsoleLogger } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

function isFieldRecord(message: unknown): message is Record<string, unknown> {
  return typeof message === 'object' && message !== null && !Array.isArray(message);
}

export class JsonLogger extends ConsoleLogger {
  constructor() {
    super({ json: true });
  }

  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    const requestId = currentRequestId();
    const { message, ...logObject } = super.getJsonLogObject(...args);
    const fields = isFieldRecord(message) ? message : { message };
    return {
      ...logObject,
      ...(requestId === undefined ? {} : { requestId }),
      ...fields,
    } as ReturnType<ConsoleLogger['getJsonLogObject']>;
  }
}
