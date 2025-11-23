import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import {
  AssistantService,
  ChatRequest,
  ChatContext,
} from './assistant.service';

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
    const session = await this.assistantService.getSession(sessionId);
    if (!session) {
      return { error: 'Session not found' };
    }
    return session;
  }

  @Post('sessions')
  async createSession(@Body() body: { context?: ChatContext }) {
    return this.assistantService.createSession(body.context);
  }

  @Delete('sessions/:sessionId')
  async deleteSession(@Param('sessionId') sessionId: string) {
    await this.assistantService.deleteSession(sessionId);
    return { success: true };
  }

  @Post('chat')
  async chat(@Body() request: ChatRequest) {
    return this.assistantService.chat(request);
  }

  @Post('chat/stream')
  async chatStream(@Body() request: ChatRequest, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(HttpStatus.OK);

    try {
      for await (const chunk of this.assistantService.chatStream(request)) {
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
  async analyzeCode(
    @Body()
    body: {
      code: string;
      libraryName: string;
      framework: string;
    },
  ) {
    const analysis = await this.assistantService.analyzeCode(
      body.code,
      body.libraryName,
      body.framework,
    );
    return { analysis };
  }

  @Post('migration-guide')
  async getMigrationGuide(
    @Body()
    body: {
      libraryName: string;
      fromVersion: string;
      toVersion: string;
      framework: string;
    },
  ) {
    const guide = await this.assistantService.getMigrationGuide(
      body.libraryName,
      body.fromVersion,
      body.toVersion,
      body.framework,
    );
    return { guide };
  }

  @Post('analyze-migration')
  async analyzeMigration(
    @Body()
    body: {
      libraryName: string;
      fromVersion: string;
      toVersion: string;
      framework: string;
      code: string;
    },
  ) {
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
