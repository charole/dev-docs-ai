import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Document } from './document.entity';

export type FrameworkType = 'react' | 'vue' | 'angular' | 'vanilla' | 'all';

@Entity('libraries')
export class Library {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  name: string;

  @Column()
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  officialUrl: string;

  @Column()
  docsUrl: string;

  @Column({ nullable: true })
  githubUrl: string;

  @Column({ nullable: true })
  npmPackage: string;

  @Column({ nullable: true })
  latestVersion: string;

  @Column({ type: 'simple-array', default: '' })
  supportedFrameworks: FrameworkType[];

  @Column({ nullable: true })
  logoUrl: string;

  @Column({ type: 'simple-json', nullable: true })
  crawlConfig: {
    baseUrl: string;
    patterns: string[];
    excludePatterns?: string[];
    maxDepth?: number;
  };

  @Column({ default: false })
  isActive: boolean;

  @OneToMany(() => Document, (document) => document.library)
  documents: Document[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
