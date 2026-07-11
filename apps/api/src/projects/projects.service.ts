import { Injectable } from '@nestjs/common';
import {
  type CreateProjectDto,
  type ProjectDto,
  type UpdateProjectDto,
} from '@graphforge/api-contracts';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/app-exception';

interface ProjectRow {
  id: string;
  title: string;
  pluginId: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

function toDto(p: ProjectRow): ProjectDto {
  return {
    id: p.id,
    title: p.title,
    pluginId: p.pluginId,
    ownerId: p.ownerId,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<ProjectDto[]> {
    const rows = await this.prisma.project.findMany({
      where: { ownerId: userId },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(toDto);
  }

  async create(userId: string, dto: CreateProjectDto): Promise<ProjectDto> {
    const p = await this.prisma.project.create({
      data: { title: dto.title, pluginId: dto.pluginId, ownerId: userId },
    });
    return toDto(p);
  }

  /** Fetch a project the user OWNS, or throw. This is the IDOR guard. */
  async getOwnedOrThrow(userId: string, id: string): Promise<ProjectRow> {
    const p = await this.prisma.project.findUnique({ where: { id } });
    if (!p) throw AppException.notFound('Project not found.');
    if (p.ownerId !== userId) throw AppException.forbidden();
    return p;
  }

  async get(userId: string, id: string): Promise<ProjectDto> {
    return toDto(await this.getOwnedOrThrow(userId, id));
  }

  async update(userId: string, id: string, dto: UpdateProjectDto): Promise<ProjectDto> {
    await this.getOwnedOrThrow(userId, id);
    const p = await this.prisma.project.update({
      where: { id },
      data: { title: dto.title },
    });
    return toDto(p);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.getOwnedOrThrow(userId, id);
    await this.prisma.project.delete({ where: { id } });
  }

  async exists(projectId: string): Promise<boolean> {
    const count = await this.prisma.project.count({ where: { id: projectId } });
    return count > 0;
  }

  async isOwner(userId: string, projectId: string): Promise<boolean> {
    const p = await this.prisma.project.findUnique({ where: { id: projectId } });
    return !!p && p.ownerId === userId;
  }
}
