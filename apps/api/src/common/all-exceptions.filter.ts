import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode, type ErrorEnvelope } from '@graphforge/api-contracts';
import type { Response } from 'express';
import { AppException } from './app-exception';
import type { AuthedRequest } from './authed-request';

function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.Validation;
    case 401:
      return ErrorCode.Unauthorized;
    case 403:
      return ErrorCode.Forbidden;
    case 404:
      return ErrorCode.NotFound;
    case 409:
      return ErrorCode.Conflict;
    case 429:
      return ErrorCode.RateLimited;
    default:
      return ErrorCode.Internal;
  }
}

/**
 * Maps every thrown error to the single ErrorEnvelope shape. User-safe message only;
 * full detail/stack is logged server-side, correlated by requestId. No leaks.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<AuthedRequest>();
    const requestId = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let envelope: ErrorEnvelope;

    if (exception instanceof AppException) {
      status = exception.status;
      envelope = {
        code: exception.code,
        message: exception.message,
        requestId,
        details: exception.details,
      };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const code = codeForStatus(status);
      // Never forward Nest's internal message for 5xx.
      const message =
        status >= 500 ? 'Something went wrong.' : safeHttpMessage(exception);
      envelope = { code, message, requestId };
    } else {
      envelope = { code: ErrorCode.Internal, message: 'Something went wrong.', requestId };
    }

    if (status >= 500) {
      this.logger.error(
        `[${requestId}] ${req.method} ${req.url} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    res.status(status).json(envelope);
  }
}

function safeHttpMessage(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') return response;
  if (response && typeof response === 'object' && 'message' in response) {
    const m = (response as { message: unknown }).message;
    if (typeof m === 'string') return m;
    if (Array.isArray(m) && m.every((x) => typeof x === 'string')) return m.join(', ');
  }
  return exception.message;
}
