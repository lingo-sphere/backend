/**
 * @file vocabulary-audio.consumer.ts
 * @description RabbitMQ Consumer xử lý vocabulary audio generation requests
 * Media Service nhận request từ Vocabulary Service qua RabbitMQ
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { VocabularyAudioService } from '@apps/media-service/src/services/vocabulary-audio.service';

// Queue names
export const VOCABULARY_AUDIO_QUEUE = 'vocabulary.audio.generate';
export const VOCABULARY_AUDIO_BATCH_QUEUE = 'vocabulary.audio.generate.batch';

// Message types
export interface VocabularyAudioMessage {
  correlationId: string;
  replyTo?: string;
  word: string;
  accent?: 'us' | 'uk' | 'both';
  cefr_level?: string;
  speed?: number;
  pitch?: number;
  source_service?: string;
  source_context?: string;
}

export interface VocabularyAudioBatchMessage {
  correlationId: string;
  replyTo?: string;
  words: Array<{
    word: string;
    accent?: 'us' | 'uk' | 'both';
    cefr_level?: string;
    speed?: number;
    pitch?: number;
  }>;
}

export interface VocabularyAudioResponse {
  correlationId: string;
  success: boolean;
  word: string;
  accent: string;
  audio_url_us?: string;
  audio_url_uk?: string;
  duration_ms_us?: number;
  duration_ms_uk?: number;
  error?: string;
}

@Injectable()
export class VocabularyAudioConsumer implements OnModuleInit {
  private readonly logger = new Logger(VocabularyAudioConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly vocabularyAudioService: VocabularyAudioService,
  ) {}

  async onModuleInit() {
    await this.registerConsumers();
  }

  private async registerConsumers() {
    // Consumer cho single audio generation
    await this.rabbitMQService.consume<VocabularyAudioMessage>(
      VOCABULARY_AUDIO_QUEUE,
      async (message) => {
        await this.handleVocabularyAudioGenerate(message);
      },
    );
    this.logger.log(`[RabbitMQ] Registered consumer for queue: ${VOCABULARY_AUDIO_QUEUE}`);

    // Consumer cho batch audio generation
    await this.rabbitMQService.consume<VocabularyAudioBatchMessage>(
      VOCABULARY_AUDIO_BATCH_QUEUE,
      async (message) => {
        await this.handleVocabularyAudioBatchGenerate(message);
      },
    );
    this.logger.log(`[RabbitMQ] Registered consumer for queue: ${VOCABULARY_AUDIO_BATCH_QUEUE}`);
  }

  /**
   * Handle single vocabulary audio generation request
   */
  private async handleVocabularyAudioGenerate(message: VocabularyAudioMessage): Promise<void> {
    const { correlationId, replyTo, word, accent, cefr_level, speed, pitch } = message;

    this.logger.log(`[VocabularyAudio] Processing request for word: "${word}" (correlationId: ${correlationId})`);

    try {
      const result = await this.vocabularyAudioService.generateVocabularyAudio({
        word,
        accent: accent as any,
        cefr_level,
        speed,
        pitch,
      });

      // If replyTo is specified, publish response back
      if (replyTo) {
        const response: VocabularyAudioResponse = {
          correlationId,
          success: result.success,
          word: result.word,
          accent: result.accent,
          audio_url_us: result.audio_url_us,
          audio_url_uk: result.audio_url_uk,
          duration_ms_us: result.duration_ms_us,
          duration_ms_uk: result.duration_ms_uk,
          error: result.error,
        };

        await this.rabbitMQService.publish(replyTo, response);
        this.logger.log(`[VocabularyAudio] Response sent for "${word}" to ${replyTo}`);
      }
    } catch (error) {
      this.logger.error(`[VocabularyAudio] Failed to process "${word}": ${error}`);

      if (replyTo) {
        const errorResponse: VocabularyAudioResponse = {
          correlationId,
          success: false,
          word,
          accent: 'us',
          error: error instanceof Error ? error.message : 'Unknown error',
        };
        await this.rabbitMQService.publish(replyTo, errorResponse);
      }
    }
  }

  /**
   * Handle batch vocabulary audio generation request
   */
  private async handleVocabularyAudioBatchGenerate(message: VocabularyAudioBatchMessage): Promise<void> {
    const { correlationId, replyTo, words } = message;

    this.logger.log(`[VocabularyAudio] Processing batch request for ${words.length} words (correlationId: ${correlationId})`);

    try {
      const result = await this.vocabularyAudioService.batchGenerateVocabularyAudio({
        items: words.map((w) => ({
          word: w.word,
          accent: w.accent as any,
          cefr_level: w.cefr_level,
          speed: w.speed,
          pitch: w.pitch,
        })),
      });

      if (replyTo) {
        await this.rabbitMQService.publish(replyTo, {
          correlationId,
          ...result,
        });
        this.logger.log(`[VocabularyAudio] Batch response sent (${result.success}/${result.total})`);
      }
    } catch (error) {
      this.logger.error(`[VocabularyAudio] Batch processing failed: ${error}`);

      if (replyTo) {
        await this.rabbitMQService.publish(replyTo, {
          correlationId,
          success: false,
          total: words.length,
          failed: words.length,
          results: [],
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }
}
