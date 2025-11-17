import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatSession } from './chat-session.entity';

export type MessageRole = 'user' | 'assistant' | 'system';

@Entity('chat_messages')
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  sessionId: string;

  @ManyToOne(() => ChatSession, (session) => session.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: ChatSession;

  @Column({ type: 'enum', enum: ['user', 'assistant', 'system'], default: 'user' })
  role: MessageRole;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  sources: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    tokensUsed?: number;
    model?: string;
    processingTime?: number;
    intent?: string;
    retrievedDocs?: number;
  };

  @CreateDateColumn()
  createdAt: Date;
}

