import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AiModel, AiModelDocument } from '@apps/ai-service/src/schemas/ai-model.schema';
import { AiPrompt, AiPromptDocument } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiResponseFeedback, AiResponseFeedbackDocument } from '@apps/ai-service/src/schemas/ai-response-feedback.schema';
import { CreateAiFeedbackDto } from '@apps/ai-service/src/dto/ai-feedback.dto';
import { CreateAiModelDto, CreateAiPromptDto } from '@apps/ai-service/src/dto/ai-model-prompt.dto';
import { AiEngineService } from './services/ai-engine.service';
import { AiQuotaService } from './services/ai-quota.service';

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

  async chat(message: string, history: Array<{ role: string; content: string }> = []) {
    const systemPrompt =
      'Bạn là Gia sư AI LingoSphere - trợ lý học tiếng Anh thông minh và nhiệt tình. Hãy giải thích ngữ pháp, từ vựng, sửa lỗi câu và luyện giao tiếp bằng tiếng Việt súc tích, dễ hiểu và trả lời ngắn gọn kèm ví dụ tiếng Anh minh họa trực quan.';
    let dialogue = '';
    if (Array.isArray(history) && history.length > 0) {
      const validHistory = history
        .filter((m) => m.content && !m.content.includes('Hệ thống AI đang khởi động') && !m.content.includes('Xin lỗi, tôi gặp trục trặc'))
        .slice(-2);

      dialogue =
        validHistory
          .map((m) => {
            const role = m.role === 'user' ? 'Học viên' : 'Gia sư AI';
            const text = m.content.length > 150 ? m.content.substring(0, 150) + '...' : m.content;
            return `${role}: ${text}`;
          })
          .join('\n') + '\n';
    }
    const fullPrompt = dialogue ? `${dialogue}Học viên: ${message}\nGia sư AI:` : message;
    return this.aiEngineService.generateCompletion(fullPrompt, systemPrompt, undefined, {
      max_tokens: 380,
      temperature: 0.7,
    });
  }

  // ========== MODELS ==========
  async createModel(dto: CreateAiModelDto) {
    return this.aiModelModel.create(dto);
  }

  async getModels() {
    return this.aiModelModel.find({ is_active: true }).exec();
  }

  // ========== PROMPTS ==========
  async createPrompt(dto: CreateAiPromptDto) {
    return this.aiPromptModel.create(dto);
  }

  async getPrompts() {
    return this.aiPromptModel.find({ is_active: true }).exec();
  }

  // ========== FEEDBACK ==========
  async submitFeedback(dto: CreateAiFeedbackDto, userId: string) {
    const quota = await this.aiQuotaService.getOrCreateUserQuota(userId);
    return this.feedbackModel.create({
      user_id: userId,
      is_premium_at_time: quota.is_premium,
      plan_type_at_time: quota.plan_type,
      source_service: dto.source_service || 'AI',
      source_type: dto.source_type,
      source_id: dto.source_id,
      feedback_type: dto.feedback_type,
      rating: dto.rating,
      comment: dto.comment,
      improvement_suggestion: dto.improvement_suggestion,
      response_quality_tags: dto.response_quality_tags || [],
    });
  }
}
