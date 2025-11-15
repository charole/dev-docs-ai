import { INestApplication, Injectable } from '@nestjs/common';
import * as trpcExpress from '@trpc/server/adapters/express';

import { router, createLinksRouter, type Context } from '@repo/trpc/server';

import { LinksService } from '../links/links.service';
import { TrpcService } from './trpc.service';

@Injectable()
export class TrpcRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly linksService: LinksService,
  ) {}

  /**
   * 앱 라우터 생성
   * 모든 서브 라우터들을 여기서 결합합니다
   */
  get appRouter() {
    return router({
      links: createLinksRouter(this.linksService),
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
