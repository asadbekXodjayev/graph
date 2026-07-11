import { Global, Injectable, Module } from '@nestjs/common';
import { Env, loadEnv } from './env';

@Injectable()
export class EnvService {
  readonly values: Env = loadEnv();

  get corsOrigins(): string[] {
    return this.values.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

@Global()
@Module({
  providers: [EnvService],
  exports: [EnvService],
})
export class EnvModule {}
