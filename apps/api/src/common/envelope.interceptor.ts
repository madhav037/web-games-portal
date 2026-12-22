import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Page } from './page.js';
import { WithMeta } from './with-meta.js';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<object | undefined> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value === undefined) return undefined;
        if (value instanceof Page) {
          return { data: value.items, meta: { nextCursor: value.nextCursor } };
        }
        return value instanceof WithMeta ? { data: value.data, meta: value.meta } : { data: value };
      }),
    );
  }
}
