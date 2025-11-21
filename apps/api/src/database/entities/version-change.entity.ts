import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Library } from './library.entity';

export type ChangeType =
  | 'breaking'
  | 'deprecated'
  | 'removed'
  | 'added'
  | 'changed'
  | 'fixed'
  | 'security';

export type ChangeCategory =
  | 'api'
  | 'behavior'
  | 'styling'
  | 'performance'
  | 'dependency'
  | 'configuration'
  | 'other';

@Entity('version_changes')
@Index(['libraryId', 'version'])
@Index(['libraryId', 'changeType'])
export class VersionChange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  libraryId: string;

  @Column({ nullable: true })
  @Index()
  libraryName: string;

  @ManyToOne(() => Library, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'libraryId' })
  library: Library;

  @Column()
  @Index()
  version: string;

  @Column({
    type: 'enum',
    enum: [
      'breaking',
      'deprecated',
      'removed',
      'added',
      'changed',
      'fixed',
      'security',
    ],
  })
  changeType: ChangeType;

  @Column({
    type: 'enum',
    enum: [
      'api',
      'behavior',
      'styling',
      'performance',
      'dependency',
      'configuration',
      'other',
    ],
    default: 'other',
  })
  category: ChangeCategory;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  // 한국어 번역 (LLM으로 생성)
  @Column({ nullable: true })
  titleKo: string;

  @Column({ type: 'text', nullable: true })
  descriptionKo: string;

  @Column({ type: 'text', nullable: true })
  migrationGuide: string;

  @Column({ type: 'text', nullable: true })
  migrationGuideKo: string;

  @Column({ type: 'simple-array', nullable: true })
  affectedApis: string[];

  @Column({ type: 'simple-array', nullable: true })
  affectedFrameworks: string[];

  @Column({ type: 'simple-json', nullable: true })
  codeExample: {
    before?: string;
    after?: string;
    description?: string;
  };

  @Column({ nullable: true })
  sourceUrl: string;

  @Column({ nullable: true })
  issueUrl: string;

  @Column({ nullable: true })
  prUrl: string;

  @CreateDateColumn()
  createdAt: Date;
}
