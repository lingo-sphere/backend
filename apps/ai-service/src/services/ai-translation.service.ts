import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiTranslationMemory,
  AiTranslationMemoryDocument,
  AiTranslationSession,
  AiTranslationSessionDocument,
  AiTranslationStatus,
} from '@apps/ai-service/src/schemas/ai-translation.schema';
import { TranslateTextDto } from '@apps/ai-service/src/dto/ai-translation.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
import { AiCacheType } from '@apps/ai-service/src/schemas/ai-cache.schema';

@Injectable()
export class AiTranslationService {
  private readonly logger = new Logger(AiTranslationService.name);

  constructor(
    @InjectModel(AiTranslationSession.name) private readonly sessionModel: Model<AiTranslationSessionDocument>,
    @InjectModel(AiTranslationMemory.name) private readonly memoryModel: Model<AiTranslationMemoryDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly aiCacheService: AiCacheService,
  ) {}

  async translateText(dto: TranslateTextDto, userId: string) {
    const { source_text, source_language, target_language, requested_tone } = dto;
    const srcLang = source_language || 'en';
    const tgtLang = target_language || 'vi';
    const cleanSourceText = source_text.trim();
    const wordCount = source_text.split(/\s+/).length;
    const charCount = source_text.length;

    const quota = await this.aiQuotaService.checkAndDeductQuota(userId, 'TRANSLATION', 0.001);

    const memMatch = await this.memoryModel.findOne({
      source_text: cleanSourceText,
      source_language: srcLang,
      target_language: tgtLang,
    });

    if (memMatch) {
      this.memoryModel.updateOne({ _id: memMatch._id }, { $inc: { usage_count: 1 }, $set: { last_used_at: new Date() } }).exec();

      const session = await this.sessionModel.create({
        user_id: userId,
        is_premium_at_time: quota.isPremium,
        plan_type_at_time: quota.planType,
        source_text,
        source_language: srcLang,
        target_language: tgtLang,
        translated_text: memMatch.translated_text,
        context_explanation: 'Bản dịch từ Bộ nhớ Dịch Thuật (Translation Memory)',
        word_count: wordCount,
        character_count: charCount,
        status: AiTranslationStatus.COMPLETED,
      });

      return session;
    }

    const cached = await this.aiCacheService.getCachedResponse(AiCacheType.TRANSLATION, {
      text: source_text,
      from: srcLang,
      to: tgtLang,
      tone: requested_tone,
    });

    if (cached) {
      const session = await this.sessionModel.create({
        user_id: userId,
        is_premium_at_time: quota.isPremium,
        plan_type_at_time: quota.planType,
        source_text,
        source_language: srcLang,
        target_language: tgtLang,
        translated_text: cached.translated_text,
        context_explanation: cached.context_explanation,
        word_count: wordCount,
        character_count: charCount,
        status: AiTranslationStatus.COMPLETED,
      });
      return session;
    }

    const systemPrompt = `Bạn là dịch giả Tiếng Anh & Tiếng Việt chuyên nghiệp.
Hãy dịch đoạn văn bản được cung cấp với phong cách ${requested_tone || 'tự nhiên, chuẩn ngữ cảnh học tập'}.
Định dạng đầu ra bắt buộc là JSON:
{
  "translated_text": "Bản dịch tiếng Việt chính xác và mượt mà",
  "context_explanation": "Giải thích ngữ cảnh, thành ngữ, cấu trúc ngữ pháp đặc biệt nếu có"
}`;

    const userPrompt = `Dịch từ ${srcLang} sang ${tgtLang}:\n"${source_text}"`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);
    const transResult = completion.json || {
      translated_text: completion.text,
      context_explanation: 'Dịch thuật tự động bởi LingoSphere AI',
    };

    const session = await this.sessionModel.create({
      user_id: userId,
      is_premium_at_time: quota.isPremium,
      plan_type_at_time: quota.planType,
      source_text,
      source_language: srcLang,
      target_language: tgtLang,
      translated_text: transResult.translated_text,
      context_explanation: transResult.context_explanation,
      requested_tone,
      word_count: wordCount,
      character_count: charCount,
      tokens_used: completion.tokens_used,
      cost_usd: completion.cost_usd,
      status: completion.success ? AiTranslationStatus.COMPLETED : AiTranslationStatus.FAILED,
    });

    if (completion.success) {
      await this.memoryModel.create({
        user_id: userId,
        source_text: cleanSourceText,
        source_language: srcLang,
        translated_text: transResult.translated_text,
        target_language: tgtLang,
        context_category: 'AI_TRANSLATION',
        last_used_at: new Date(),
      });

      await this.aiCacheService.setCachedResponse(
        AiCacheType.TRANSLATION,
        { text: source_text, from: srcLang, to: tgtLang, tone: requested_tone },
        transResult,
        86400 * 7,
      );
    }

    return session;
  }

  async getMyTranslations(userId: string) {
    return this.sessionModel.find({ user_id: userId }).sort({ created_at: -1 }).limit(20).exec();
  }
}
