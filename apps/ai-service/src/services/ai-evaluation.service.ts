import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiEvaluationResult,
  AiEvaluationResultDocument,
  AiEvaluationStatus,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';
import { AiPrompt, AiPromptDocument } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiUsageLog, AiUsageLogDocument } from '@apps/ai-service/src/schemas/ai-usage.schema';
import { EvaluateSubmissionDto } from '@apps/ai-service/src/dto/ai-evaluation.dto';
import { AiEngineService } from './ai-engine.service';
import { AiQuotaService } from './ai-quota.service';
import { AiCacheService } from './ai-cache.service';
import { AiCacheType } from '@apps/ai-service/src/schemas/ai-cache.schema';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AiEvaluationService {
  private readonly logger = new Logger(AiEvaluationService.name);

  constructor(
    @InjectModel(AiEvaluationResult.name) private readonly evaluationModel: Model<AiEvaluationResultDocument>,
    @InjectModel(AiPrompt.name) private readonly promptModel: Model<AiPromptDocument>,
    @InjectModel(AiUsageLog.name) private readonly usageLogModel: Model<AiUsageLogDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly aiCacheService: AiCacheService,
  ) {}

  async evaluateSubmission(dto: EvaluateSubmissionDto, userId: string) {
    // 1. Kiểm tra Quota
    const quotaCheck = await this.aiQuotaService.checkAndDeductQuota(
      userId,
      'EVALUATION',
      0.003,
      dto.source_service,
      dto.source_id,
    );

    // 2. Kiểm tra Cache
    const cached = await this.aiCacheService.getCachedResponse(AiCacheType.EVALUATION, {
      type: dto.evaluation_type,
      input: dto.input_data,
    });

    if (cached) {
      const doc = await this.evaluationModel.create({
        user_id: userId,
        is_premium_at_time: quotaCheck.isPremium,
        plan_type_at_time: quotaCheck.planType,
        source_service: dto.source_service,
        source_type: dto.source_type,
        source_id: dto.source_id,
        evaluation_type: dto.evaluation_type,
        input_data: dto.input_data,
        output_data: cached,
        is_cached: true,
        status: AiEvaluationStatus.COMPLETED,
      });
      return doc;
    }

    // 3. Xây dựng Prompt chấm bài chuyên sâu
    const systemPrompt = `Bạn là chuyên gia khảo thí Tiếng Anh TOEIC & IELTS hàng đầu của LingoSphere Academy.
Nhiệm vụ của bạn là đánh giá bài làm của học viên theo tiêu chuẩn quốc tế và trả về kết quả định dạng JSON thuần túy (không thêm văn bản ngoài markdown json block).

Cấu trúc JSON đầu ra bắt buộc:
{
  "overall_score": 85, // Thang 100
  "estimated_band": "7.0 (TOEIC 800+)",
  "criteria_scores": {
    "task_achievement": 85,
    "coherence_cohesion": 80,
    "lexical_resource": 85,
    "grammatical_accuracy": 90
  },
  "strengths": ["Từ vựng chuyên ngành kinh tế phong phú", "Cấu trúc câu phức chính xác"],
  "weaknesses": ["Một số lỗi chia thì quá khứ đơn", "Thiếu từ nối liên kết đoạn"],
  "grammar_errors": [
    {
      "original": "He go to school yesterday",
      "corrected": "He went to school yesterday",
      "explanation": "Cần chia động từ ở thì quá khứ đơn vì có trạng từ yesterday"
    }
  ],
  "improved_version": "Đoạn văn viết lại hoàn chỉnh đạt điểm tối đa...",
  "detailed_feedback": "Lời nhận xét chi tiết dành cho học viên..."
}`;

    const userPrompt = `Đánh giá bài làm sau:
- Thể loại: ${dto.evaluation_type}
- Đề bài: ${dto.input_data.task_prompt || dto.input_data.question_context || 'Không có đề bài cụ thể'}
- Bài làm của học sinh:
${dto.input_data.student_submission || dto.input_data.audio_transcription || JSON.stringify(dto.input_data.student_answers || '')}
- Mục tiêu điểm: ${dto.input_data.target_band || 'TOEIC 750+'}`;

    // 4. Gọi LLM
    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    const outputData = completion.json || {
      overall_score: 75,
      estimated_band: 'B2 (TOEIC 650-750)',
      detailed_feedback: completion.text || 'Bài làm đạt yêu cầu cơ bản, cần rèn luyện thêm ngữ pháp.',
    };

    // 5. Lưu vào MongoDB
    const evalDoc = await this.evaluationModel.create({
      user_id: userId,
      is_premium_at_time: quotaCheck.isPremium,
      plan_type_at_time: quotaCheck.planType,
      source_service: dto.source_service,
      source_type: dto.source_type,
      source_id: dto.source_id,
      evaluation_type: dto.evaluation_type,
      input_data: dto.input_data,
      output_data: outputData,
      model_id: completion.model,
      tokens_used: completion.tokens_used,
      input_tokens: completion.input_tokens,
      output_tokens: completion.output_tokens,
      cost_usd: completion.cost_usd,
      processing_time_ms: completion.processing_time_ms,
      status: completion.success ? AiEvaluationStatus.COMPLETED : AiEvaluationStatus.FAILED,
      error_message: completion.error,
    });

    // 6. Ghi Usage Log
    await this.usageLogModel.create({
      user_id: userId,
      request_id: `eval_${uuidv4()}`,
      is_premium_at_time: quotaCheck.isPremium,
      plan_type_at_time: quotaCheck.planType,
      service_type: dto.source_service,
      model_id: completion.model,
      request_prompt: userPrompt,
      request_tokens: completion.input_tokens,
      response_text: completion.text,
      response_tokens: completion.output_tokens,
      cost_usd: completion.cost_usd,
      cost_vnd: completion.cost_usd * 25400,
      processing_time_ms: completion.processing_time_ms,
      status: completion.success ? 'SUCCESS' : 'FAILED',
    });

    // 7. Lưu Cache nếu thành công
    if (completion.success && outputData) {
      await this.aiCacheService.setCachedResponse(
        AiCacheType.EVALUATION,
        { type: dto.evaluation_type, input: dto.input_data },
        outputData,
        86400,
      );
    }

    return evalDoc;
  }

  async getMyEvaluations(userId: string, limit: number = 10, page: number = 1) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.evaluationModel.find({ user_id: userId }).sort({ created_at: -1 }).skip(skip).limit(limit).exec(),
      this.evaluationModel.countDocuments({ user_id: userId }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    };
  }
}
