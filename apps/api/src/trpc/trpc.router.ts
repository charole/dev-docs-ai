import { INestApplication, Injectable } from '@nestjs/common';
import * as trpcExpress from '@trpc/server/adapters/express';

import {
  router,
  createLinksRouter,
  createAssistantRouter,
  createVersionRouter,
  type Context,
} from '@repo/trpc/server';

import { LinksService } from '../links/links.service';
import { AssistantService } from '../assistant/assistant.service';
import { VersionService } from '../version/version.service';
import { TrpcService } from './trpc.service';

@Injectable()
export class TrpcRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly linksService: LinksService,
    private readonly assistantService: AssistantService,
    private readonly versionService: VersionService,
  ) {}

  /**
   * 앱 라우터 생성
   * 모든 서브 라우터들을 여기서 결합합니다
   */
  get appRouter() {
    return router({
      links: createLinksRouter(this.linksService),
      assistant: createAssistantRouter(
        this.assistantService as Parameters<typeof createAssistantRouter>[0],
      ),
      version: createVersionRouter(
        this.versionService as Parameters<typeof createVersionRouter>[0],
      ),
    });
  }

  /**
   * NestJS 앱에 tRPC 미들웨어 적용
   */
  applyMiddleware(app: INestApplication) {
    app.use(
      '/trpc',
      trpcExpress.createExpressMiddleware({
        router: this.appRouter,
        createContext: (): Context => this.trpc.createContext(),
      }),
    );
  }
}

export type AppRouter = TrpcRouter['appRouter'];
