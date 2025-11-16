import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VectorService } from './vector.service';
import { VectorController } from './vector.controller';
import { Document, Library } from '../database/entities';

@Module({
  imports: [TypeOrmModule.forFeature([Document, Library])],
  providers: [VectorService],
  controllers: [VectorController],
  exports: [VectorService],
})
export class VectorModule {}
