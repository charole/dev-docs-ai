import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Res,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { Response } from 'express';
import { AssistantService } from './assistant.service';
import type { ChatRequest, ChatContext } from '@repo/types';
import { ChatRequestDto, ChatContextDto } from '../common/dto/chat-request.dto';
import {
  AnalyzeCodeDto,
  MigrationGuideDto,
  AnalyzeMigrationDto,
} from '../common/dto/analyze-code.dto';

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @Get('libraries')
  async getLibraries() {
    return this.assistantService.getLibraries();
  }

  @Get('sessions')
  async getSessions() {
    return this.assistantService.getSessions();
  }

  @Get('sessions/:sessionId')
  async getSession(@Param('sessionId') sessionId: string) {
    if (!sessionId || sessionId.trim().length === 0) {
      throw new HttpException('Session ID is required', HttpStatus.BAD_REQUEST);
    }
    const session = await this.assistantService.getSession(sessionId);
    if (!session) {
      throw new HttpException('Session not found', HttpStatus.NOT_FOUND);
    }
    return session;
  }

  @Post('sessions')
  async createSession(@Body() body: { context?: ChatContextDto }) {
    return this.assistantService.createSession(body.context);
  }

  @Delete('sessions/:sessionId')
  async deleteSession(@Param('sessionId') sessionId: string) {
    if (!sessionId || sessionId.trim().length === 0) {
      throw new HttpException('Session ID is required', HttpStatus.BAD_REQUEST);
    }
    const deleted = await this.assistantService.deleteSession(sessionId);
    if (!deleted) {
      throw new HttpException('Session not found', HttpStatus.NOT_FOUND);
    }
    return { success: true };
  }

  @Post('chat')
  async chat(@Body() request: ChatRequestDto) {
    // DTO를 ChatRequest로 변환
    const chatRequest: ChatRequest = {
      sessionId: request.sessionId,
      message: request.message,
      context: request.context as ChatContext,
      libraryFilter: request.libraryFilter,
    };
    return this.assistantService.chat(chatRequest);
  }

  @Post('chat/stream')
  async chatStream(@Body() request: ChatRequestDto, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(HttpStatus.OK);

    try {
      // DTO를 ChatRequest로 변환
      const chatRequest: ChatRequest = {
        sessionId: request.sessionId,
        message: request.message,
        context: request.context as ChatContext,
        libraryFilter: request.libraryFilter,
      };
      for await (const chunk of this.assistantService.chatStream(chatRequest)) {
        res.write(chunk);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      res.write(
        `data: ${JSON.stringify({ type: 'error', error: errorMessage })}\n\n`,
      );
    } finally {
      res.end();
    }
  }

  @Post('analyze-code')
  async analyzeCode(@Body() body: AnalyzeCodeDto) {
    const analysis = await this.assistantService.analyzeCode(
      body.code,
      body.libraryName,
      body.framework,
    );
    return { analysis };
  }

  @Post('migration-guide')
  async getMigrationGuide(@Body() body: MigrationGuideDto) {
    const guide = await this.assistantService.getMigrationGuide(
      body.libraryName,
      body.fromVersion,
      body.toVersion,
      body.framework,
    );
    return { guide };
  }

  @Post('analyze-migration')
  async analyzeMigration(@Body() body: AnalyzeMigrationDto) {
    return this.assistantService.analyzeCodeForMigration(
      body.libraryName,
      body.fromVersion,
      body.toVersion,
      body.code,
      body.framework,
    );
  }

  /**
   * 벡터DB 검색 결과 확인용 디버그 엔드포인트
   * 실제 채팅에서 사용되는 벡터 검색 결과를 확인할 수 있습니다.
   */
  @Post('debug/search')
  async debugSearch(
    @Body()
    body: {
      query: string;
      libraryName?: string;
      framework?: string;
      topK?: number;
    },
  ) {
    return this.assistantService.debugVectorSearch(
      body.query,
      body.libraryName,
      body.framework,
      body.topK,
    );
  }
}
