import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import {
  type AuthTokens,
  type LoginDto,
  type RegisterDto,
  type UserDto,
} from '@graphforge/api-contracts';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/app-exception';
import { TokensService } from './tokens.service';

export interface AuthResult {
  user: UserDto;
  tokens: AuthTokens;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw AppException.conflict('An account with this email already exists.');
    const passwordHash = await hash(dto.password);
    const user = await this.prisma.user.create({
      data: { email: dto.email, passwordHash, name: dto.name ?? null },
    });
    return this.issue(user);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash) throw AppException.unauthorized('Invalid email or password.');
    const ok = await verify(user.passwordHash, dto.password);
    if (!ok) throw AppException.unauthorized('Invalid email or password.');
    return this.issue(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const { sub } = this.tokens.verifyRefresh(refreshToken);
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    if (!user) throw AppException.unauthorized('Account no longer exists.');
    return this.issue(user);
  }

  private issue(user: { id: string; email: string; name: string | null }): AuthResult {
    return {
      user: { id: user.id, email: user.email, name: user.name },
      tokens: {
        accessToken: this.tokens.signAccess(user),
        refreshToken: this.tokens.signRefresh(user),
        expiresIn: this.tokens.accessTtl,
      },
    };
  }
}
