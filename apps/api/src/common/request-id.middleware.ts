import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Response, NextFunction } from 'express';
import type { AuthedRequest } from './authed-request';

/** Assigns a request id used to correlate a safe client error with full server logs. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: AuthedRequest, res: Response, next: NextFunction): void {
    const incoming = req.header('x-request-id');
    req.requestId = incoming && incoming.length <= 100 ? incoming : randomUUID();
    res.setHeader('x-request-id', req.requestId);
    next();
  }
}
