import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Library } from './library.entity';

export type DocumentType =
  | 'guide'
  | 'api-reference'
  | 'tutorial'
  | 'example'
  | 'changelog'
  | 'migration'
  | 'faq'
  | 'troubleshooting'
  | 'best-practice'
  | 'other';

@Entity('documents')
export class Document {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  libraryId: string;

  @ManyToOne(() => Library, (library) => library.documents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'libraryId' })
  library: Library;

  @Column()
  title: string;

  @Column({ unique: true })
  url: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  rawHtml: string;

  @Column({
    type: 'enum',
    enum: [
      'guide',
      'api-reference',
      'tutorial',
      'example',
      'changelog',
      'migration',
      'faq',
      'troubleshooting',
      'best-practice',
      'other',
    ],
    default: 'other',
  })
  documentType: DocumentType;

  @Column({ nullable: true })
  version: string;

  @Column({ type: 'simple-array', nullable: true })
  frameworks: string[];

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    breadcrumb?: string[];
    section?: string;
    codeExamples?: number;
    lastCrawled?: string;
  };

  @Column({ default: false })
  isVectorized: boolean;

  @Column({ nullable: true })
  vectorId: string;

  @Column({ type: 'int', default: 0 })
  chunkCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
