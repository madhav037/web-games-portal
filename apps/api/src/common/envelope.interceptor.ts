import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Page } from './page.js';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<object | undefined> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value === undefined) return undefined;
        return value instanceof Page
          ? { data: value.items, meta: { nextCursor: value.nextCursor } }
          : { data: value };
      }),
    );
  }
}
