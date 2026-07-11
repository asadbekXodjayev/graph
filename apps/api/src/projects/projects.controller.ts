import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CreateProjectDtoSchema,
  UpdateProjectDtoSchema,
  type CreateProjectDto,
  type UpdateProjectDto,
} from '@graphforge/api-contracts';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthedUser } from '../common/authed-request';
import { AppException } from '../common/app-exception';
import { ProjectsService } from './projects.service';

@Controller('projects')
@UseGuards(JwtAuthGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: AuthedUser | undefined) {
    return this.projects.list(this.uid(user));
  }

  @Post()
  @HttpCode(201)
  create(
    @Body(new ZodValidationPipe(CreateProjectDtoSchema)) dto: CreateProjectDto,
    @CurrentUser() user: AuthedUser | undefined,
  ) {
    return this.projects.create(this.uid(user), dto);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthedUser | undefined) {
    return this.projects.get(this.uid(user), id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateProjectDtoSchema)) dto: UpdateProjectDto,
    @CurrentUser() user: AuthedUser | undefined,
  ) {
    return this.projects.update(this.uid(user), id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string, @CurrentUser() user: AuthedUser | undefined) {
    return this.projects.remove(this.uid(user), id);
  }

  private uid(user: AuthedUser | undefined): string {
    if (!user) throw AppException.unauthorized();
    return user.id;
  }
}
