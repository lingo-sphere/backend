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
import { EvaluateSubmissionDto, ExplainTestErrorsDto, TeacherGenerateQuizDto } from '@apps/ai-service/src/dto/ai-evaluation.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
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
    const { source_service, source_type, source_id, evaluation_type, input_data } = dto;
    const { task_prompt, question_context, student_submission, audio_transcription, student_answers, target_band } = input_data || {};

    const quotaCheck = await this.aiQuotaService.checkAndDeductQuota(
      userId,
      'EVALUATION',
      0.003,
      source_service,
      source_id,
    );

    const cached = await this.aiCacheService.getCachedResponse(AiCacheType.EVALUATION, {
      type: evaluation_type,
      input: input_data,
    });

    if (cached) {
      const doc = await this.evaluationModel.create({
        user_id: userId,
        is_premium_at_time: quotaCheck.isPremium,
        plan_type_at_time: quotaCheck.planType,
        source_service,
        source_type,
        source_id,
        evaluation_type,
        input_data,
        output_data: cached,
        is_cached: true,
        status: AiEvaluationStatus.COMPLETED,
      });
      return doc;
    }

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

    const studentContent = student_submission || audio_transcription || JSON.stringify(student_answers || '');
    const userPrompt = `Đánh giá bài làm sau:
- Thể loại: ${evaluation_type}
- Đề bài: ${task_prompt || question_context || 'Không có đề bài cụ thể'}
- Bài làm của học sinh:
${studentContent}
- Mục tiêu điểm: ${target_band || 'TOEIC 750+'}`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    const outputData = completion.json || {
      overall_score: 75,
      estimated_band: 'B2 (TOEIC 650-750)',
      detailed_feedback: completion.text || 'Bài làm đạt yêu cầu cơ bản, cần rèn luyện thêm ngữ pháp.',
    };

    const evalDoc = await this.evaluationModel.create({
      user_id: userId,
      is_premium_at_time: quotaCheck.isPremium,
      plan_type_at_time: quotaCheck.planType,
      source_service,
      source_type,
      source_id,
      evaluation_type,
      input_data,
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

    await this.usageLogModel.create({
      user_id: userId,
      request_id: `eval_${uuidv4()}`,
      is_premium_at_time: quotaCheck.isPremium,
      plan_type_at_time: quotaCheck.planType,
      service_type: source_service,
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

    if (completion.success && outputData) {
      await this.aiCacheService.setCachedResponse(
        AiCacheType.EVALUATION,
        { type: evaluation_type, input: input_data },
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

  async explainTestErrors(dto: ExplainTestErrorsDto, userId: string) {
    const { test_title, test_type, wrong_questions } = dto;
    const systemPrompt = `Bạn là trợ lý AI sư phạm tiếng Anh cao cấp của LingoSphere.
Nhiệm vụ của bạn là phân tích sâu từng câu hỏi mà học viên làm sai trong bài kiểm tra, chỉ ra đáp án đúng, giải thích cặn kẽ tại sao sai, bẫy ngữ pháp/từ vựng ở đâu và đưa ra lời khuyên ôn tập ngắn gọn.
Trả về định dạng JSON thuần túy theo cấu trúc:
{
  "summary": "Lời nhận xét tổng quan về các lỗi học viên hay mắc phải...",
  "overall_advice": "Lời khuyên cải thiện kỹ năng...",
  "explanations": [
    {
      "question_number": 1,
      "question_text": "...",
      "user_selected": "...",
      "correct_answer": "...",
      "why_wrong": "Giải thích vì sao lựa chọn của học viên chưa chính xác...",
      "why_correct": "Giải thích tại sao đáp án đúng lại đúng và quy tắc ngữ pháp liên quan...",
      "trap_identified": "Bẫy đề bài (nếu có)...",
      "recommended_topic": "Chủ đề kiến thức cần ôn lại..."
    }
  ]
}`;

    const userPrompt = `Hãy giải thích chi tiết các câu sai trong bài kiểm tra "${test_title}" (Loại: ${test_type || 'TEST'}):\n${JSON.stringify(wrong_questions, null, 2)}`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);
    return (
      completion.json || {
        summary: 'Đã hoàn thành phân tích các câu sai trong bài kiểm tra.',
        overall_advice: 'Hãy chú ý ôn tập lại các chủ điểm ngữ pháp và từ vựng liên quan.',
        raw_analysis: completion.text,
      }
    );
  }

  async generateDailyJournalPrompt() {
    const systemPrompt = `Bạn là chuyên gia khơi gợi cảm hứng viết tiếng Anh hàng ngày (Daily English Journaling Coach).
Hãy tạo 1 chủ đề viết nhật ký tiếng Anh thú vị cho ngày hôm nay, phù hợp cho người học từ trình độ cơ bản đến trung cấp.
Trả về định dạng JSON thuần túy:
{
  "theme": "Tên chủ đề ngắn gọn (VD: A memorable childhood memory / My favorite productivity habit)",
  "theme_vi": "Tên chủ đề tiếng Việt",
  "prompt_question": "Câu hỏi gợi mở chính bằng tiếng Anh (VD: Describe a small habit that significantly improved your daily life...)",
  "guiding_questions": [
    "Câu hỏi phụ 1 để học viên dễ triển khai ý...",
    "Câu hỏi phụ 2...",
    "Câu hỏi phụ 3..."
  ],
  "suggested_vocabulary": [
    { "word": "habitual", "meaning": "thuộc về thói quen", "example": "It became a habitual action." },
    { "word": "consistency", "meaning": "sự kiên trì, nhất quán", "example": "Consistency is key." }
  ],
  "min_words": 50,
  "max_words": 200
}`;

    const userPrompt = `Hãy tạo một chủ đề viết nhật ký tiếng Anh sáng tạo cho ngày hôm nay: ${new Date().toDateString()}`;
    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    return (
      completion.json || {
        theme: 'Reflect on a Small Achievement Today',
        theme_vi: 'Chia sẻ về một thành tựu nhỏ trong ngày hôm nay',
        prompt_question: 'What is one thing you accomplished today that you are proud of?',
        guiding_questions: [
          'What did you do?',
          'Why was it meaningful to you?',
          'How did you feel afterwards?',
        ],
        suggested_vocabulary: [
          { word: 'accomplish', meaning: 'hoàn thành', example: 'I managed to accomplish my task.' },
        ],
        min_words: 50,
        max_words: 200,
      }
    );
  }

  async generateQuizForTeacher(dto: TeacherGenerateQuizDto, userId: string) {
    const { question_count, cefr_level, content_or_topic } = dto;
    const questionCount = question_count || 5;
    const systemPrompt = `Bạn là chuyên gia biên soạn đề thi tiếng Anh TOEIC chuyên nghiệp dành cho giảng viên.
Nhiệm vụ của bạn là đọc đoạn văn hoặc chủ đề do giáo viên cung cấp, và tự động tạo ${questionCount} câu hỏi trắc nghiệm chất lượng cao kèm 4 đáp án (A, B, C, D), chỉ rõ đáp án đúng và giải thích chi tiết.
Trả về định dạng JSON thuần túy:
{
  "passage_summary": "Tóm tắt ngắn gọn nội dung bài đọc...",
  "target_cefr": "${cefr_level || 'B1-B2'}",
  "questions": [
    {
      "question_number": 1,
      "question_text": "Nội dung câu hỏi...",
      "options": {
        "A": "Lựa chọn A",
        "B": "Lựa chọn B",
        "C": "Lựa chọn C",
        "D": "Lựa chọn D"
      },
      "correct_answer": "A",
      "explanation": "Giải thích chi tiết tại sao A đúng và các đáp án khác sai..."
    }
  ]
}`;

    const userPrompt = `Hãy tạo ${questionCount} câu hỏi trắc nghiệm từ nội dung sau:\n${content_or_topic}`;
    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    return (
      completion.json || {
        passage_summary: 'Đoạn văn được cung cấp bởi giáo viên.',
        target_cefr: cefr_level || 'B1',
        questions: [],
        raw_output: completion.text,
      }
    );
  }
}

