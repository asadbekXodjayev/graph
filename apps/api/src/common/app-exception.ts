import { ErrorCode } from '@graphforge/api-contracts';

export interface ErrorDetail {
  path: string;
  message: string;
}

/** Domain error carrying a stable code + HTTP status + user-safe message. */
export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppException';
  }

  static validation(details: ErrorDetail[]): AppException {
    return new AppException(ErrorCode.Validation, 400, 'Validation failed.', details);
  }
  static unauthorized(message = 'Authentication required.'): AppException {
    return new AppException(ErrorCode.Unauthorized, 401, message);
  }
  static forbidden(message = 'You do not have access to this resource.'): AppException {
    return new AppException(ErrorCode.Forbidden, 403, message);
  }
  static notFound(message = 'Not found.'): AppException {
    return new AppException(ErrorCode.NotFound, 404, message);
  }
  static conflict(message = 'Already exists.'): AppException {
    return new AppException(ErrorCode.Conflict, 409, message);
  }
}
