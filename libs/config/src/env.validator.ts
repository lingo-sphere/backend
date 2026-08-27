export interface EnvVar {
  name: string;
  description?: string;
  defaultValue?: string;
  required: boolean;
}

export interface ServiceEnvConfig {
  serviceName: string;
  variables: EnvVar[];
}

const createValidator = (serviceName: string, variables: EnvVar[]) => {
  const missing: string[] = [];
  const errors: string[] = [];

  for (const variable of variables) {
    const value = process.env[variable.name];

    if (variable.required && !value) {
      if (variable.defaultValue) {
        process.env[variable.name] = variable.defaultValue;
        console.warn(`[${serviceName}] ENV: ${variable.name} not set, using default: ${variable.defaultValue}`);
      } else {
        missing.push(variable.name);
      }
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
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
    { name: 'JWT_ACCESS_SECRET', required: true, description: 'JWT access token secret' },
    { name: 'JWT_REFRESH_SECRET', required: true, description: 'JWT refresh token secret' },
    { name: 'JWT_ACCESS_EXPIRES_IN', required: false, defaultValue: '15m', description: 'Access token expiry' },
    { name: 'JWT_REFRESH_EXPIRES_IN', required: false, defaultValue: '7d', description: 'Refresh token expiry' },
  ],
};

export const USER_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'user-service',
  variables: [
    { name: 'USER_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'USER_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_USER', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const COURSE_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'course-service',
  variables: [
    { name: 'COURSE_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'COURSE_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_COURSE', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const PRACTICE_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'practice-service',
  variables: [
    { name: 'PRACTICE_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'PRACTICE_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_PRACTICE', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const EXAM_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'exam-service',
  variables: [
    { name: 'EXAM_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'EXAM_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_EXAM', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const PROGRESS_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'progress-service',
  variables: [
    { name: 'PROGRESS_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'PROGRESS_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_PROGRESS', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const NOTIFICATION_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'notification-service',
  variables: [
    { name: 'NOTIFICATION_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'NOTIFICATION_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_NOTIFICATION', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
    { name: 'MAIL_HOST', required: false, defaultValue: 'smtp.gmail.com', description: 'SMTP host' },
    { name: 'MAIL_PORT', required: false, defaultValue: '587', description: 'SMTP port' },
    { name: 'MAIL_USER', required: false, description: 'SMTP username/email' },
    { name: 'MAIL_PASS', required: false, description: 'SMTP password' },
    { name: 'MAIL_FROM', required: false, description: 'Default sender address' },
  ],
};

export const AI_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'ai-service',
  variables: [
    { name: 'AI_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'AI_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_AI', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
    { name: 'GROQ_API_KEY', required: false, description: 'Groq Cloud API Key' },
    { name: 'GROQ_MODEL', required: false, defaultValue: 'qwen/qwen3.8-27b', description: 'Groq Model' },
    { name: 'GEMINI_API_KEY', required: false, description: 'Gemini Cloud API Key' },
  ],
};

export const VOCABULARY_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'vocabulary-service',
  variables: [
    { name: 'VOCABULARY_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'VOCABULARY_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_VOCABULARY', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const MEDIA_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'media-service',
  variables: [
    { name: 'MEDIA_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'MEDIA_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_MEDIA', required: true, description: 'MongoDB connection URI' },
    { name: 'R2_ACCOUNT_ID', required: true, description: 'Cloudflare R2 Account ID' },
    { name: 'R2_ACCESS_KEY_ID', required: true, description: 'Cloudflare R2 Access Key ID' },
    { name: 'R2_SECRET_ACCESS_KEY', required: true, description: 'Cloudflare R2 Secret Access Key' },
    { name: 'R2_BUCKET_NAME', required: true, description: 'Cloudflare R2 Bucket Name' },
    { name: 'R2_PUBLIC_URL', required: true, description: 'Cloudflare R2 Public URL' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const COMMUNITY_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'community-service',
  variables: [
    { name: 'COMMUNITY_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'COMMUNITY_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_COMMUNITY', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
  ],
};

export const API_GATEWAY_ENV: ServiceEnvConfig = {
  serviceName: 'api-gateway',
  variables: [
    { name: 'API_GATEWAY_PORT', required: true, description: 'Gateway port' },
    { name: 'API_GATEWAY_HOST', required: true, description: 'Gateway host' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Discovery TTL' },
    { name: 'BETTERSTACK_SOURCE_TOKEN', required: false, description: 'Better Stack source token for cloud logging' },
    { name: 'BETTERSTACK_INGEST_HOST', required: false, defaultValue: 's2697291.eu-central-1a.betterstackdata.com', description: 'Better Stack ingestion host' },
  ],
};

export const DISCOVERY_SERVER_ENV: ServiceEnvConfig = {
  serviceName: 'discovery-server',
  variables: [
    { name: 'DISCOVERY_SERVER_PORT', required: true, description: 'Discovery server port' },
    { name: 'DISCOVERY_SERVER_HOST', required: true, description: 'Discovery server host' },
    { name: 'REDIS_HOST', required: true, description: 'Redis host' },
    { name: 'REDIS_PORT', required: true, description: 'Redis port' },
    { name: 'DISCOVERY_TTL', required: false, defaultValue: '30', description: 'Service TTL' },
  ],
};
