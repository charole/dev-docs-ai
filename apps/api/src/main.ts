import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';

import { AppModule } from './app.module';
import { TrpcRouter } from './trpc/trpc.router';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // CORS 설정 (프로덕션에서는 환경 변수로 제한)
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',')
    : ['http://localhost:5050', 'http://localhost:3000'];
  
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // 전역 예외 필터 적용
  app.useGlobalFilters(new HttpExceptionFilter());

  // 전역 검증 파이프 적용
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // DTO에 정의되지 않은 속성 제거
      forbidNonWhitelisted: true, // DTO에 정의되지 않은 속성이 있으면 에러
      transform: true, // 자동 타입 변환
      transformOptions: {
        enableImplicitConversion: true,
      },
      disableErrorMessages: process.env.NODE_ENV === 'production', // 프로덕션에서는 에러 메시지 숨김
    }),
  );

  // tRPC 미들웨어 적용
  const trpcRouter = app.get(TrpcRouter);
  trpcRouter.applyMiddleware(app);

  await app.listen(3000);
  console.log('🚀 Server running on http://localhost:3000');
  console.log('📡 tRPC endpoint: http://localhost:3000/trpc');
}

void bootstrap();
