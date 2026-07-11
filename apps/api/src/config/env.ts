import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().default('file:./dev.db'),
  JWT_ACCESS_SECRET: z.string().min(8).default('dev-access-secret-please-change'),
  JWT_REFRESH_SECRET: z.string().min(8).default('dev-refresh-secret-please-change'),
  SHARE_TOKEN_SECRET: z.string().min(8).default('dev-share-secret-please-change'),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().positive().default(1209600),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const env = envSchema.parse(process.env);
  if (env.NODE_ENV === 'production') {
    const secrets = {
      JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET,
      JWT_REFRESH_SECRET: env.JWT_REFRESH_SECRET,
      SHARE_TOKEN_SECRET: env.SHARE_TOKEN_SECRET,
    };
    for (const [key, value] of Object.entries(secrets)) {
      if (value.startsWith('dev-')) {
        throw new Error(`Refusing to start in production with a default ${key}. Set a strong secret.`);
      }
    }
  }
  return env;
}
