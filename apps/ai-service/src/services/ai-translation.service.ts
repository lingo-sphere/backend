// DTO dịch thuật ngữ cảnh và giải thích ngữ pháp bằng AI
import { BadRequestException, Injectable } from '@nestjs/common';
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
  constructor(
    @InjectModel(AiTranslationSession.name) private readonly sessionModel: Model<AiTranslationSessionDocument>,
    @InjectModel(AiTranslationMemory.name) private readonly memoryModel: Model<AiTranslationMemoryDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly aiCacheService: AiCacheService,
  ) {}

  async translateText(dto: TranslateTextDto, userId: string) {
    const rawText = dto.source_text || dto.text || '';
    const cleanSourceText = rawText.trim();
    if (!cleanSourceText) {
      throw new BadRequestException('Vui lòng cung cấp văn bản cần dịch.');
    }

    const srcLang = dto.source_language || dto.source_lang || 'en';
    const tgtLang = dto.target_language || dto.target_lang || 'vi';
    const requestedTone = dto.requested_tone || 'học thuật';
    const wordCount = cleanSourceText.split(/\s+/).length;
    const charCount = cleanSourceText.length;

    const tokenLimitInfo = await this.aiQuotaService.getContextTokenLimit(userId);
    const estimatedTokens = this.aiEngineService.estimateTokens(cleanSourceText);
    if (!tokenLimitInfo.isPremium && estimatedTokens > tokenLimitInfo.contextTokenLimit) {
      throw new BadRequestException(
        `Đoạn văn bản quá dài (~${estimatedTokens} tokens) vượt quá giới hạn ${tokenLimitInfo.contextTokenLimit.toLocaleString('vi-VN')} tokens của gói Miễn phí. Vui lòng rút gọn nội dung hoặc nâng cấp gói Premium để dịch không giới hạn!`,
      );
    }

    const quota = await this.aiQuotaService.checkAndDeductQuota(userId, 'TRANSLATION', 0.001);

    const memMatch = await this.memoryModel.findOne({
      source_text: cleanSourceText,
      source_language: srcLang,
      target_language: tgtLang,
    });

    if (memMatch) {
      this.memoryModel
        .updateOne(
          { _id: memMatch._id },
          { $inc: { usage_count: 1 }, $set: { last_used_at: new Date() } },
        )
        .exec();

      const session = await this.sessionModel.create({
        user_id: userId,
        is_premium_at_time: quota.isPremium,
        plan_type_at_time: quota.planType,
        source_text: cleanSourceText,
        source_language: srcLang,
        target_language: tgtLang,
        translated_text: memMatch.translated_text,
        context_explanation: 'Bản dịch nhanh từ Bộ nhớ Dịch Thuật (Translation Memory)',
        word_count: wordCount,
        character_count: charCount,
        status: AiTranslationStatus.COMPLETED,
      });

      await this.aiQuotaService.recordExecution(quota.accessLogId, { success: true, input_tokens: 0, output_tokens: 0, cost_usd: 0 }, { cache_hit: true });
      return {
        ...session.toObject(),
        quota: {
          is_premium: quota.isPremium,
          remaining: quota.remainingQuota,
          limit: quota.limit,
          period: quota.period,
          resets_at: quota.resets_at,
        },
      };
    }

    const cached = await this.aiCacheService.getCachedResponse(AiCacheType.TRANSLATION, {
      text: cleanSourceText,
      from: srcLang,
      to: tgtLang,
      tone: requestedTone,
    });

    if (cached) {
      const session = await this.sessionModel.create({
        user_id: userId,
        is_premium_at_time: quota.isPremium,
        plan_type_at_time: quota.planType,
        source_text: cleanSourceText,
        source_language: srcLang,
        target_language: tgtLang,
        translated_text: cached.translated_text,
        context_explanation: cached.context_explanation,
        word_count: wordCount,
        character_count: charCount,
        status: AiTranslationStatus.COMPLETED,
      });

      await this.aiQuotaService.recordExecution(quota.accessLogId, { success: true, input_tokens: 0, output_tokens: 0, cost_usd: 0 }, { cache_hit: true });
      return {
        ...session.toObject(),
        quota: {
          is_premium: quota.isPremium,
          remaining: quota.remainingQuota,
          limit: quota.limit,
          period: quota.period,
          resets_at: quota.resets_at,
        },
      };
    }

    const systemPrompt = `Bạn là Dịch giả Tiếng Anh & Tiếng Việt chuyên sâu của hệ sinh thái học tiếng Anh LingoSphere.
NGUYÊN TẮC BẮT BUỘC:
1. Bạn CHỈ THỰC HIỆN dịch thuật hai chiều giữa TIẾNG ANH và TIẾNG VIỆT phục vụ mục đích tra cứu và học tập ngôn ngữ.
2. NẾU người dùng yêu cầu dịch sang một ngôn ngữ không phải Tiếng Anh hoặc Tiếng Việt, hoặc văn bản không hợp lệ, hãy lịch sự thông báo hệ thống chuyên biệt cho việc học tiếng Anh - tiếng Việt.
3. Phong cách dịch: ${requestedTone}. Đảm bảo tự nhiên, chuẩn văn phong, phân tích ngữ pháp hoặc từ vựng hữu ích.
Định dạng đầu ra bắt buộc là JSON thuần túy:
{
  "translated_text": "Bản dịch tiếng Việt hoặc tiếng Anh chuẩn xác, mượt mà",
  "context_explanation": "Giải thích ngữ cảnh sử dụng, cấu trúc câu hoặc thành ngữ đáng chú ý",
  "key_vocabulary": [
    { "word": "từ khóa quan trọng", "meaning": "nghĩa", "part_of_speech": "loại từ" }
  ],
  "grammar_notes": [
    "Điểm ngữ pháp cần lưu ý trong câu"
  ]
}`;

    const userPrompt = `Dịch từ ${srcLang === 'en' ? 'Tiếng Anh' : 'Tiếng Việt'} sang ${tgtLang === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'}:\n"${cleanSourceText}"`;

    const completion = await this.aiEngineService.generateCompletion(
      userPrompt,
      systemPrompt,
      undefined,
      { temperature: 0.3, max_tokens: 2500 },
    );
    await this.aiQuotaService.recordExecution(quota.accessLogId, completion);
    const transResult = completion.json || {
      translated_text: completion.text,
      context_explanation: 'Bản dịch tự động bởi Gia sư AI',
    };

    const session = await this.sessionModel.create({
      user_id: userId,
      is_premium_at_time: quota.isPremium,
      plan_type_at_time: quota.planType,
      source_text: cleanSourceText,
      source_language: srcLang,
      target_language: tgtLang,
      translated_text: transResult.translated_text,
      context_explanation: transResult.context_explanation,
      requested_tone: requestedTone,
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
        { text: cleanSourceText, from: srcLang, to: tgtLang, tone: requestedTone },
        transResult,
        86400 * 7,
      );
    }

    return {
      ...session.toObject(),
      key_vocabulary: transResult.key_vocabulary || [],
      grammar_notes: transResult.grammar_notes || [],
      quota: {
        is_premium: quota.isPremium,
        remaining: quota.remainingQuota,
        limit: quota.limit,
          period: quota.period,
          resets_at: quota.resets_at,
      },
    };
  }

  async getMyTranslations(userId: string) {
    return this.sessionModel.find({ user_id: userId }).sort({ created_at: -1 }).limit(20).exec();
  }
}
