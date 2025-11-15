import { Injectable } from '@nestjs/common';
import { router, publicProcedure, type Context } from '@repo/trpc/server';

@Injectable()
export class TrpcService {
  /**
   * tRPC 라우터 생성 헬퍼
   */
  router = router;

  /**
   * Public procedure
   */
  procedure = publicProcedure;

  /**
   * 요청 컨텍스트 생성
   */
  createContext(): Context {
    return {};
  }
}
