import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VersionService } from './version.service';
import { VersionController } from './version.controller';
import { VersionChange } from '../database/entities/version-change.entity';
import { Library } from '../database/entities/library.entity';
import { Document } from '../database/entities/document.entity';
import { GitHubModule } from '../github/github.module';
import { ChangelogModule } from '../changelog/changelog.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([VersionChange, Library, Document]),
    GitHubModule,
    ChangelogModule,
  ],
  controllers: [VersionController],
  providers: [VersionService],
  exports: [VersionService],
})
export class VersionModule {}
