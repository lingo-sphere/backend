/**
 * @file vocabulary-generation.service.ts
 * @description Service xử lý generation nội dung từ vựng bằng AI
 * AI Service chịu trách nhiệm tạo meanings, definitions, examples cho từ vựng
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GenerateVocabularyContentDto,
  GenerateVocabularyContentResultDto,
  AIMeaningContent,
  BatchGenerateVocabularyContentDto,
  BatchGenerateVocabularyContentResultDto,
  DictionaryData,
} from '@apps/ai-service/src/dto/vocabulary-generation.dto';

@Injectable()
export class VocabularyGenerationService {
  private readonly logger = new Logger(VocabularyGenerationService.name);
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;

  constructor(private readonly configService: ConfigService) {
    this.geminiApiKey =
      this.configService.get<string>('gemini.apiKey') ||
      this.configService.get<string>('GEMINI_API_KEY') ||
      '';
    this.geminiModel =
      this.configService.get<string>('gemini.model') ||
      this.configService.get<string>('GEMINI_MODEL') ||
      'gemini-2.0-flash-exp';
  }

  /**
   * Generate vocabulary content (meanings, definitions, examples) for a word
   */
  async generateVocabularyContent(
    dto: GenerateVocabularyContentDto,
  ): Promise<GenerateVocabularyContentResultDto> {
    const { word, cefr_level, dictionary_data } = dto;

    // Parse dictionary_data if it's a JSON string
    let parsedDictData: DictionaryData | undefined;
    if (dictionary_data) {
      try {
        parsedDictData = typeof dictionary_data === 'string'
          ? JSON.parse(dictionary_data)
          : dictionary_data as unknown as DictionaryData;
      } catch {
        // Ignore parsing errors
      }
    }

    try {
      // Generate meanings using AI
      const meanings = await this.generateVocabMeanings(word, cefr_level || 'B2', parsedDictData);

      // Detect lexical type if not provided
      const lexicalType = dto.lexical_type || this.detectLexicalType(word);

      return {
        success: true,
        word,
        meanings,
        lexical_type: lexicalType,
        cefr_level: cefr_level || 'B2',
      };
    } catch (error) {
      this.logger.error(`[VocabularyGen] Failed to generate content for "${word}": ${error}`);
      return {
        success: false,
        word,
        meanings: [],
        lexical_type: dto.lexical_type || 'word',
        cefr_level: cefr_level || 'B2',
        error: error instanceof Error ? error.message : 'Generation failed',
      };
    }
  }

  /**
   * Batch generate vocabulary content for multiple words
   */
  async batchGenerateVocabularyContent(
    dto: BatchGenerateVocabularyContentDto,
  ): Promise<BatchGenerateVocabularyContentResultDto> {
    const results: GenerateVocabularyContentResultDto[] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const wordDto of dto.words) {
      const result = await this.generateVocabularyContent(wordDto);
      results.push(result);

      if (result.success) {
        successCount++;
      } else {
        failedCount++;
      }
    }

    return {
      total: dto.words.length,
      success: successCount,
      failed: failedCount,
      results,
    };
  }

  /**
   * Generate meanings using Gemini AI
   */
  private async generateVocabMeanings(
    word: string,
    cefrLevel: string,
    dictionaryData?: DictionaryData,
  ): Promise<AIMeaningContent[]> {
    if (!this.geminiApiKey) {
      return this.getFallbackMeanings(word, dictionaryData);
    }

    const prompt = this.buildVocabPrompt(word, cefrLevel, dictionaryData);

    // System prompt phải yêu cầu tiếng Việt tự nhiên, không phải dịch máy
    const systemPrompt = `You are an English vocabulary content editor for a Vietnamese English-learning platform.

Your task is to create natural, educational vocabulary content.

The English definition must accurately represent the provided lexical meaning.

The Vietnamese definition must be natural Vietnamese, not word-for-word machine translation.

Vietnamese examples must sound like something a native Vietnamese speaker would naturally say or write.

Do not create awkward literal translations.

Examples must match the exact meaning and part of speech.

Prefer practical real-life or TOEIC-related contexts when appropriate.

Never invent a different meaning merely to make the sentence easier.

Return JSON only with this exact format:
{
  "items": [
    {
      "definition_index": 1,
      "definition_vi": "Vietnamese definition - natural and accurate (2-5 words)",
      "short_meaning_vi": "Short Vietnamese meaning (2-4 words max)",
      "example_en": "Natural English example sentence",
      "example_vi": "Natural Vietnamese translation"
    }
  ]
}

Rules:
- Generate 1-5 meanings depending on the word complexity
- Each meaning must have a unique part of speech
- Examples should be natural and educational
- Use CEFR level ${cefrLevel} vocabulary for definitions
- If the AI cannot generate content, return empty strings for Vietnamese fields, NOT the English text`;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${prompt}` }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      });

      if (!response.ok) {
        this.logger.warn(`[VocabularyGen] Gemini API failed: ${response.status}`);
        return this.getFallbackMeanings(word, dictionaryData);
      }

      const geminiData = await response.json();
      const responseText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!responseText) {
        return this.getFallbackMeanings(word, dictionaryData);
      }

      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return this.getFallbackMeanings(word, dictionaryData);
      }

      const parsed = JSON.parse(jsonMatch[0]);
      const items = parsed.items || [];

      return items.map((item: any, index: number) => {
        const dictDef = dictionaryData?.definitions?.[index];
        // IMPORTANT: Return empty string if AI doesn't return Vietnamese content, NOT English text
        const definitionVi = item.definition_vi?.trim() || '';
        const shortMeaningVi = item.short_meaning_vi?.trim() || '';
        const exampleVi = item.example_vi?.trim() || '';

        return {
          meaning_order: index + 1,
          part_of_speech: dictDef?.part_of_speech?.toUpperCase() || 'UNKNOWN',
          definition_en: dictDef?.definition_en || '',
          definition_vi: definitionVi,
          short_meaning_vi: shortMeaningVi,
          example_en: item.example_en || dictDef?.example_en || '',
          example_vi: exampleVi,
        };
      });
    } catch (error) {
      this.logger.error(`[VocabularyGen] AI generation error: ${error}`);
      return this.getFallbackMeanings(word, dictionaryData);
    }
  }

  /**
   * Build prompt for vocabulary content generation
   */
  private buildVocabPrompt(
    word: string,
    cefrLevel: string,
    dictionaryData?: { definitions?: Array<{ part_of_speech: string; definition_en: string; example_en?: string }> },
  ): string {
    let prompt = `Word: "${word}"
Target CEFR Level: ${cefrLevel}

`;

    if (dictionaryData?.definitions?.length) {
      prompt += 'Dictionary Definitions:\n';
      dictionaryData.definitions.forEach((def, i) => {
        prompt += `${i + 1}. [${def.part_of_speech}] ${def.definition_en}`;
        if (def.example_en) prompt += `\n   Example: ${def.example_en}`;
        prompt += '\n';
      });
    } else {
      prompt += 'No dictionary entry available. Generate appropriate content based on the word itself.';
    }

    return prompt;
  }

  /**
   * Fallback meanings when AI is not available
   * IMPORTANT: Return empty strings for Vietnamese content, NOT English text
   * The Vietnamese fields will be empty until manually filled in
   */
  private getFallbackMeanings(
    word: string,
    dictionaryData?: { definitions?: Array<{ part_of_speech: string; definition_en: string; example_en?: string }> },
  ): AIMeaningContent[] {
    if (dictionaryData?.definitions?.length) {
      return dictionaryData.definitions.map((def, index) => ({
        meaning_order: index + 1,
        part_of_speech: def.part_of_speech.toUpperCase(),
        definition_en: def.definition_en,
        // Return empty strings - Vietnamese content must be filled by AI
        definition_vi: '',
        short_meaning_vi: '',
        example_en: def.example_en || '',
        example_vi: '',
      }));
    }

    // Default fallback for unknown words - empty strings for Vietnamese content
    return [
      {
        meaning_order: 1,
        part_of_speech: 'UNKNOWN',
        definition_en: `The meaning of "${word}"`,
        // Empty strings - Vietnamese content must be filled by AI
        definition_vi: '',
        short_meaning_vi: '',
        example_en: '',
        example_vi: '',
      },
    ];
  }

  /**
   * Detect lexical type from word
   */
  private detectLexicalType(word: string): string {
    const lowerWord = word.toLowerCase();

    // Common phrase patterns
    if (lowerWord.includes(' ') && lowerWord.length > 10) {
      // Multi-word phrase
      if (/^(in order to|as well as|due to|instead of|look forward)/.test(lowerWord)) {
        return 'phrase';
      }
      return 'phrase';
    }

    // Single word
    if (/^(un|im|in|dis|re|over|under|out|up|down|back|well)$/.test(lowerWord) && word.length < 10) {
      return 'prefix'; // Could be prefix in compounds
    }

    return 'word';
  }
}
