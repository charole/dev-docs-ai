export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  database: {
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432', 10),
    username: process.env.DATABASE_USER || 'postgres',
    password: process.env.DATABASE_PASSWORD || 'postgres',
    name: process.env.DATABASE_NAME || 'mydb',
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY,
  },

  // Vector Store 설정 (chroma | pinecone)
  vectorStore: {
    type: process.env.VECTOR_STORE || 'chroma', // 기본값: chroma (로컬, 무료)
    chromaUrl: process.env.CHROMA_URL || 'http://localhost:8000',
    chromaCollection: process.env.CHROMA_COLLECTION || 'doc-assistant',
  },

  pinecone: {
    apiKey: process.env.PINECONE_API_KEY,
    index: process.env.PINECONE_INDEX || 'doc-assistant',
    environment: process.env.PINECONE_ENVIRONMENT || 'us-east-1',
  },

  github: {
    token: process.env.GITHUB_TOKEN,
  },
});
