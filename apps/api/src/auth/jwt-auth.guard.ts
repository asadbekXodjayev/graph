import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AppException } from '../common/app-exception';
import type { AuthedRequest } from '../common/authed-request';
import { TokensService } from './tokens.service';

/** Requires a valid user access token (Bearer). Attaches `req.user`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw AppException.unauthorized();
    const claims = this.tokens.verifyAccess(token);
    req.user = { id: claims.sub, email: claims.email };
    return true;
  }
}
