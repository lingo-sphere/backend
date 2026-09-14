/**
 * @file vocabulary-ingestion.service.ts
 * @description Service xử lý ingest từ vựng với kiến trúc microservice
 * Vocabulary Service chỉ xử lý business logic, giao tiếp với AI Service và Media Service qua RabbitMQ/HTTP
 */

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { VocabularyIntegrationService } from '@apps/vocabulary-service/src/services/vocabulary-integration.service';
import {
  IngestVocabularyDto,
  IngestVocabularyResultDto,
  BatchIngestVocabularyResultDto,
} from '@apps/vocabulary-service/src/dto/ingestion.dto';
import { detectLexicalType, detectPhraseType } from '@apps/vocabulary-service/src/utils/lexical-type.util';
import {
  LexicalItem,
  LexicalItemDocument,
} from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import {
  Meaning,
  MeaningDocument,
} from '@apps/vocabulary-service/src/schemas/meaning.schema';
import {
  ExampleSentence,
  ExampleSentenceDocument,
} from '@apps/vocabulary-service/src/schemas/example-sentence.schema';

@Injectable()
export class VocabularyIngestionService {
  private readonly logger = new Logger(VocabularyIngestionService.name);

  constructor(
    @InjectModel(LexicalItem.name) private readonly lexicalModel: Model<LexicalItemDocument>,
    @InjectModel(Meaning.name) private readonly meaningModel: Model<MeaningDocument>,
    @InjectModel(ExampleSentence.name) private readonly exampleModel: Model<ExampleSentenceDocument>,
    private readonly integrationService: VocabularyIntegrationService,
  ) {}

  /**
   * Ingest a single vocabulary word
   * Flow: Dictionary lookup -> AI content generation -> Audio generation -> Save to DB
   */
  async ingestVocabulary(dto: IngestVocabularyDto): Promise<IngestVocabularyResultDto> {
    const word = dto.word.trim();
    const wordLowercase = word.toLowerCase();
    const skipExisting = dto.skip_existing !== false;

    // Check if word already exists
    if (skipExisting) {
      const existing = await this.lexicalModel.findOne({ word_lowercase: wordLowercase });
      if (existing) {
        return {
          success: false,
          word,
          error: 'Từ vựng đã tồn tại trong hệ thống',
        };
      }
    }

    const cefrLevel = dto.cefr_level || 'B2';

    // Step 1: Lookup dictionary for pronunciation and definitions
    this.logger.log(`[Ingest] Step 1: Dictionary lookup for "${word}"`);
    const dictData = await this.integrationService.lookupDictionary(wordLowercase);

    // Step 2: Generate content via AI Service
    this.logger.log(`[Ingest] Step 2: AI content generation for "${word}"`);
    const aiContent = await this.integrationService.requestAIGeneration(word, cefrLevel, dictData || undefined);

    if (!aiContent.success || aiContent.meanings.length === 0) {
      this.logger.warn(`[Ingest] AI content generation failed for "${word}", using fallback`);
    }

    // Step 3: Generate audio via Media Service
    this.logger.log(`[Ingest] Step 3: Audio generation for "${word}"`);
    const audioResult = await this.integrationService.requestAudioGeneration(word, cefrLevel);

    // Step 4: Detect lexical type
    const lexicalType = dto.lexical_type || detectLexicalType(word);
    const phraseType = lexicalType === 'phrase' ? (dto.phrase_type || detectPhraseType(word)) : undefined;

    // Step 5: Save to database
    this.logger.log(`[Ingest] Step 4: Saving "${word}" to database`);
    const lexicalItem = await this.lexicalModel.create({
      word,
      word_lowercase: wordLowercase,
      slug: wordLowercase.replace(/\s+/g, '-'),
      lexical_type: lexicalType,
      phrase_type: phraseType,
      cefr_level: cefrLevel,
      frequency_rank: dto.frequency_rank,
      pronunciation_us: dictData?.pronunciation_us,
      pronunciation_uk: dictData?.pronunciation_uk,
      audio_url_us: audioResult.audio_url_us,
      audio_url_uk: audioResult.audio_url_uk,
      syllables: dictData?.syllables,
      stress_pattern: dictData?.stress_pattern,
      source: dto.source || 'ingested',
      is_active: true,
      is_verified: false,
    });

    // Save meanings
    const meanings = aiContent.meanings.length > 0 ? aiContent.meanings : this.getFallbackMeanings(word);
    for (let i = 0; i < meanings.length; i++) {
      const content = meanings[i];
      const meaning = await this.meaningModel.create({
        lexical_item_id: lexicalItem._id,
        meaning_order: content.meaning_order || i + 1,
        part_of_speech: content.part_of_speech || 'UNKNOWN',
        definition_en: content.definition_en || '',
        definition_vi: content.definition_vi || '',
        short_meaning_vi: content.short_meaning_vi || '',
        synonyms: [],
        antonyms: [],
        collocations: [],
        is_primary: i === 0,
        cefr_level: cefrLevel,
        status: 'ACTIVE',
      });

      // Save example if available
      if (content.example_en) {
        await this.exampleModel.create({
          lexical_item_id: lexicalItem._id,
          meaning_id: meaning._id,
          sentence_en: content.example_en,
          sentence_vi: content.example_vi,
          status: 'ACTIVE',
        });
      }
    }

    this.logger.log(
      `[Ingest] Successfully ingested: ${word} (${meanings.length} meanings, US: ${!!audioResult.audio_url_us}, UK: ${!!audioResult.audio_url_uk})`,
    );

    return {
      success: true,
      lexical_item_id: lexicalItem._id.toString(),
      word,
      dictionary_found: !!dictData,
      meanings_count: meanings.length,
      audio_us_url: audioResult.audio_url_us,
      audio_uk_url: audioResult.audio_url_uk,
    };
  }

  /**
   * Batch ingest multiple vocabulary words
   */
  async ingestVocabularyBatch(
    dtos: IngestVocabularyDto[],
  ): Promise<BatchIngestVocabularyResultDto> {
    const results: IngestVocabularyResultDto[] = [];
    let successCount = 0;
    let failedCount = 0;
    let skippedCount = 0;

    // Process sequentially to avoid overwhelming services
    for (const dto of dtos) {
      try {
        const result = await this.ingestVocabulary(dto);
        results.push(result);

        if (result.success) {
          successCount++;
        } else if (result.error?.includes('đã tồn tại')) {
          skippedCount++;
        } else {
          failedCount++;
        }
      } catch (error) {
        this.logger.error(`[Ingest] Failed to ingest "${dto.word}": ${error}`);
        results.push({
          success: false,
          word: dto.word,
          error: error instanceof Error ? error.message : 'Ingestion failed',
        });
        failedCount++;
      }
    }

    return {
      total: dtos.length,
      success: successCount,
      failed: failedCount,
      skipped: skippedCount,
      results,
    };
  }

  /**
   * Check if word exists
   */
  async exists(word: string): Promise<boolean> {
    const wordLowercase = word.toLowerCase().trim();
    const existing = await this.lexicalModel.findOne({
      word_lowercase: wordLowercase,
      isDeleted: { $ne: true },
    });
    return !!existing;
  }

  /**
   * Fallback meanings when AI fails
   */
  private getFallbackMeanings(word: string) {
    return [
      {
        meaning_order: 1,
        part_of_speech: 'UNKNOWN',
        definition_en: `The meaning of "${word}"`,
        definition_vi: `[Cần cập nhật nghĩa cho từ: ${word}]`,
        short_meaning_vi: word,
        example_en: '',
        example_vi: '',
      },
    ];
  }
}
