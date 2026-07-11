import type {
  AuthTokens,
  CreateProjectDto,
  CreateShareLinkDto,
  ErrorEnvelope,
  LoginDto,
  ProjectDto,
  RegisterDto,
  ShareLinkDto,
  UserDto,
} from '@graphforge/api-contracts';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const WS_BASE = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:4000';

export class ApiError extends Error {
  constructor(
    readonly envelope: ErrorEnvelope,
    readonly status: number,
  ) {
    super(envelope.message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await fetch(API_BASE + path, {
    method: opts.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const envelope: ErrorEnvelope = data ?? {
      code: 'INTERNAL',
      message: 'Request failed.',
      requestId: '',
    };
    throw new ApiError(envelope, res.status);
  }
  return data as T;
}

export interface AuthResponse {
  user: UserDto;
  tokens: AuthTokens;
}

export const api = {
  register: (body: RegisterDto) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body }),
  login: (body: LoginDto) => request<AuthResponse>('/auth/login', { method: 'POST', body }),
  me: (token: string) => request<UserDto>('/auth/me', { token }),
  listProjects: (token: string) => request<ProjectDto[]>('/projects', { token }),
  getProject: (token: string, id: string) => request<ProjectDto>(`/projects/${id}`, { token }),
  createProject: (token: string, body: CreateProjectDto) =>
    request<ProjectDto>('/projects', { method: 'POST', token, body }),
  deleteProject: (token: string, id: string) =>
    request<void>(`/projects/${id}`, { method: 'DELETE', token }),
  createShareLink: (token: string, projectId: string, body: CreateShareLinkDto) =>
    request<ShareLinkDto>(`/projects/${projectId}/share`, { method: 'POST', token, body }),
};
