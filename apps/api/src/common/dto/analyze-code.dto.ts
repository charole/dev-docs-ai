import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class AnalyzeCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50000, { message: 'Code is too long (max 50000 characters)' })
  code: string;

  @IsString()
  @IsNotEmpty()
  libraryName: string;

  @IsString()
  @IsNotEmpty()
  framework: string;
}

export class MigrationGuideDto {
  @IsString()
  @IsNotEmpty()
  libraryName: string;

  @IsString()
  @IsNotEmpty()
  fromVersion: string;

  @IsString()
  @IsNotEmpty()
  toVersion: string;

  @IsString()
  @IsNotEmpty()
  framework: string;
}

export class AnalyzeMigrationDto extends MigrationGuideDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50000, { message: 'Code is too long (max 50000 characters)' })
  code: string;
}

