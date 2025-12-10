import { Module } from '@nestjs/common';

import { LinksModule } from '../links/links.module';
import { AssistantModule } from '../assistant/assistant.module';
import { VersionModule } from '../version/version.module';

import { TrpcService } from './trpc.service';
import { TrpcRouter } from './trpc.router';

@Module({
  imports: [LinksModule, AssistantModule, VersionModule],
  providers: [TrpcService, TrpcRouter],
  exports: [TrpcService, TrpcRouter],
})
export class TrpcModule {}
