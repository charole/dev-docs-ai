import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssistantService } from './assistant.service';
import { AssistantController } from './assistant.controller';
import { VectorModule } from '../vector/vector.module';
import {
  ChatSession,
  ChatMessage,
  Library,
  Document,
} from '../database/entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatSession, ChatMessage, Library, Document]),
    VectorModule,
  ],
  providers: [AssistantService],
  controllers: [AssistantController],
  exports: [AssistantService],
})
export class AssistantModule {}
