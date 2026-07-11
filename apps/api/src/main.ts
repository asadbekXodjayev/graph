import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { EnvService } from './config/env.module';
import { CollabService } from './collab/collab.service';
import { RequestIdMiddleware } from './common/request-id.middleware';
import type { AuthedRequest } from './common/authed-request';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const env = app.get(EnvService);

  // Behind nginx on the VM: trust the first proxy so client IPs (rate-limiting) are correct.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.use(helmet());
  app.enableCors({ origin: env.corsOrigins, credentials: true });

  const requestId = new RequestIdMiddleware();
  app.use((req: Request, res: Response, next: NextFunction) =>
    requestId.use(req as AuthedRequest, res, next),
  );

  await app.listen(env.values.API_PORT);
  // Attach the collaboration WebSocket server to the underlying HTTP server.
  app.get(CollabService).attachTo(app.getHttpServer());

  // eslint-disable-next-line no-console
  console.log(`GraphForge API listening on :${env.values.API_PORT}`);
}

void bootstrap();
