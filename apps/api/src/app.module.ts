import { Module } from '@nestjs/common';

import { LinksModule } from './links/links.module';
import { TrpcModule } from './trpc/trpc.module';

import { AppService } from './app.service';
import { AppController } from './app.controller';

@Module({
  imports: [LinksModule, TrpcModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
