import { IsString, IsOptional, IsObject, ValidateNested, MaxLength, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ChatContextDto {
  @IsOptional()
  @IsString()
  @IsIn(['react', 'vue', 'angular', 'vanilla'])
  framework?: 'react' | 'vue' | 'angular' | 'vanilla';

  @IsOptional()
  @IsObject()
  libraryVersions?: Record<string, string>;

  @IsOptional()
  @IsString()
  projectType?: string;
}

export class ChatRequestDto {
  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsString()
  @MaxLength(10000, { message: 'Message is too long (max 10000 characters)' })
  message: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ChatContextDto)
  context?: ChatContextDto;

  @IsOptional()
  @IsString()
  libraryFilter?: string;
}

