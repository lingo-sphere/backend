import { ConfigService } from '@nestjs/config';

export const AUTH_SERVICE_CONFIG = () => ({
  auth: {
    name: 'auth-service',
    port: parseInt(process.env.AUTH_SERVICE_PORT, 10) || 3000,
    host: process.env.AUTH_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_AUTH || 'mongodb://localhost:27017/auth_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'auth-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'auth-refresh-secret',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
});

export const USER_SERVICE_CONFIG = () => ({
  user: {
    name: 'user-service',
    port: parseInt(process.env.USER_SERVICE_PORT, 10) || 3001,
    host: process.env.USER_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_USER || 'mongodb://localhost:27017/user_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const COURSE_SERVICE_CONFIG = () => ({
  course: {
    name: 'course-service',
    port: parseInt(process.env.COURSE_SERVICE_PORT, 10) || 3002,
    host: process.env.COURSE_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_COURSE || 'mongodb://localhost:27017/course_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const PRACTICE_SERVICE_CONFIG = () => ({
  practice: {
    name: 'practice-service',
    port: parseInt(process.env.PRACTICE_SERVICE_PORT, 10) || 3003,
    host: process.env.PRACTICE_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_PRACTICE || 'mongodb://localhost:27017/practice_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const EXAM_SERVICE_CONFIG = () => ({
  exam: {
    name: 'exam-service',
    port: parseInt(process.env.EXAM_SERVICE_PORT, 10) || 3004,
    host: process.env.EXAM_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_EXAM || 'mongodb://localhost:27017/exam_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const PROGRESS_SERVICE_CONFIG = () => ({
  progress: {
    name: 'progress-service',
    port: parseInt(process.env.PROGRESS_SERVICE_PORT, 10) || 3005,
    host: process.env.PROGRESS_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_PROGRESS || 'mongodb://localhost:27017/progress_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const NOTIFICATION_SERVICE_CONFIG = () => ({
  notification: {
    name: 'notification-service',
    port: parseInt(process.env.NOTIFICATION_SERVICE_PORT, 10) || 3006,
    host: process.env.NOTIFICATION_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri:
      process.env.MONGODB_URI_NOTIFICATION ||
      'mongodb://localhost:27017/notification_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const AI_SERVICE_CONFIG = () => ({
  ai: {
    name: 'ai-service',
    port: parseInt(process.env.AI_SERVICE_PORT, 10) || 3007,
    host: process.env.AI_SERVICE_HOST || '0.0.0.0',
  },
  mongo: {
    uri: process.env.MONGODB_URI_AI || 'mongodb://localhost:27017/ai_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const API_GATEWAY_CONFIG = () => ({
  gateway: {
    name: 'api-gateway',
    port: parseInt(process.env.API_GATEWAY_PORT, 10) || 8080,
    host: process.env.API_GATEWAY_HOST || '0.0.0.0',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
  discovery: {
    url: process.env.DISCOVERY_URL || 'http://localhost:8500',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
});

export const DISCOVERY_SERVER_CONFIG = () => ({
  discovery: {
    name: 'discovery-server',
    port: parseInt(process.env.DISCOVERY_SERVER_PORT, 10) || 8500,
    host: process.env.DISCOVERY_SERVER_HOST || '0.0.0.0',
    ttl: parseInt(process.env.DISCOVERY_TTL, 10) || 30,
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },
});

export const createEnvConfig = (configService: ConfigService) => ({
  getPort: (service: string) =>
    configService.get<number>(`${service}.port`) ?? 3000,
  getHost: (service: string) =>
    configService.get<string>(`${service}.host`) ?? '0.0.0.0',
  getMongoUri: (service: string) =>
    configService.get<string>(`${service}.mongo.uri`) ??
    'mongodb://localhost:27017',
  getRedisHost: () =>
    configService.get<string>('redis.host') ?? 'localhost',
  getRedisPort: () => configService.get<number>('redis.port') ?? 6379,
  getRabbitMQUrl: () =>
    configService.get<string>('rabbitmq.url') ?? 'amqp://localhost:5672',
  getDiscoveryUrl: () =>
    configService.get<string>('discovery.url') ?? 'http://localhost:8500',
  getDiscoveryTtl: () =>
    configService.get<number>('discovery.ttl') ?? 30,
});
