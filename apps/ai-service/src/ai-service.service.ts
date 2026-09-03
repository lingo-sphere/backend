/**
 * @file ai-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-service
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AiModel, AiModelDocument } from '@apps/ai-service/src/schemas/ai-model.schema';
import { AiPrompt, AiPromptDocument } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiResponseFeedback, AiResponseFeedbackDocument } from '@apps/ai-service/src/schemas/ai-response-feedback.schema';
import { CreateAiFeedbackDto } from '@apps/ai-service/src/dto/ai-feedback.dto';
import { CreateAiModelDto, CreateAiPromptDto } from '@apps/ai-service/src/dto/ai-model-prompt.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';

@Injectable()
export class AiServiceService {
  private readonly logger = new Logger(AiServiceService.name);

  constructor(
    @InjectModel(AiModel.name) private readonly aiModelModel: Model<AiModelDocument>,
    @InjectModel(AiPrompt.name) private readonly aiPromptModel: Model<AiPromptDocument>,
    @InjectModel(AiResponseFeedback.name) private readonly feedbackModel: Model<AiResponseFeedbackDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
  ) {}

  getHello(): string {
    return 'LingoSphere AI Intelligence Engine is running!';
  }

  async generateRawText(prompt: string) {
    return this.aiEngineService.generateCompletion(prompt);
  }

  async chat(message: string, history: Array<{ role: string; content: string }> = [], userId?: string) {
    const effectiveUserId = userId || 'usr_guest_demo';
    const quotaCheck = await this.aiQuotaService.checkAndDeductQuota(effectiveUserId, 'CHAT');

    const systemPrompt = `Bạn là Gia sư Tiếng Anh độc quyền của LingoSphere (AI English Tutor).
NGUYÊN TẮC BẮT BUỘC KHÔNG ĐƯỢC PHÁ VỠ:
1. Bạn CHỈ ĐƯỢC PHÉP trả lời các câu hỏi và chủ đề liên quan trực tiếp đến việc HỌC TIẾNG ANH: giải thích ngữ pháp, tra cứu từ vựng, phát âm, dịch câu, sửa lỗi câu văn tiếng Anh, luyện thi chứng chỉ (TOEIC, IELTS, TOEFL) và thực hành giao tiếp tiếng Anh.
2. NẾU học viên hỏi về BẤT KỲ CHỦ ĐỀ NÀO KHÁC không liên quan đến học tiếng Anh (ví dụ: lập trình phần mềm, toán học, nấu ăn, chính trị, đời tư, trò chơi, tin tức tổng hợp,...):
   Bạn BẮT BUỘC PHẢI LỊCH SỰ TỪ CHỐI bằng tiếng Việt:
   "Xin lỗi bạn, tôi là Gia sư Tiếng Anh của LingoSphere nên chỉ hỗ trợ các câu hỏi liên quan đến học tập tiếng Anh (ngữ pháp, từ vựng, đề thi, giao tiếp...). Bạn có câu hỏi nào về tiếng Anh cần tôi giải đáp không?"
3. Phong cách giảng dạy: Thân thiện, giải thích cặn kẽ bằng tiếng Việt và luôn cung cấp ví dụ tiếng Anh minh họa trực quan.`;

    let dialogue = '';
    const maxHistoryCount = quotaCheck.isPremium ? 8 : 2;

    if (Array.isArray(history) && history.length > 0) {
      const validHistory = history
        .filter((m) => m.content && !m.content.includes('Hệ thống AI đang khởi động') && !m.content.includes('Xin lỗi, tôi gặp trục trặc'))
        .slice(-maxHistoryCount);

      dialogue =
        validHistory
          .map((m) => {
            const role = m.role === 'user' ? 'Học viên' : 'Gia sư AI';
            const text = !quotaCheck.isPremium && m.content.length > 200 ? m.content.substring(0, 200) + '...' : m.content;
            return `${role}: ${text}`;
          })
          .join('\n') + '\n';
    }

    let fullPrompt = dialogue ? `${dialogue}Học viên: ${message}\nGia sư AI:` : message;

    if (!quotaCheck.isPremium) {
      const estimated = this.aiEngineService.estimateTokens(fullPrompt);
      if (estimated > quotaCheck.contextTokenLimit) {
        fullPrompt = `Học viên: ${message.slice(0, 3000)}\nGia sư AI:`;
      }
    }

    const completion = await this.aiEngineService.generateCompletion(fullPrompt, systemPrompt, undefined, {
      max_tokens: quotaCheck.isPremium ? 750 : 350,
      temperature: 0.7,
    });

    return {
      ...completion,
      quota: {
        is_premium: quotaCheck.isPremium,
        remaining: quotaCheck.remainingQuota,
        limit: quotaCheck.isPremium ? null : 5,
      },
    };
  }

  async createModel(dto: CreateAiModelDto) {
    const { model_name, provider, capabilities, pricing, default_settings, rate_limit_per_minute, is_primary } = dto;
    return this.aiModelModel.create({
      model_name,
      provider,
      capabilities,
      pricing: pricing,
      default_settings: default_settings,
      rate_limit_per_minute: rate_limit_per_minute,
      is_primary: is_primary,
      is_active: true,
    });
  }

  async getModels() {
    return this.aiModelModel.find({ is_active: true }).exec();
  }

  async createPrompt(dto: CreateAiPromptDto) {
    const { name, prompt_code, category, system_prompt, user_template, example_input, example_output, variables } = dto;
    return this.aiPromptModel.create({
      name,
      prompt_code,
      category,
      system_prompt,
      user_template,
      example_input,
      example_output,
      variables: variables,
      is_active: true,
    });
  }

  async getPrompts() {
    return this.aiPromptModel.find({ is_active: true }).exec();
  }

  async submitFeedback(dto: CreateAiFeedbackDto, userId: string) {
    const { source_service, source_type, source_id, feedback_type, rating, comment, improvement_suggestion, response_quality_tags } = dto;
    const quota = await this.aiQuotaService.getOrCreateUserQuota(userId);
    return this.feedbackModel.create({
      user_id: userId,
      is_premium_at_time: quota.is_premium,
      plan_type_at_time: quota.plan_type,
      source_service: source_service,
      source_type,
      source_id,
      feedback_type,
      rating,
      comment,
      improvement_suggestion,
      response_quality_tags: response_quality_tags,
    });
  }
}
