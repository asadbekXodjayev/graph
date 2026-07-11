import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthedRequest, AuthedUser } from './authed-request';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthedUser | undefined => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    return req.user;
  },
);
