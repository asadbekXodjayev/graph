import { z } from 'zod';

export const CreateProjectDtoSchema = z.object({
  title: z.string().trim().min(1).max(120),
  pluginId: z.string().trim().min(1).max(64),
});
export type CreateProjectDto = z.infer<typeof CreateProjectDtoSchema>;

export const UpdateProjectDtoSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
});
export type UpdateProjectDto = z.infer<typeof UpdateProjectDtoSchema>;

export const ProjectDtoSchema = z.object({
  id: z.string(),
  title: z.string(),
  pluginId: z.string(),
  ownerId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProjectDto = z.infer<typeof ProjectDtoSchema>;
