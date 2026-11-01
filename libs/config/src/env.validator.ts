// Cấu hình kiểm tra tính hợp lệ của các biến môi trường cho các microservices.

export interface EnvVar {
  name: string;
  description?: string;
  required: boolean;
}

export interface ServiceEnvConfig {
  serviceName: string;
  variables: EnvVar[];
}

const createValidator = (serviceName: string, variables: EnvVar[]) => {
  const missing: string[] = [];

  for (const variable of variables) {
    const value = process.env[variable.name];

    if (variable.required && !value) {
      missing.push(variable.name);
    }
  }

  if (missing.length > 0) {
    const message = `
╔══════════════════════════════════════════════════════════════╗
║                   CONFIGURATION ERROR                        ║
╠══════════════════════════════════════════════════════════════╣
║  Service: ${serviceName.padEnd(48)}║
║                                                              ║
║  Missing required environment variables:                     ║
${missing.map(v => `║    • ${v.padEnd(52)}║`).join('\n')}
║                                                              ║
║  Please set these variables in your .env file or environment.║
╚══════════════════════════════════════════════════════════════╝
    `.trim();

    console.error(message);
    process.exit(1);
  }
};

export const validateEnv = (config: ServiceEnvConfig) => {
  createValidator(config.serviceName, config.variables);
};

export const AUTH_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'auth-service',
  variables: [
    { name: 'AUTH_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'AUTH_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_AUTH', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'JWT_ACCESS_SECRET', required: true, description: 'JWT access token secret' },
    { name: 'JWT_REFRESH_SECRET', required: true, description: 'JWT refresh token secret' },
    { name: 'JWT_ACCESS_EXPIRES_IN', required: false, description: 'Access token expiry' },
    { name: 'JWT_REFRESH_EXPIRES_IN', required: false, description: 'Refresh token expiry' },
    { name: 'FRONTEND_URL', required: false, description: 'Frontend web application URL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const USER_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'user-service',
  variables: [
    { name: 'FRONTEND_URL', required: false, description: 'Frontend web application URL' },
    { name: 'USER_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'USER_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_USER', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'SEPAY_API_KEY', required: true, description: 'SePay webhook API key' },
    { name: 'SEPAY_ACCOUNT_NUMBER', required: true, description: 'SePay bank account number' },
    { name: 'SEPAY_ACCOUNT_NAME', required: true, description: 'SePay bank account holder name' },
    { name: 'SEPAY_BANK_CODE', required: true, description: 'SePay bank code' },
    { name: 'SEPAY_BANK_NAME', required: true, description: 'SePay bank name' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const COURSE_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'course-service',
  variables: [
    { name: 'COURSE_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'COURSE_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_COURSE', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const PRACTICE_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'practice-service',
  variables: [
    { name: 'JWT_ACCESS_SECRET', required: true, description: 'JWT access token verification secret' },
    { name: 'PRACTICE_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'PRACTICE_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_PRACTICE', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const EXAM_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'exam-service',
  variables: [
    { name: 'EXAM_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'EXAM_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_EXAM', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const PROGRESS_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'progress-service',
  variables: [
    { name: 'JWT_ACCESS_SECRET', required: true, description: 'JWT access token verification secret' },
    { name: 'COURSE_SERVICE_HOST', required: true, description: 'Course service host' },
    { name: 'COURSE_SERVICE_PORT', required: true, description: 'Course service port' },
    { name: 'USER_SERVICE_HOST', required: true, description: 'User service host' },
    { name: 'USER_SERVICE_PORT', required: true, description: 'User service port' },
    { name: 'AI_SERVICE_HOST', required: true, description: 'AI service host' },
    { name: 'AI_SERVICE_PORT', required: true, description: 'AI service port' },
    { name: 'WHISPER_URL', required: false, description: 'Whisper STT service URL' },
    { name: 'API_GATEWAY_URL', required: true, description: 'API Gateway public URL' },
    { name: 'PROGRESS_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'PROGRESS_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_PROGRESS', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const NOTIFICATION_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'notification-service',
  variables: [
    { name: 'NOTIFICATION_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'NOTIFICATION_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_NOTIFICATION', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'MAIL_HOST', required: false, description: 'SMTP host' },
    { name: 'MAIL_PORT', required: false, description: 'SMTP port' },
    { name: 'MAIL_USER', required: false, description: 'SMTP username/email' },
    { name: 'MAIL_PASS', required: false, description: 'SMTP password' },
    { name: 'MAIL_FROM', required: false, description: 'Default sender address' },
    { name: 'FRONTEND_URL', required: false, description: 'Frontend web application URL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const AI_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'ai-service',
  variables: [
    { name: 'AI_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'AI_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_AI', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'GROQ_API_KEY', required: false, description: 'Groq Cloud API Key' },
    { name: 'GROQ_MODEL', required: false, description: 'Groq Model' },
    { name: 'GEMINI_API_KEY', required: false, description: 'Gemini Cloud API Key' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const VOCABULARY_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'vocabulary-service',
  variables: [
    { name: 'VOCABULARY_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'VOCABULARY_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_VOCABULARY', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const MEDIA_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'media-service',
  variables: [
    { name: 'API_GATEWAY_URL', required: false, description: 'API Gateway public URL' },
    { name: 'MEDIA_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'MEDIA_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_MEDIA', required: true, description: 'MongoDB connection URI' },
    { name: 'R2_ACCOUNT_ID', required: true, description: 'Cloudflare R2 Account ID' },
    { name: 'R2_ACCESS_KEY_ID', required: true, description: 'Cloudflare R2 Access Key ID' },
    { name: 'R2_SECRET_ACCESS_KEY', required: true, description: 'Cloudflare R2 Secret Access Key' },
    { name: 'R2_BUCKET_NAME', required: true, description: 'Cloudflare R2 Bucket Name' },
    { name: 'R2_PUBLIC_URL', required: true, description: 'Cloudflare R2 Public URL' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const COMMUNITY_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'community-service',
  variables: [
    { name: 'COMMUNITY_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'COMMUNITY_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_COMMUNITY', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const API_GATEWAY_ENV: ServiceEnvConfig = {
  serviceName: 'api-gateway',
  variables: [
    { name: 'API_GATEWAY_PORT', required: true, description: 'Gateway port' },
    { name: 'API_GATEWAY_HOST', required: true, description: 'Gateway host' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'BETTERSTACK_SOURCE_TOKEN', required: false, description: 'Better Stack source token for cloud logging' },
    { name: 'BETTERSTACK_INGEST_HOST', required: false, description: 'Better Stack ingestion host' },
    { name: 'CORS_ORIGINS', required: false, description: 'Allowed CORS origins' },
    { name: 'API_GATEWAY_URL', required: false, description: 'API Gateway public URL' },
    { name: 'R2_PUBLIC_URL', required: true, description: 'Cloudflare R2 Public URL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const DISCOVERY_SERVER_ENV: ServiceEnvConfig = {
  serviceName: 'discovery-server',
  variables: [
    { name: 'DISCOVERY_SERVER_PORT', required: true, description: 'Discovery server port' },
    { name: 'DISCOVERY_SERVER_HOST', required: true, description: 'Discovery server host' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Service TTL' },
  ],
};
