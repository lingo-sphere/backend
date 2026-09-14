/**
 * @file vocabulary-integration.service.ts
 * @description Service integration giao tiếp với AI Service và Media Service qua HTTP
 * Vocabulary Service không trực tiếp gọi AI/TTS/R2 mà giao tiếp qua HTTP/RabbitMQ
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import {
  IngestVocabularyDto,
  IngestVocabularyResultDto,
  AIContentResponse,
  VocabularyAudioResponse,
  DictionaryResult,
} from '@apps/vocabulary-service/src/dto/ingestion.dto';

// Queue names for outgoing messages
const AI_CONTENT_QUEUE = 'ai.vocabulary.generate';
const AI_CONTENT_BATCH_QUEUE = 'ai.vocabulary.generate.batch';
const MEDIA_AUDIO_QUEUE = 'media.vocabulary.audio';
const MEDIA_AUDIO_BATCH_QUEUE = 'media.vocabulary.audio.batch';

@Injectable()
export class VocabularyIntegrationService {
  private readonly logger = new Logger(VocabularyIntegrationService.name);
  private readonly aiServiceUrl: string | undefined;
  private readonly mediaServiceUrl: string | undefined;

  constructor(
    private readonly configService: ConfigService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly rabbitMQService: RabbitMQService,
  ) {
    // Get service URLs from discovery or config fallback
    this.aiServiceUrl = this.getServiceUrl('ai-service');
    this.mediaServiceUrl = this.getServiceUrl('media-service');
  }

  private getServiceUrl(serviceName: string): string | undefined {
    const host = this.configService.get<string>(`${serviceName.replace('-service', '')}.host`);
    const port = this.configService.get<number>(`${serviceName.replace('-service', '')}.port`);
    if (host && port) {
      return `http://${host}:${port}`;
    }
    return undefined;
  }

  // ==================== AI CONTENT GENERATION ====================

  /**
   * Request AI content generation via HTTP
   * Called by Vocabulary Service during ingestion
   */
  async requestAIGeneration(
    word: string,
    cefrLevel: string,
    dictionaryData?: DictionaryResult,
  ): Promise<AIContentResponse> {
    // Try HTTP first
    if (this.aiServiceUrl) {
      try {
        return await this.requestAIGenerationHTTP(word, cefrLevel, dictionaryData);
      } catch (error) {
        this.logger.warn(`[Integration] AI HTTP failed, trying RabbitMQ: ${error}`);
      }
    }

    // Fallback to RabbitMQ
    return this.requestAIGenerationRabbitMQ(word, cefrLevel, dictionaryData);
  }

  private async requestAIGenerationHTTP(
    word: string,
    cefrLevel: string,
    dictionaryData?: DictionaryResult,
  ): Promise<AIContentResponse> {
    const correlationId = `vocab-${word}-${Date.now()}`;

    this.logger.log(`[Integration] Requesting AI content for "${word}" via HTTP`);

    const response = await fetch(`${this.aiServiceUrl}/ai/vocabulary/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        word,
        cefr_level: cefrLevel,
        dictionary_data: dictionaryData?.definitions ? { definitions: dictionaryData.definitions } : undefined,
      }),
    });

    if (!response.ok) {
      throw new Error(`AI Service HTTP error: ${response.status}`);
    }

    return response.json();
  }

  private async requestAIGenerationRabbitMQ(
    word: string,
    cefrLevel: string,
    dictionaryData?: DictionaryResult,
  ): Promise<AIContentResponse> {
    const correlationId = `vocab-${word}-${Date.now()}`;
    const replyQueue = `vocab.ai.reply.${correlationId}`;

    this.logger.log(`[Integration] Requesting AI content for "${word}" via RabbitMQ (correlationId: ${correlationId})`);

    // Setup reply consumer
    const replyPromise = new Promise<AIContentResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('AI generation timeout'));
      }, 60000);

      this.rabbitMQService.consume<AIContentResponse>(replyQueue, async (msg) => {
        clearTimeout(timeout);
        resolve(msg);
      });

      // Send request
      this.rabbitMQService.publish(AI_CONTENT_QUEUE, {
        correlationId,
        replyTo: replyQueue,
        word,
        cefr_level: cefrLevel,
        dictionary_data: dictionaryData?.definitions ? { definitions: dictionaryData.definitions } : undefined,
      });
    });

    return replyPromise;
  }

  /**
   * Request batch AI content generation via HTTP
   */
  async requestAIBatchGeneration(
    words: Array<{ word: string; cefr_level?: string }>,
  ): Promise<{ total: number; success: number; failed: number; results: AIContentResponse[] }> {
    if (this.aiServiceUrl) {
      try {
        const response = await fetch(`${this.aiServiceUrl}/ai/vocabulary/generate/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            words: words.map((w) => ({ word: w.word, cefr_level: w.cefr_level })),
          }),
        });

        if (!response.ok) {
          throw new Error(`AI Service HTTP error: ${response.status}`);
        }

        return response.json();
      } catch (error) {
        this.logger.warn(`[Integration] AI Batch HTTP failed: ${error}`);
      }
    }

    // Fallback to sequential RabbitMQ
    const results: AIContentResponse[] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const word of words) {
      try {
        const result = await this.requestAIGenerationRabbitMQ(word.word, word.cefr_level || 'B2');
        results.push(result);
        if (result.success) successCount++;
        else failedCount++;
      } catch {
        results.push({
          success: false,
          word: word.word,
          meanings: [],
          lexical_type: 'word',
          cefr_level: word.cefr_level || 'B2',
          error: 'Generation failed',
        });
        failedCount++;
      }
    }

    return { total: words.length, success: successCount, failed: failedCount, results };
  }

  // ==================== AUDIO GENERATION ====================

  /**
   * Request audio generation via HTTP
   * Called by Vocabulary Service during ingestion
   */
  async requestAudioGeneration(
    word: string,
    cefrLevel: string,
  ): Promise<VocabularyAudioResponse> {
    // Try HTTP first
    if (this.mediaServiceUrl) {
      try {
        return await this.requestAudioGenerationHTTP(word, cefrLevel);
      } catch (error) {
        this.logger.warn(`[Integration] Media HTTP failed, trying RabbitMQ: ${error}`);
      }
    }

    // Fallback to RabbitMQ
    return this.requestAudioGenerationRabbitMQ(word, cefrLevel);
  }

  private async requestAudioGenerationHTTP(
    word: string,
    cefrLevel: string,
  ): Promise<VocabularyAudioResponse> {
    const correlationId = `vocab-audio-${word}-${Date.now()}`;

    this.logger.log(`[Integration] Requesting audio generation for "${word}" via HTTP`);

    const response = await fetch(`${this.mediaServiceUrl}/media/vocabulary/audio/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        word,
        cefr_level: cefrLevel,
        accent: 'both',
      }),
    });

    if (!response.ok) {
      throw new Error(`Media Service HTTP error: ${response.status}`);
    }

    return response.json();
  }

  private async requestAudioGenerationRabbitMQ(
    word: string,
    cefrLevel: string,
  ): Promise<VocabularyAudioResponse> {
    const correlationId = `vocab-audio-${word}-${Date.now()}`;
    const replyQueue = `vocab.audio.reply.${correlationId}`;

    this.logger.log(`[Integration] Requesting audio generation for "${word}" via RabbitMQ (correlationId: ${correlationId})`);

    // Setup reply consumer
    const replyPromise = new Promise<VocabularyAudioResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Audio generation timeout'));
      }, 60000);

      this.rabbitMQService.consume<VocabularyAudioResponse>(replyQueue, async (msg) => {
        clearTimeout(timeout);
        resolve(msg);
      });

      // Send request
      this.rabbitMQService.publish(MEDIA_AUDIO_QUEUE, {
        correlationId,
        replyTo: replyQueue,
        word,
        cefr_level: cefrLevel,
        accent: 'both',
      });
    });

    return replyPromise;
  }

  /**
   * Request batch audio generation via HTTP
   */
  async requestAudioBatchGeneration(
    words: Array<{ word: string; cefr_level?: string }>,
  ): Promise<{ total: number; success: number; failed: number; results: VocabularyAudioResponse[] }> {
    if (this.mediaServiceUrl) {
      try {
        const response = await fetch(`${this.mediaServiceUrl}/media/vocabulary/audio/generate/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: words.map((w) => ({ word: w.word, cefr_level: w.cefr_level, accent: 'both' })),
          }),
        });

        if (!response.ok) {
          throw new Error(`Media Service HTTP error: ${response.status}`);
        }

        return response.json();
      } catch (error) {
        this.logger.warn(`[Integration] Media Batch HTTP failed: ${error}`);
      }
    }

    // Fallback to sequential RabbitMQ
    const results: VocabularyAudioResponse[] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const word of words) {
      try {
        const result = await this.requestAudioGenerationRabbitMQ(word.word, word.cefr_level || 'B2');
        results.push(result);
        if (result.success) successCount++;
        else failedCount++;
      } catch {
        results.push({
          success: false,
          word: word.word,
          accent: 'us',
          error: 'Audio generation failed',
        });
        failedCount++;
      }
    }

    return { total: words.length, success: successCount, failed: failedCount, results };
  }

  // ==================== DICTIONARY LOOKUP ====================

  /**
   * Lookup word from Dictionary API
   */
  async lookupDictionary(word: string): Promise<DictionaryResult | null> {
    const maxRetries = 3;
    const retryDelay = 2000;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`;
        const response = await fetch(url, { signal: AbortSignal.timeout(30000) });

        if (!response.ok) return null;

        const data = await response.json();
        const entry = data[0];
        if (!entry) return null;

        const pronunciation_us = entry.phonetic || entry.phonetics?.[0]?.text;
        const pronunciation_uk = entry.phonetics?.find(
          (p: any) => p.sourceUrl?.includes('uk') || p.text?.includes('ɒ'),
        )?.text;

        const definitions = [];
        for (const meaning of entry.meanings || []) {
          for (const def of meaning.definitions || []) {
            definitions.push({
              part_of_speech: meaning.partOfSpeech,
              definition_en: def.definition,
              example_en: def.example,
              synonyms: def.synonyms || [],
              antonyms: def.antonyms || [],
            });
          }
        }

        return {
          word,
          word_type: entry.meanings?.[0]?.partOfSpeech,
          pronunciation_us,
          pronunciation_uk,
          syllables: this.estimateSyllables(word),
          stress_pattern: this.estimateStress(this.estimateSyllables(word)),
          definitions,
        };
      } catch (error) {
        this.logger.warn(`[Dictionary] Attempt ${attempt + 1}/${maxRetries} failed: ${error}`);

        if (attempt < maxRetries - 1) {
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
        }
      }
    }

    return null;
  }

  private estimateSyllables(word: string): number {
    const vowels = 'aeiouy';
    let count = 0;
    let prevIsVowel = false;
    for (const char of word.toLowerCase()) {
      const isVowel = vowels.includes(char);
      if (isVowel && !prevIsVowel) count++;
      prevIsVowel = isVowel;
    }
    if (word.toLowerCase().endsWith('e') && count > 1) count--;
    return Math.max(1, count);
  }

  private estimateStress(syllables: number): string {
    if (syllables === 1) return '1';
    if (syllables <= 3) return '2';
    return String(Math.min(3, syllables - 1));
  }
}
