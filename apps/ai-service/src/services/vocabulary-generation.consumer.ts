/**
 * @file vocabulary-generation.consumer.ts
 * @description RabbitMQ Consumer xử lý vocabulary content generation requests
 * AI Service nhận request từ Vocabulary Service qua RabbitMQ
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { VocabularyGenerationService } from '@apps/ai-service/src/services/vocabulary-generation.service';

// Queue names
export const VOCABULARY_GENERATION_QUEUE = 'vocabulary.content.generate';
export const VOCABULARY_BATCH_GENERATION_QUEUE = 'vocabulary.content.generate.batch';

// Message types
export interface VocabularyGenerateMessage {
  correlationId: string;
  replyTo?: string;
  word: string;
  cefr_level?: string;
  lexical_type?: string;
  dictionary_data?: {
    definitions?: Array<{
      part_of_speech: string;
      definition_en: string;
      example_en?: string;
    }>;
  };
}

export interface VocabularyBatchGenerateMessage {
  correlationId: string;
  replyTo?: string;
  words: Array<{
    word: string;
    cefr_level?: string;
    lexical_type?: string;
    dictionary_data?: {
      definitions?: Array<{
        part_of_speech: string;
        definition_en: string;
        example_en?: string;
      }>;
    };
  }>;
}

export interface VocabularyGenerateResponse {
  correlationId: string;
  success: boolean;
  word: string;
  meanings: Array<{
    meaning_order: number;
    part_of_speech: string;
    definition_en: string;
    definition_vi: string;
    short_meaning_vi: string;
    example_en: string;
    example_vi: string;
  }>;
  lexical_type: string;
  cefr_level: string;
  error?: string;
}

@Injectable()
export class VocabularyGenerationConsumer implements OnModuleInit {
  private readonly logger = new Logger(VocabularyGenerationConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly vocabularyGenerationService: VocabularyGenerationService,
  ) {}

  async onModuleInit() {
    await this.registerConsumers();
  }

  private async registerConsumers() {
    // Consumer cho single word generation
    await this.rabbitMQService.consume<VocabularyGenerateMessage>(
      VOCABULARY_GENERATION_QUEUE,
      async (message) => {
        await this.handleVocabularyGenerate(message);
      },
    );
    this.logger.log(`[RabbitMQ] Registered consumer for queue: ${VOCABULARY_GENERATION_QUEUE}`);

    // Consumer cho batch generation
    await this.rabbitMQService.consume<VocabularyBatchGenerateMessage>(
      VOCABULARY_BATCH_GENERATION_QUEUE,
      async (message) => {
        await this.handleVocabularyBatchGenerate(message);
      },
    );
    this.logger.log(`[RabbitMQ] Registered consumer for queue: ${VOCABULARY_BATCH_GENERATION_QUEUE}`);
  }

  /**
   * Handle single vocabulary content generation request
   */
  private async handleVocabularyGenerate(message: VocabularyGenerateMessage): Promise<void> {
    const { correlationId, replyTo, word, cefr_level, lexical_type, dictionary_data } = message;

    this.logger.log(`[VocabularyGen] Processing request for word: "${word}" (correlationId: ${correlationId})`);

    try {
      // Convert dictionary_data to JSON string format expected by DTO
      const result = await this.vocabularyGenerationService.generateVocabularyContent({
        word,
        cefr_level,
        lexical_type,
        dictionary_data: dictionary_data ? JSON.stringify(dictionary_data) : undefined,
      });

      // If replyTo is specified, publish response back
      if (replyTo) {
        const response: VocabularyGenerateResponse = {
          correlationId,
          success: result.success,
          word: result.word,
          meanings: result.meanings,
          lexical_type: result.lexical_type,
          cefr_level: result.cefr_level,
          error: result.error,
        };

        await this.rabbitMQService.publish(replyTo, response);
        this.logger.log(`[VocabularyGen] Response sent for "${word}" to ${replyTo}`);
      }
    } catch (error) {
      this.logger.error(`[VocabularyGen] Failed to process "${word}": ${error}`);

      if (replyTo) {
        const errorResponse: VocabularyGenerateResponse = {
          correlationId,
          success: false,
          word,
          meanings: [],
          lexical_type: lexical_type || 'word',
          cefr_level: cefr_level || 'B2',
          error: error instanceof Error ? error.message : 'Unknown error',
        };
        await this.rabbitMQService.publish(replyTo, errorResponse);
      }
    }
  }

  /**
   * Handle batch vocabulary content generation request
   */
  private async handleVocabularyBatchGenerate(message: VocabularyBatchGenerateMessage): Promise<void> {
    const { correlationId, replyTo, words } = message;

    this.logger.log(`[VocabularyGen] Processing batch request for ${words.length} words (correlationId: ${correlationId})`);

    try {
      // Convert dictionary_data to string format expected by DTO
      const result = await this.vocabularyGenerationService.batchGenerateVocabularyContent({
        words: words.map((w) => ({
          word: w.word,
          cefr_level: w.cefr_level,
          lexical_type: w.lexical_type,
          dictionary_data: w.dictionary_data ? JSON.stringify(w.dictionary_data) : undefined,
        })),
      });

      if (replyTo) {
        await this.rabbitMQService.publish(replyTo, {
          correlationId,
          ...result,
        });
        this.logger.log(`[VocabularyGen] Batch response sent (${result.success}/${result.total})`);
      }
    } catch (error) {
      this.logger.error(`[VocabularyGen] Batch processing failed: ${error}`);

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
