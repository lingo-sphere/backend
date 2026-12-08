// Cấu hình kiểm tra tính hợp lệ của các biến môi trường cho các microservices.
import { AI_ADMISSION_ENV_VARS } from './ai-admission.config';
import { AI_CAPACITY_ENV_VARS } from './ai-capacity.config';
import { SPEAKING_CAPACITY_ENV_VARS } from './speaking-capacity.config';

export interface EnvVar {
  name: string;
  description?: string;
  required: boolean;
  validate?: (value: string) => boolean;
}

export interface ServiceEnvConfig {
  serviceName: string;
  variables: EnvVar[];
}

const createValidator = (serviceName: string, variables: EnvVar[]) => {
  const missing: string[] = [];
  const invalid: string[] = [];

  for (const variable of variables) {
    const value = process.env[variable.name];

    if (variable.required && !value) {
      missing.push(variable.name);
    }
    if (value?.trim() && variable.validate && !variable.validate(value)) invalid.push(variable.name);
  }

  if (invalid.length > 0) {
    console.error(`Configuration error in ${serviceName}: invalid environment variables: ${invalid.join(', ')}`);
    process.exit(1);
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
    { name: 'GOOGLE_CLIENT_ID', required: false, description: 'Google OAuth Client ID' },
    { name: 'GOOGLE_CLIENT_SECRET', required: false, description: 'Google OAuth Client Secret' },
    { name: 'GOOGLE_IOS_CLIENT_ID', required: false, description: 'Google OAuth iOS Client ID' },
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
    { name: 'R2_PUBLIC_URL', required: false, description: 'Cloudflare R2 Public URL' },
    { name: 'INTERNAL_GATEWAY_SECRET', required: true, description: 'Internal secret for microservices communication' },
  ],
};

export const PRACTICE_SERVICE_ENV: ServiceEnvConfig = {
  serviceName: 'practice-service',
  variables: [
    ...AI_CAPACITY_ENV_VARS,
    ...SPEAKING_CAPACITY_ENV_VARS,
    { name: 'JWT_ACCESS_SECRET', required: true, description: 'JWT access token verification secret' },
    { name: 'PRACTICE_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'PRACTICE_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_PRACTICE', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'AI_SERVICE_HOST', required: false, description: 'AI service host' },
    { name: 'AI_SERVICE_PORT', required: false, description: 'AI service port' },
    { name: 'WHISPER_URL', required: false, description: 'Whisper STT service URL' },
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
    { name: 'WHISPER_URL', required: false, description: 'Whisper STT service URL' },
    { name: 'GEMINI_API_KEY', required: false, description: 'Gemini Cloud API Key' },
    { name: 'GEMINI_MODEL', required: false, description: 'Gemini model name' },
    { name: 'R2_PUBLIC_URL', required: false, description: 'Cloudflare R2 Public URL' },
    { name: 'AI_SERVICE_HOST', required: false, description: 'AI service host' },
    { name: 'AI_SERVICE_PORT', required: false, description: 'AI service port' },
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
    { name: 'FRONTEND_URL', required: false, description: 'Frontend web application URL' },
    { name: 'BETTERSTACK_SQL_HOST', required: false, description: 'BetterStack SQL endpoint for live telemetry' },
    { name: 'BETTERSTACK_SQL_USER', required: false, description: 'BetterStack SQL user' },
    { name: 'BETTERSTACK_SQL_PASS', required: false, description: 'BetterStack SQL password' },
    { name: 'BETTERSTACK_COLLECTION', required: false, description: 'BetterStack SQL collection / database' },
    { name: 'POSTHOG_PERSONAL_API_KEY', required: false, description: 'PostHog personal API key for analytics' },
    { name: 'POSTHOG_PROJECT_ID', required: false, description: 'PostHog project ID' },
    { name: 'POSTHOG_HOST', required: false, description: 'PostHog host URL' },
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
    ...AI_CAPACITY_ENV_VARS,
    ...SPEAKING_CAPACITY_ENV_VARS,
    ...AI_ADMISSION_ENV_VARS,
    { name: 'AI_SERVICE_PORT', required: true, description: 'Service port' },
    { name: 'AI_SERVICE_HOST', required: true, description: 'Service host' },
    { name: 'MONGODB_URI_AI', required: true, description: 'MongoDB connection URI' },
    { name: 'REDIS_URL', required: true, description: 'Redis connection URL' },
    { name: 'RABBITMQ_URL', required: true, description: 'RabbitMQ connection URL' },
    { name: 'DISCOVERY_URL', required: true, description: 'Discovery server URL' },
    { name: 'DISCOVERY_TTL', required: false, description: 'Discovery TTL' },
    { name: 'AI_PROVIDER', required: false, description: 'AI provider choice (gemini or groq)' },
    { name: 'GEMINI_API_KEY', required: false, description: 'Gemini Cloud API Key' },
    { name: 'GEMINI_MODEL', required: false, description: 'Gemini Model' },
    { name: 'AI_VERIFICATION_MODEL', required: false, description: 'Gemini Verification Model for secondary passes' },
    { name: 'AI_VERIFICATION_API_KEY', required: false, description: 'Gemini Verification API Key for secondary passes' },
    { name: 'GROQ_API_KEY', required: false, description: 'Groq Cloud API Key' },
    { name: 'GROQ_MODEL', required: false, description: 'Groq Model' },
    { name: 'AZURE_SPEECH_ENABLED', required: false, description: 'Enable Azure Speech Services for pronunciation scoring' },
    { name: 'AZURE_SPEECH_KEY', required: false, description: 'Azure Cognitive Services Speech Key' },
    { name: 'AZURE_SPEECH_REGION', required: false, description: 'Azure Speech Region (e.g. japanwest)' },
    { name: 'AZURE_SPEECH_LOCALE', required: false, description: 'Azure Speech recognition locale (e.g. en-US)' },
    { name: 'AZURE_SPEECH_ENABLE_PROSODY', required: false, description: 'Enable prosody assessment in Azure Speech' },
    { name: 'AZURE_SPEECH_TIMEOUT_MS', required: false, description: 'Azure Speech timeout in milliseconds' },
    { name: 'AZURE_SPEECH_MAX_CONCURRENT', required: false, description: 'Maximum concurrent Azure Speech leases' },
    { name: 'AZURE_SPEECH_ESTIMATED_USD_PER_HOUR', required: false, description: 'Estimated Azure Speech USD cost per audio hour' },
    { name: 'FFMPEG_PATH', required: false, description: 'Optional custom ffmpeg binary path for audio decoding' },
    { name: 'WRITING_GEC_ENABLED', required: false, description: 'Enable in-process Harper WASM Writing GEC pre-check (default true)', validate: v => ['true', 'false'].includes(v.trim()) },
    { name: 'SPEAKING_AUDIO_QUALITY_GATE_ENABLED', required: false, description: 'Enable PCM VAD/SNR/clipping audio quality gate before Azure Speech (default true)', validate: v => ['true', 'false'].includes(v.trim()) },
    { name: 'SPEAKING_MULTIMODAL_UNCLEAR_VERIFY_ENABLED', required: false, description: 'Enable multimodal audio verification for low-confidence/unclear UNSCRIPTED speaking (default true)', validate: v => ['true', 'false'].includes(v.trim()) },
    { name: 'CALIBRATION_ANCHORS_ENABLED', required: false, description: 'Enable MongoDB+Redis structured calibration anchors in Writing/Speaking prompts (default true)', validate: v => ['true', 'false'].includes(v.trim()) },
    { name: 'CALIBRATION_ANCHORS_CACHE_TTL_SEC', required: false, description: 'Redis cache TTL in seconds for calibration anchors (default 21600)', validate: v => Number.isFinite(Number(v)) && Number(v) >= 60 },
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
    { name: 'NODE_ENV', required: false, description: 'Runtime environment (development, production)' },
    { name: 'MOBILE_LATEST_VERSION', required: false, description: 'Latest released mobile app version' },
    { name: 'MOBILE_MIN_VERSION', required: false, description: 'Minimum supported mobile app version' },
    { name: 'MOBILE_FORCE_UPDATE', required: false, description: 'Whether mobile app must force update' },
    { name: 'MOBILE_ANDROID_DOWNLOAD_URL', required: false, description: 'Android APK / Play Store download URL' },
    { name: 'MOBILE_IOS_DOWNLOAD_URL', required: false, description: 'iOS TestFlight / App Store download URL' },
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
