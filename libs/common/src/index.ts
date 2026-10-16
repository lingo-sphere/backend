// File xuất toàn bộ thành phần dùng chung của thư viện common.

export * from '@libs/common/src/decorators/customize.decorator';
export * from '@libs/common/src/decorators/validate-object-id.decorator';
export * from '@libs/common/src/guards/jwt-auth.guard';
export * from '@libs/common/src/guards/local-auth.guard';
export * from '@libs/common/src/guards/roles.guard';
export * from '@libs/common/src/strategies/jwt.strategy';
export * from '@libs/common/src/interceptors/transform.interceptor';
export * from '@libs/common/src/pipes/parse-object-id.pipe';
export * from '@libs/common/src/filters/all-exceptions.filter';
export * from '@libs/common/src/rabbitmq/rabbitmq.service';
export * from '@libs/common/src/rabbitmq/rabbitmq.module';
export * from '@libs/common/src/redis/redis.service';
export * from '@libs/common/src/redis/redis.module';
export * from '@libs/common/src/middlewares/correlation-id.middleware';
export * from '@libs/common/src/middlewares/scanner-blocker.middleware';
export * from '@libs/common/src/outbox/schemas/outbox-event.schema';
export * from '@libs/common/src/outbox/outbox.service';
export * from '@libs/common/src/outbox/outbox.module';
export * from '@libs/common/src/logger/better-stack.service';
export * from '@libs/common/src/logger/better-stack.module';
export * from '@libs/common/src/utils/pagination.util';
export * from '@libs/common/src/utils/r2-storage.util';
export * from '@libs/common/src/utils/tts.util';
export { generateTTS, buildPracticeAudioStorageKey, buildPracticeImageStorageKey, uploadToR2 } from '@libs/common/src/utils/audio.util';
export * from '@libs/common/src/utils/dns-fix';
export * from '@libs/common/src/idempotency/idempotency.service';
export * from '@libs/common/src/idempotency/idempotency.module';
export * from '@libs/common/src/decorators/rate-limit.decorator';
export * from '@libs/common/src/guards/rate-limit.guard';
export * from '@libs/common/src/utils/file-path.util';

