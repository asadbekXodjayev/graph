import { Injectable } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import {
  type AccessTokenClaims,
  type GuestTokenClaims,
  type ShareScope,
} from '@graphforge/api-contracts';
import { EnvService } from '../config/env.module';
import { AppException } from '../common/app-exception';

interface UserLike {
  id: string;
  email: string;
}

/** Signs & verifies the three token kinds: user access, user refresh, guest share-link. */
@Injectable()
export class TokensService {
  constructor(private readonly env: EnvService) {}

  get accessTtl(): number {
    return this.env.values.JWT_ACCESS_TTL;
  }

  signAccess(user: UserLike): string {
    return jwt.sign({ email: user.email, typ: 'access' }, this.env.values.JWT_ACCESS_SECRET, {
      subject: user.id,
      expiresIn: this.env.values.JWT_ACCESS_TTL,
    });
  }

  signRefresh(user: UserLike): string {
    return jwt.sign({ typ: 'refresh' }, this.env.values.JWT_REFRESH_SECRET, {
      subject: user.id,
      expiresIn: this.env.values.JWT_REFRESH_TTL,
    });
  }

  signGuest(shareLinkId: string, projectId: string, scope: ShareScope, ttlSec: number): string {
    return jwt.sign({ projectId, scope, typ: 'guest' }, this.env.values.SHARE_TOKEN_SECRET, {
      subject: shareLinkId,
      expiresIn: ttlSec,
    });
  }

  verifyAccess(token: string): AccessTokenClaims {
    const payload = this.verify(token, this.env.values.JWT_ACCESS_SECRET);
    if (payload.typ !== 'access' || typeof payload.sub !== 'string') {
      throw AppException.unauthorized('Invalid access token.');
    }
    return { sub: payload.sub, email: String(payload.email ?? ''), typ: 'access' };
  }

  verifyRefresh(token: string): { sub: string } {
    const payload = this.verify(token, this.env.values.JWT_REFRESH_SECRET);
    if (payload.typ !== 'refresh' || typeof payload.sub !== 'string') {
      throw AppException.unauthorized('Invalid refresh token.');
    }
    return { sub: payload.sub };
  }

  verifyGuest(token: string): GuestTokenClaims {
    const payload = this.verify(token, this.env.values.SHARE_TOKEN_SECRET);
    if (
      payload.typ !== 'guest' ||
      typeof payload.sub !== 'string' ||
      typeof payload.projectId !== 'string' ||
      (payload.scope !== 'view' && payload.scope !== 'edit')
    ) {
      throw AppException.unauthorized('Invalid share token.');
    }
    return {
      sub: payload.sub,
      projectId: payload.projectId,
      scope: payload.scope,
      typ: 'guest',
    };
  }

  private verify(token: string, secret: string): jwt.JwtPayload {
    try {
      const decoded = jwt.verify(token, secret);
      if (typeof decoded === 'string') throw new Error('unexpected string payload');
      return decoded;
    } catch {
      throw AppException.unauthorized('Invalid or expired token.');
    }
  }
}
