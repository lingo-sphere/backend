// Cấu hình cổng dịch vụ và môi trường cho các microservices.

import { ConfigService } from '@nestjs/config';
import { aiAdmissionConfig } from './src/ai-admission.config';

export const ALL_MICROSERVICES = [
  'auth-service',
  'user-service',
  'course-service',
  'exam-service',
  'progress-service',
  'notification-service',
  'ai-service',
  'media-service',
  'practice-service',
  'vocabulary-service',
  'community-service',
  'api-gateway',
];

export const AUTH_SERVICE_CONFIG = () => ({
  auth: {
    name: 'auth-service',
    port: parseInt(process.env.AUTH_SERVICE_PORT, 10),
    host: process.env.AUTH_SERVICE_HOST,
  },
  user: {
    host: process.env.USER_SERVICE_HOST,
    port: parseInt(process.env.USER_SERVICE_PORT, 10),
  },
  mongo: {
    uri: process.env.MONGODB_URI_AUTH,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  },
  frontendUrl: process.env.FRONTEND_URL,
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    iosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID,
  },
});

export const USER_SERVICE_CONFIG = () => ({
  frontendUrl: process.env.FRONTEND_URL,
  app: {
    frontendUrl: process.env.FRONTEND_URL,
  },
  user: {
    name: 'user-service',
    port: parseInt(process.env.USER_SERVICE_PORT, 10),
    host: process.env.USER_SERVICE_HOST,
  },
  course: {
    host: process.env.COURSE_SERVICE_HOST,
    port: parseInt(process.env.COURSE_SERVICE_PORT, 10),
  },
  mongo: {
    uri: process.env.MONGODB_URI_USER,
  },
  sepay: {
    apiKey: process.env.SEPAY_API_KEY,
    accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
    accountName: process.env.SEPAY_ACCOUNT_NAME,
    bankCode: process.env.SEPAY_BANK_CODE,
    bankName: process.env.SEPAY_BANK_NAME,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
  },
});

export const COURSE_SERVICE_CONFIG = () => ({
  course: {
    name: 'course-service',
    port: parseInt(process.env.COURSE_SERVICE_PORT, 10),
    host: process.env.COURSE_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_COURSE,
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicUrl: process.env.R2_PUBLIC_URL,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const PRACTICE_SERVICE_CONFIG = () => ({
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
  },
  practice: {
    name: 'practice-service',
    port: parseInt(process.env.PRACTICE_SERVICE_PORT, 10),
    host: process.env.PRACTICE_SERVICE_HOST,
  },
  ai: {
    host: process.env.AI_SERVICE_HOST,
    port: parseInt(process.env.AI_SERVICE_PORT, 10),
  },
  whisper: {
    port: parseInt(process.env.WHISPER_PORT, 10),
    url: process.env.WHISPER_URL,
  },
  mongo: {
    uri: process.env.MONGODB_URI_PRACTICE,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const EXAM_SERVICE_CONFIG = () => ({
  exam: {
    name: 'exam-service',
    port: parseInt(process.env.EXAM_SERVICE_PORT, 10),
    host: process.env.EXAM_SERVICE_HOST,
  },
  whisper: {
    port: parseInt(process.env.WHISPER_PORT, 10),
    url: process.env.WHISPER_URL,
  },
  mongo: {
    uri: process.env.MONGODB_URI_EXAM,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicUrl: process.env.R2_PUBLIC_URL,
  },
  ai: {
    host: process.env.AI_SERVICE_HOST,
    port: parseInt(process.env.AI_SERVICE_PORT, 10),
  },
  media: {
    host: process.env.MEDIA_SERVICE_HOST,
    port: parseInt(process.env.MEDIA_SERVICE_PORT, 10),
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const PROGRESS_SERVICE_CONFIG = () => ({
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
  },
  frontendUrl: process.env.FRONTEND_URL,
  course: {
    host: process.env.COURSE_SERVICE_HOST,
    port: parseInt(process.env.COURSE_SERVICE_PORT, 10),
  },
  user: {
    host: process.env.USER_SERVICE_HOST,
    port: parseInt(process.env.USER_SERVICE_PORT, 10),
  },
  whisper: {
    port: parseInt(process.env.WHISPER_PORT, 10),
    url: process.env.WHISPER_URL,
  },
  gatewayUrl: process.env.API_GATEWAY_URL,
  progress: {
    name: 'progress-service',
    port: parseInt(process.env.PROGRESS_SERVICE_PORT, 10),
    host: process.env.PROGRESS_SERVICE_HOST,
  },
  ai: {
    host: process.env.AI_SERVICE_HOST,
    port: parseInt(process.env.AI_SERVICE_PORT, 10),
  },
  mongo: {
    uri: process.env.MONGODB_URI_PROGRESS,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const NOTIFICATION_SERVICE_CONFIG = () => ({
  frontendUrl: process.env.FRONTEND_URL,
  notification: {
    name: 'notification-service',
    port: parseInt(process.env.NOTIFICATION_SERVICE_PORT, 10),
    host: process.env.NOTIFICATION_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_NOTIFICATION,
  },
  mail: {
    host: process.env.MAIL_HOST,
    port: parseInt(process.env.MAIL_PORT, 10),
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
    from: process.env.MAIL_FROM,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const AI_SERVICE_CONFIG = () => ({
  ai: {
    name: 'ai-service',
    port: parseInt(process.env.AI_SERVICE_PORT, 10),
    host: process.env.AI_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_AI,
  },
  gemini: {
    admission: aiAdmissionConfig('gemini'),
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    provider: process.env.AI_PROVIDER,
    verificationModel: process.env.AI_VERIFICATION_MODEL,
    verificationApiKey: process.env.AI_VERIFICATION_API_KEY,
  },
  groq: {
    admission: aiAdmissionConfig('groq'),
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const VOCABULARY_SERVICE_CONFIG = () => ({
  vocabulary: {
    name: 'vocabulary-service',
    port: parseInt(process.env.VOCABULARY_SERVICE_PORT, 10),
    host: process.env.VOCABULARY_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_VOCABULARY,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const MEDIA_SERVICE_CONFIG = () => ({
  gatewayUrl: process.env.API_GATEWAY_URL,
  media: {
    name: 'media-service',
    port: parseInt(process.env.MEDIA_SERVICE_PORT, 10),
    host: process.env.MEDIA_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_MEDIA,
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicUrl: process.env.R2_PUBLIC_URL,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
});

export const COMMUNITY_SERVICE_CONFIG = () => ({
  community: {
    name: 'community-service',
    port: parseInt(process.env.COMMUNITY_SERVICE_PORT, 10),
    host: process.env.COMMUNITY_SERVICE_HOST,
  },
  mongo: {
    uri: process.env.MONGODB_URI_COMMUNITY,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
  },
});

export const API_GATEWAY_CONFIG = () => ({
  gateway: {
    name: 'api-gateway',
    port: parseInt(process.env.API_GATEWAY_PORT, 10),
    host: process.env.API_GATEWAY_HOST,
    url: process.env.API_GATEWAY_URL,
    nodeEnv: process.env.NODE_ENV,
    corsOrigins: (process.env.CORS_ORIGINS)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    mobileLatestVersion: process.env.MOBILE_LATEST_VERSION,
    mobileMinVersion: process.env.MOBILE_MIN_VERSION,
    mobileForceUpdate: process.env.MOBILE_FORCE_UPDATE,
    mobileAndroidDownloadUrl: process.env.MOBILE_ANDROID_DOWNLOAD_URL,
    mobileIosDownloadUrl: process.env.MOBILE_IOS_DOWNLOAD_URL,
  },
  auth: {
    host: process.env.AUTH_SERVICE_HOST,
    port: parseInt(process.env.AUTH_SERVICE_PORT, 10),
  },
  user: {
    host: process.env.USER_SERVICE_HOST,
    port: parseInt(process.env.USER_SERVICE_PORT, 10),
  },
  course: {
    host: process.env.COURSE_SERVICE_HOST,
    port: parseInt(process.env.COURSE_SERVICE_PORT, 10),
  },
  progress: {
    host: process.env.PROGRESS_SERVICE_HOST,
    port: parseInt(process.env.PROGRESS_SERVICE_PORT, 10),
  },
  exam: {
    host: process.env.EXAM_SERVICE_HOST,
    port: parseInt(process.env.EXAM_SERVICE_PORT, 10),
  },
  practice: {
    host: process.env.PRACTICE_SERVICE_HOST,
    port: parseInt(process.env.PRACTICE_SERVICE_PORT, 10),
  },
  notification: {
    host: process.env.NOTIFICATION_SERVICE_HOST,
    port: parseInt(process.env.NOTIFICATION_SERVICE_PORT, 10),
  },
  ai: {
    host: process.env.AI_SERVICE_HOST,
    port: parseInt(process.env.AI_SERVICE_PORT, 10),
  },
  vocabulary: {
    host: process.env.VOCABULARY_SERVICE_HOST,
    port: parseInt(process.env.VOCABULARY_SERVICE_PORT, 10),
  },
  media: {
    host: process.env.MEDIA_SERVICE_HOST,
    port: parseInt(process.env.MEDIA_SERVICE_PORT, 10),
  },
  community: {
    host: process.env.COMMUNITY_SERVICE_HOST,
    port: parseInt(process.env.COMMUNITY_SERVICE_PORT, 10),
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
  },
  discovery: {
    url: process.env.DISCOVERY_URL,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  },
  mongo: {
    authUri: process.env.MONGODB_URI_AUTH,
    userUri: process.env.MONGODB_URI_USER,
    courseUri: process.env.MONGODB_URI_COURSE,
    vocabUri: process.env.MONGODB_URI_VOCABULARY,
    examUri: process.env.MONGODB_URI_EXAM,
    practiceUri: process.env.MONGODB_URI_PRACTICE,
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicUrl: process.env.R2_PUBLIC_URL,
  },
});

export const DISCOVERY_SERVER_CONFIG = () => ({
  discovery: {
    name: 'discovery-server',
    port: parseInt(process.env.DISCOVERY_SERVER_PORT, 10),
    host: process.env.DISCOVERY_SERVER_HOST,
    ttl: parseInt(process.env.DISCOVERY_TTL, 10),
  },
  redis: {
    url: process.env.REDIS_URL,
  },
});

export const createEnvConfig = (configService: ConfigService) => ({
  getPort: (service: string) => configService.get<number>(`${service}.port`),
  getHost: (service: string) => configService.get<string>(`${service}.host`),
  getMongoUri: (service: string) => configService.get<string>(`${service}.mongo.uri`),
  getRedisUrl: () => configService.get<string>('redis.url'),
  getRabbitMQUrl: () => configService.get<string>('rabbitmq.url'),
  getDiscoveryUrl: () => configService.get<string>('discovery.url'),
  getDiscoveryTtl: () => configService.get<number>('discovery.ttl'),
});
