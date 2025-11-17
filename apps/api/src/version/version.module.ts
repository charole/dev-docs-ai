import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VersionService } from './version.service';
import { VersionController } from './version.controller';
import { VersionChange, Library, Document } from '../database/entities';

@Module({
  imports: [TypeOrmModule.forFeature([VersionChange, Library, Document])],
  controllers: [VersionController],
  providers: [VersionService],
  exports: [VersionService],
})
export class VersionModule {}
