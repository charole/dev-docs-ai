import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { TrpcRouter } from './trpc/trpc.router';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();

  // tRPC 미들웨어 적용
  const trpcRouter = app.get(TrpcRouter);
  trpcRouter.applyMiddleware(app);

  await app.listen(3000);
  console.log('🚀 Server running on http://localhost:3000');
  console.log('📡 tRPC endpoint: http://localhost:3000/trpc');
}

void bootstrap();
