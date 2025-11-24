import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';
import {
  ChatPromptTemplate,
  SystemMessagePromptTemplate,
  HumanMessagePromptTemplate,
  MessagesPlaceholder,
} from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence } from '@langchain/core/runnables';
import { pull } from 'langchain/hub';
import {
  ChatSession,
  ChatMessage,
  Library,
  Document,
} from '../database/entities';
import { VectorService } from '../vector/vector.service';
import { VersionService } from '../version/version.service';

export interface ChatContext {
  framework?: 'react' | 'vue' | 'angular' | 'vanilla';
  libraryVersions?: Record<string, string>;
  projectType?: string;
}

export interface ChatRequest {
  sessionId?: string;
  message: string;
  context?: ChatContext;
  libraryFilter?: string;
}

export interface ChatResponse {
  sessionId: string;
  messageId: string;
  content: string;
  sources: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];
}

type Intent =
  | 'code_review'
  | 'migration'
  | 'troubleshooting'
  | 'how_to'
  | 'comparison'
  | 'best_practice'
  | 'general';

@Injectable()
export class AssistantService implements OnModuleInit {
  private readonly logger = new Logger(AssistantService.name);
  private model: ChatOpenAI;
  private streamingModel: ChatOpenAI;
  private ragPrompt: ChatPromptTemplate | null = null;

  constructor(
    @InjectRepository(ChatSession)
    private sessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private messageRepository: Repository<ChatMessage>,
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    private vectorService: VectorService,
    private versionService: VersionService,
    private configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('openai.apiKey');

    // Python 코드와 동일하게 GPT-4o-mini 사용
    this.model = new ChatOpenAI({
      openAIApiKey: apiKey,
      modelName: 'gpt-4o-mini',
      temperature: 0.7,
    });

    this.streamingModel = new ChatOpenAI({
      openAIApiKey: apiKey,
      modelName: 'gpt-4o-mini',
      temperature: 0.7,
      streaming: true,
    });
  }

  /**
   * 초기화 시 LangChain Hub에서 RAG 프롬프트 로드
   * Python의 hub.pull("rlm/rag-prompt")와 동일
   */
  async onModuleInit() {
    try {
      // LangChain Hub에서 표준 RAG 프롬프트 가져오기
      this.ragPrompt = (await pull('rlm/rag-prompt')) as ChatPromptTemplate;
      this.logger.log('Loaded RAG prompt from LangChain Hub');
    } catch {
      this.logger.warn(
        'Failed to load RAG prompt from Hub, using default prompt',
      );
      this.ragPrompt = null;
    }
  }

  async createSession(context?: ChatContext): Promise<ChatSession> {
    const session = this.sessionRepository.create({
      context,
      title: 'New Chat',
    });
    return this.sessionRepository.save(session);
  }

  async getSession(sessionId: string): Promise<ChatSession | null> {
    return this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: ['messages'],
      order: { messages: { createdAt: 'ASC' } },
    });
  }

  async getSessions(userId?: string): Promise<ChatSession[]> {
    return this.sessionRepository.find({
      where: userId ? { userId, isActive: true } : { isActive: true },
      order: { updatedAt: 'DESC' },
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.sessionRepository.update(sessionId, { isActive: false });
  }

  private detectIntent(message: string): Intent {
    const messageLower = message.toLowerCase();

    if (
      messageLower.includes('review') ||
      messageLower.includes('개선') ||
      messageLower.includes('리뷰')
    ) {
      return 'code_review';
    }
    if (
      messageLower.includes('migration') ||
      messageLower.includes('upgrade') ||
      messageLower.includes('마이그레이션') ||
      messageLower.includes('업그레이드')
    ) {
      return 'migration';
    }
    if (
      messageLower.includes('error') ||
      messageLower.includes('issue') ||
      messageLower.includes('에러') ||
      messageLower.includes('문제') ||
      messageLower.includes('안됨') ||
      messageLower.includes("doesn't work")
    ) {
      return 'troubleshooting';
    }
    if (
      messageLower.includes('how') ||
      messageLower.includes('어떻게') ||
      messageLower.includes('방법')
    ) {
      return 'how_to';
    }
    if (
      messageLower.includes('vs') ||
      messageLower.includes('비교') ||
      messageLower.includes('차이') ||
      messageLower.includes('compare')
    ) {
      return 'comparison';
    }
    if (
      messageLower.includes('best') ||
      messageLower.includes('추천') ||
      messageLower.includes('권장') ||
      messageLower.includes('practice')
    ) {
      return 'best_practice';
    }

    return 'general';
  }

  private getSystemPrompt(intent: Intent, context?: ChatContext): string {
    const frameworkInfo = context?.framework
      ? `사용자는 ${context.framework.toUpperCase()} 프레임워크를 사용하고 있습니다.`
      : '';

    const versionInfo = context?.libraryVersions
      ? `사용 중인 라이브러리 버전: ${JSON.stringify(context.libraryVersions)}`
      : '';

    const basePrompt = `당신은 개발 라이브러리 전문가 AI 어시스턴트입니다. AG Grid, Highcharts 등 다양한 라이브러리에 대해 깊이 있는 지식을 가지고 있습니다.

${frameworkInfo}
${versionInfo}

응답 시 다음 규칙을 따르세요:
1. 코드 예시는 항상 사용자의 프레임워크에 맞게 작성하세요
2. 버전 호환성을 고려하여 답변하세요
3. 공식 문서의 정보를 기반으로 하되, 실전에서 유용한 팁을 추가하세요
4. 한국어로 친절하게 답변하세요
5. 코드 블록은 적절한 언어 태그와 함께 마크다운으로 작성하세요`;

    const intentPrompts: Record<Intent, string> = {
      code_review: `${basePrompt}

현재 코드 리뷰/개선 요청입니다.
- 코드의 문제점을 명확히 지적하세요
- 개선된 코드 예시를 제공하세요
- 왜 그렇게 개선하는지 설명하세요
- 성능, 유지보수성, 가독성 관점에서 분석하세요`,

      migration: `${basePrompt}

마이그레이션/업그레이드 관련 질문입니다.
- 버전 간 주요 변경사항을 명확히 설명하세요
- Breaking changes를 강조하세요
- 단계별 마이그레이션 가이드를 제공하세요
- 주의사항과 잠재적 이슈를 언급하세요`,

      troubleshooting: `${basePrompt}

트러블슈팅 요청입니다.
- 에러의 원인을 분석하세요
- 가능한 해결책을 여러 개 제시하세요
- 가장 가능성 높은 해결책부터 시작하세요
- 유사한 이슈가 발생하지 않도록 예방책도 제안하세요`,

      how_to: `${basePrompt}

구현 방법에 대한 질문입니다.
- 단계별로 명확하게 설명하세요
- 완전한 코드 예시를 제공하세요
- 다양한 옵션이 있다면 상황별 추천을 해주세요`,

      comparison: `${basePrompt}

비교 분석 요청입니다.
- 객관적인 관점에서 비교하세요
- 각각의 장단점을 표로 정리하세요
- 상황별 추천을 제공하세요`,

      best_practice: `${basePrompt}

베스트 프랙티스에 대한 질문입니다.
- 업계 표준과 권장 사항을 설명하세요
- 왜 그것이 베스트 프랙티스인지 이유를 설명하세요
- 안티패턴도 함께 언급하세요`,

      general: basePrompt,
    };

    return intentPrompts[intent];
  }

  /**
   * RAG 기반 채팅 (Python의 RetrievalQA.from_chain_type과 동일한 역할)
   */
  async chat(request: ChatRequest): Promise<ChatResponse> {
    // 세션 가져오기 또는 생성
    let session: ChatSession;
    if (request.sessionId) {
      const existingSession = await this.getSession(request.sessionId);
      if (!existingSession) {
        throw new Error('Session not found');
      }
      session = existingSession;
      if (request.context) {
        await this.sessionRepository.update(session.id, {
          context: request.context,
        });
        session.context = request.context;
      }
    } else {
      session = await this.createSession(request.context);
    }

    // 사용자 메시지 저장
    const userMessage = this.messageRepository.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });
    await this.messageRepository.save(userMessage);

    // 의도 감지
    const intent = this.detectIntent(request.message);

    // libraryName을 libraryId로 변환
    let libraryId: string | undefined;
    if (request.libraryFilter) {
      const library = await this.libraryRepository.findOne({
        where: { name: request.libraryFilter },
      });
      libraryId = library?.id;
      if (!libraryId) {
        this.logger.warn(
          `Library not found: ${request.libraryFilter}, searching without library filter`,
        );
      }
    }

    // Python의 retriever = database.as_retriever(search_kwargs={"k": 5})와 동일
    const searchResults = await this.vectorService.search(request.message, {
      libraryId,
      framework: request.context?.framework,
      topK: 5,
    });

    // 검색 결과로 컨텍스트 구성
    const documentContext = searchResults
      .map(
        (result, index) =>
          `[Source ${index + 1}: ${result.title}]\n${result.content}`,
      )
      .join('\n\n---\n\n');

    // 대화 히스토리
    const chatHistory =
      session.messages
        ?.slice(-10)
        .map((msg) => ({ role: msg.role, content: msg.content })) || [];

    // 프롬프트 구성
    const systemPrompt = this.getSystemPrompt(
      intent,
      session.context as ChatContext,
    );

    const prompt = ChatPromptTemplate.fromMessages([
      SystemMessagePromptTemplate.fromTemplate(systemPrompt),
      new MessagesPlaceholder('history'),
      HumanMessagePromptTemplate.fromTemplate(`관련 문서 정보:
{context}

사용자 질문: {question}`),
    ]);

    // Python의 RetrievalQA.from_chain_type과 동일한 체인 구성
    const chain = RunnableSequence.from([
      prompt,
      this.model,
      new StringOutputParser(),
    ]);

    // 응답 생성
    const startTime = Date.now();
    const response = await chain.invoke({
      context: documentContext || '관련 문서를 찾을 수 없습니다.',
      question: request.message,
      history: chatHistory.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
    });
    const processingTime = Date.now() - startTime;

    // 소스 정보
    const sources = searchResults.map((result) => ({
      documentId: result.documentId,
      title: result.title,
      url: result.url,
      relevanceScore: result.score,
    }));

    // 어시스턴트 메시지 저장
    const assistantMessage = this.messageRepository.create({
      sessionId: session.id,
      role: 'assistant',
      content: response,
      sources,
      metadata: {
        model: 'gpt-4o-mini',
        processingTime,
        intent,
        retrievedDocs: searchResults.length,
      },
    });
    await this.messageRepository.save(assistantMessage);

    // 세션 제목 업데이트
    if (!session.messages || session.messages.length <= 1) {
      const title =
        request.message.substring(0, 50) +
        (request.message.length > 50 ? '...' : '');
      await this.sessionRepository.update(session.id, { title });
    }

    return {
      sessionId: session.id,
      messageId: assistantMessage.id,
      content: response,
      sources,
    };
  }

  /**
   * 스트리밍 RAG 채팅
   */
  async *chatStream(request: ChatRequest): AsyncGenerator<string> {
    let session: ChatSession;
    if (request.sessionId) {
      const existingSession = await this.getSession(request.sessionId);
      if (!existingSession) {
        throw new Error('Session not found');
      }
      session = existingSession;
      if (request.context) {
        await this.sessionRepository.update(session.id, {
          context: request.context,
        });
        session.context = request.context;
      }
    } else {
      session = await this.createSession(request.context);
    }

    const userMessage = this.messageRepository.create({
      sessionId: session.id,
      role: 'user',
      content: request.message,
    });
    await this.messageRepository.save(userMessage);

    yield `data: ${JSON.stringify({ type: 'session', sessionId: session.id })}\n\n`;

    const intent = this.detectIntent(request.message);

    // libraryName을 libraryId로 변환
    let libraryId: string | undefined;
    if (request.libraryFilter) {
      const library = await this.libraryRepository.findOne({
        where: { name: request.libraryFilter },
      });
      libraryId = library?.id;
      if (!libraryId) {
        this.logger.warn(
          `Library not found: ${request.libraryFilter}, searching without library filter`,
        );
      }
    }

    // 벡터 검색 (Python의 retriever와 동일)
    this.logger.debug(
      `Searching vector DB for: "${request.message}" (libraryId: ${libraryId || 'all'}, framework: ${request.context?.framework || 'all'})`,
    );
    const searchResults = await this.vectorService.search(request.message, {
      libraryId,
      framework: request.context?.framework,
      topK: 5,
    });

    this.logger.debug(
      `Found ${searchResults.length} relevant documents from vector DB`,
    );
    if (searchResults.length > 0) {
      this.logger.debug(
        `Top result: ${searchResults[0].title} (score: ${searchResults[0].score})`,
      );
    }

    const sources = searchResults.map((result) => ({
      documentId: result.documentId,
      title: result.title,
      url: result.url,
      relevanceScore: result.score,
    }));
    yield `data: ${JSON.stringify({ type: 'sources', sources })}\n\n`;

    const documentContext =
      searchResults.length > 0
        ? searchResults
            .map(
              (result, index) =>
                `[Source ${index + 1}: ${result.title}]\n${result.content}`,
            )
            .join('\n\n---\n\n')
        : '관련 문서를 찾을 수 없습니다. 일반적인 지식으로 답변해주세요.';

    if (searchResults.length === 0) {
      this.logger.warn(
        `No documents found in vector DB for query: "${request.message}"`,
      );
    }

    const chatHistory =
      session.messages
        ?.slice(-10)
        .map((msg) => ({ role: msg.role, content: msg.content })) || [];

    const systemPrompt = this.getSystemPrompt(
      intent,
      session.context as ChatContext,
    );

    const prompt = ChatPromptTemplate.fromMessages([
      SystemMessagePromptTemplate.fromTemplate(systemPrompt),
      new MessagesPlaceholder('history'),
      HumanMessagePromptTemplate.fromTemplate(`관련 문서 정보:
{context}

사용자 질문: {question}`),
    ]);

    const chain = RunnableSequence.from([
      prompt,
      this.streamingModel,
      new StringOutputParser(),
    ]);

    let fullContent = '';
    const startTime = Date.now();

    const stream = await chain.stream({
      context: documentContext || '관련 문서를 찾을 수 없습니다.',
      question: request.message,
      history: chatHistory.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
    });

    for await (const chunk of stream) {
      fullContent += chunk;
      yield `data: ${JSON.stringify({ type: 'content', content: chunk })}\n\n`;
    }

    const processingTime = Date.now() - startTime;

    const assistantMessage = this.messageRepository.create({
      sessionId: session.id,
      role: 'assistant',
      content: fullContent,
      sources,
      metadata: {
        model: 'gpt-4o-mini',
        processingTime,
        intent,
        retrievedDocs: searchResults.length,
      },
    });
    await this.messageRepository.save(assistantMessage);

    if (!session.messages || session.messages.length <= 1) {
      const title =
        request.message.substring(0, 50) +
        (request.message.length > 50 ? '...' : '');
      await this.sessionRepository.update(session.id, { title });
    }

    yield `data: ${JSON.stringify({ type: 'done', messageId: assistantMessage.id })}\n\n`;
  }

  /**
   * 간단한 RAG 쿼리 (Python의 qa_chain.invoke와 동일)
   * 세션 없이 단일 질문-답변
   */
  async query(
    question: string,
    options: {
      libraryName?: string;
      framework?: string;
    } = {},
  ): Promise<{ answer: string; sources: string[] }> {
    // libraryName을 libraryId로 변환
    let libraryId: string | undefined;
    if (options.libraryName) {
      const library = await this.libraryRepository.findOne({
        where: { name: options.libraryName },
      });
      libraryId = library?.id;
    }

    // 검색
    const searchResults = await this.vectorService.search(question, {
      libraryId,
      framework: options.framework,
      topK: 5,
    });

    const context = searchResults
      .map((r) => `[${r.title}]\n${r.content}`)
      .join('\n\n');

    // RAG 프롬프트 사용 (LangChain Hub에서 로드한 것 또는 기본값)
    const prompt =
      this.ragPrompt ||
      ChatPromptTemplate.fromTemplate(`다음 정보를 바탕으로 질문에 답변하세요.

정보:
{context}

질문: {question}

답변:`);

    const chain = RunnableSequence.from([
      prompt,
      this.model,
      new StringOutputParser(),
    ]);

    const answer = await chain.invoke({
      context: context || '관련 정보가 없습니다.',
      question,
    });

    return {
      answer,
      sources: searchResults.map((r) => r.url),
    };
  }

  async getLibraries(): Promise<Library[]> {
    return this.libraryRepository.find({
      where: { isActive: true },
      select: [
        'id',
        'name',
        'displayName',
        'description',
        'logoUrl',
        'latestVersion',
        'supportedFrameworks',
      ],
    });
  }

  async analyzeCode(
    code: string,
    libraryName: string,
    framework: string,
  ): Promise<string> {
    // libraryName을 libraryId로 변환
    const library = await this.libraryRepository.findOne({
      where: { name: libraryName },
    });
    const libraryId = library?.id;

    const searchResults = await this.vectorService.search(
      `best practices ${libraryName} code patterns`,
      { libraryId, framework, documentType: 'best-practice', topK: 3 },
    );

    const context = searchResults.map((result) => result.content).join('\n\n');

    const prompt =
      ChatPromptTemplate.fromTemplate(`당신은 ${libraryName} 전문가입니다. 다음 ${framework} 코드를 분석하고 개선점을 제안해주세요.

베스트 프랙티스 참고:
${context}

분석할 코드:
\`\`\`
${code}
\`\`\`

다음 관점에서 분석해주세요:
1. 🔍 코드 품질 분석
2. ⚠️ 잠재적 문제점
3. ✨ 개선 제안 (구체적인 코드 포함)
4. 🚀 성능 최적화 팁

한국어로 답변해주세요.`);

    const chain = RunnableSequence.from([
      prompt,
      this.model,
      new StringOutputParser(),
    ]);

    return chain.invoke({});
  }

  async getMigrationGuide(
    libraryName: string,
    fromVersion: string,
    toVersion: string,
    framework: string,
  ): Promise<string> {
    // libraryName을 libraryId로 변환
    const library = await this.libraryRepository.findOne({
      where: { name: libraryName },
    });
    const libraryId = library?.id;

    // 1. 벡터 검색으로 관련 문서 찾기
    const searchResults = await this.vectorService.search(
      `${libraryName} migration upgrade changelog ${fromVersion} ${toVersion}`,
      { libraryId, documentType: 'migration', topK: 5 },
    );
    const docContext = searchResults
      .map((result) => result.content)
      .join('\n\n');

    // 2. VersionService에서 구조화된 변경사항 가져오기
    let versionContext = '';
    try {
      const comparison = await this.versionService.compareVersions(
        libraryName,
        fromVersion,
        toVersion,
      );

      if (comparison.totalBreakingChanges > 0) {
        versionContext = `
## 버전 변경사항 분석 결과
- 총 Breaking Changes: ${comparison.totalBreakingChanges}개
- 마이그레이션 복잡도: ${comparison.migrationComplexity}
- 예상 소요 시간: ${comparison.estimatedEffort}

### Breaking Changes:
${comparison.breakingChanges.map((c) => `- [${c.category}] ${c.title}`).join('\n')}

### Deprecated:
${comparison.deprecations.map((c) => `- ${c.title}`).join('\n')}

### Removed:
${comparison.removals.map((c) => `- ${c.title}`).join('\n')}

### New Features:
${comparison.newFeatures
  .slice(0, 5)
  .map((c) => `- ${c.title}`)
  .join('\n')}
`;
      }
    } catch {
      // VersionService 데이터가 없으면 문서 기반으로만 진행
      this.logger.debug('No version change data available, using docs only');
    }

    const prompt =
      ChatPromptTemplate.fromTemplate(`${libraryName}를 ${fromVersion}에서 ${toVersion}으로 업그레이드하는 가이드를 작성해주세요.

${versionContext ? `### 구조화된 변경사항 데이터:\n${versionContext}` : ''}

### 참고 문서:
${docContext || '관련 문서가 없습니다. 일반적인 마이그레이션 가이드를 제공합니다.'}

프레임워크: ${framework}

다음 내용을 포함해주세요:
1. 📋 주요 변경사항 요약
2. ⚠️ Breaking Changes (가장 중요!)
3. 📝 마이그레이션 단계별 가이드
4. 💻 코드 변경 예시 (Before/After)
5. 🔧 일반적인 이슈와 해결책
6. ✅ 마이그레이션 체크리스트

한국어로 상세하게 작성해주세요.`);

    const chain = RunnableSequence.from([
      prompt,
      this.model,
      new StringOutputParser(),
    ]);

    return chain.invoke({});
  }

  /**
   * 사용자 코드 마이그레이션 충돌 분석
   */
  async analyzeCodeForMigration(
    libraryName: string,
    fromVersion: string,
    toVersion: string,
    userCode: string,
    framework: string,
  ): Promise<{
    conflicts: {
      api: string;
      issue: string;
      severity: 'warning' | 'error';
      suggestion: string;
    }[];
    safeToUpgrade: boolean;
    aiAnalysis: string;
  }> {
    // 1. VersionService로 충돌 분석
    let conflicts: {
      api: string;
      currentUsage: string;
      issue: string;
      severity: 'warning' | 'error';
      suggestion: string;
    }[] = [];
    let safeToUpgrade = true;

    try {
      const analysis = await this.versionService.analyzeConflicts(
        libraryName,
        fromVersion,
        toVersion,
        userCode,
      );
      conflicts = analysis.conflicts;
      safeToUpgrade = analysis.safeToUpgrade;
    } catch {
      this.logger.debug('Version service analysis unavailable');
    }

    // 2. AI로 추가 분석
    const prompt = ChatPromptTemplate.fromTemplate(`
당신은 ${libraryName} 마이그레이션 전문가입니다.

사용자가 ${fromVersion}에서 ${toVersion}으로 업그레이드하려고 합니다.
프레임워크: ${framework}

사용자 코드:
\`\`\`
${userCode}
\`\`\`

${
  conflicts.length > 0
    ? `
이미 감지된 충돌:
${conflicts.map((c) => `- [${c.severity}] ${c.api}: ${c.issue}`).join('\n')}
`
    : ''
}

다음을 분석해주세요:
1. 코드에서 발견된 잠재적 마이그레이션 이슈
2. 업그레이드 시 수정이 필요한 부분
3. 구체적인 수정 방법

한국어로 답변해주세요.
`);

    const chain = RunnableSequence.from([
      prompt,
      this.model,
      new StringOutputParser(),
    ]);

    const aiAnalysis = await chain.invoke({});

    return {
      conflicts: conflicts.map((c) => ({
        api: c.api,
        issue: c.issue,
        severity: c.severity,
        suggestion: c.suggestion,
      })),
      safeToUpgrade,
      aiAnalysis,
    };
  }

  /**
   * 벡터DB 검색 결과 확인용 디버그 메서드
   * 실제 채팅에서 사용되는 벡터 검색 결과를 확인할 수 있습니다.
   */
  async debugVectorSearch(
    query: string,
    libraryName?: string,
    framework?: string,
    topK: number = 5,
  ) {
    // libraryName을 libraryId로 변환
    let libraryId: string | undefined;
    if (libraryName) {
      const library = await this.libraryRepository.findOne({
        where: { name: libraryName },
      });
      libraryId = library?.id;
      if (!libraryId) {
        this.logger.warn(
          `[DEBUG] Library not found: ${libraryName}, searching without library filter`,
        );
      }
    }

    this.logger.log(
      `[DEBUG] Vector search: query="${query}", libraryId=${libraryId || 'all'}, framework=${framework || 'all'}, topK=${topK}`,
    );

    // 1. 필터 없이 전체 검색 시도
    const searchResultsAll = await this.vectorService.search(query, {
      topK: topK * 2, // 더 많이 가져와서 필터링 전 결과 확인
    });

    this.logger.log(
      `[DEBUG] Found ${searchResultsAll.length} results without filters`,
    );

    // 2. 필터 적용 검색
    const searchResults = await this.vectorService.search(query, {
      libraryId,
      framework,
      topK,
    });

    this.logger.log(
      `[DEBUG] Found ${searchResults.length} results with filters (libraryId: ${libraryId || 'all'}, framework: ${framework || 'all'})`,
    );

    // 3. 사용 가능한 라이브러리 목록 확인
    const availableLibraries = [
      ...new Set(searchResultsAll.map((r) => r.libraryName)),
    ];

    this.logger.log(
      `[DEBUG] Available libraries in vector DB: ${availableLibraries.join(', ')}`,
    );

    return {
      query,
      filters: { libraryName, libraryId, framework, topK },
      results: searchResults.map((result) => ({
        documentId: result.documentId,
        title: result.title,
        url: result.url,
        score: result.score,
        relevancePercentage: Math.round(result.score * 100),
        contentPreview: result.content.substring(0, 200) + '...',
        libraryName: result.libraryName,
        documentType: result.documentType,
      })),
      totalResults: searchResults.length,
      hasResults: searchResults.length > 0,
      vectorStoreType: this.vectorService['vectorStoreType'],
      // 디버그 정보 추가
      debug: {
        resultsWithoutFilters: searchResultsAll.length,
        availableLibraries,
        requestedLibrary: libraryName,
        resolvedLibraryId: libraryId,
        libraryMatch: libraryName
          ? availableLibraries.includes(libraryName)
          : null,
      },
    };
  }
}
