import { Body, Controller, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CreateShareLinkDtoSchema, type CreateShareLinkDto } from '@graphforge/api-contracts';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthedUser } from '../common/authed-request';
import { AppException } from '../common/app-exception';
import { ShareService } from './share.service';

@Controller('projects/:projectId/share')
@UseGuards(JwtAuthGuard)
export class ShareController {
  constructor(private readonly share: ShareService) {}

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post()
  @HttpCode(201)
  create(
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateShareLinkDtoSchema)) dto: CreateShareLinkDto,
    @CurrentUser() user: AuthedUser | undefined,
  ) {
    if (!user) throw AppException.unauthorized();
    return this.share.create(user.id, projectId, dto);
  }
}
