// Dịch vụ AI chấm điểm bài làm, giải thích câu sai và sinh đề luyện tập theo chủ điểm.

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiEvaluationResult,
  AiEvaluationResultDocument,
  AiEvaluationStatus,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';
import { AiPrompt, AiPromptDocument } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiUsageLog, AiUsageLogDocument } from '@apps/ai-service/src/schemas/ai-usage.schema';
import { EvaluateSubmissionDto, ExplainTestErrorsDto, TeacherGenerateQuizDto, GenerateTopicQuestionsDto, DiagnoseWeaknessesDto } from '@apps/ai-service/src/dto/ai-evaluation.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
import { AiCacheType } from '@apps/ai-service/src/schemas/ai-cache.schema';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AiEvaluationService {
  constructor(
    @InjectModel(AiEvaluationResult.name) private readonly evaluationModel: Model<AiEvaluationResultDocument>,
    @InjectModel(AiPrompt.name) private readonly promptModel: Model<AiPromptDocument>,
    @InjectModel(AiUsageLog.name) private readonly usageLogModel: Model<AiUsageLogDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly aiCacheService: AiCacheService,
  ) { }

  async evaluateSubmission(dto: EvaluateSubmissionDto, userId: string) {
    const { source_service, source_type, source_id, evaluation_type, input_data } = dto;
    const { task_prompt, student_submission, target_band } = input_data;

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

    const isSpeaking = evaluation_type === 'SPEAKING' || evaluation_type === 'PRONUNCIATION';
    const systemPrompt = `Bạn là chuyên gia khảo thí Tiếng Anh TOEIC Speaking & Writing hàng đầu của LingoSphere Academy.
Nhiệm vụ của bạn là SO SÁNH VÀ ĐỐI CHIẾU TRỰC TIẾP bài làm của học viên với ĐỀ BÀI YÊU CẦU để chấm điểm chính xác, khách quan theo tiêu chuẩn quốc tế ETS TOEIC, và trả về kết quả định dạng JSON thuần túy (không thêm văn bản ngoài markdown json block).

QUY TẮC CHẤM ĐIỂM NGHIÊM NGẶT:
1. SO SÁNH TRỰC TIẾP VỚI ĐỀ BÀI (Task Relevance & Content Coverage):
   - Đối với bài Nói (Read a text aloud / Repeat sentence / Describe an image / Express an opinion), hãy so sánh từng từ trong bài nói của học sinh (Whisper transcript) với đoạn văn mẫu hoặc yêu cầu của Đề bài.
   - Nếu học sinh chỉ nói một vài từ ngắn (ví dụ chỉ nói "Hello", "Hi", "Yes", "OK" hoặc các từ lạc đề không khớp với đoạn văn bản của đề bài), điểm task_achievement, pronunciation và overall_score PHẢI BỊ ĐÁNH GIÁ RẤT THẤP (dưới 20/100). Trong detailed_feedback phải chỉ rõ: học viên chưa đọc nội dung đoạn văn theo yêu cầu của đề bài.
   - Nếu học sinh đọc thiếu từ, bỏ sót cụm từ hoặc phát âm sai từ, tính điểm theo tỷ lệ phần trăm từ đọc đúng so với đề bài.
2. TIÊU CHÍ CHẤM ĐIỂM (Thang 0 - 100):
   - criteria_scores:
     + task_achievement: Mức độ bám sát và hoàn thành nội dung đề bài (0 - 100)
     + pronunciation: Độ chuẩn xác phát âm các từ trong đề bài (0 - 100) — chỉ dùng cho SPEAKING
     + fluency: Độ trôi chảy, ngữ điệu, tốc độ nói (0 - 100) — chỉ dùng cho SPEAKING
     + lexical_resource: Từ vựng sử dụng (0 - 100)
     + grammatical_accuracy: Ngữ pháp (0 - 100)
     + coherence: Tính mạch lạc, liên kết ý, sử dụng từ nối (0 - 100) — chỉ dùng cho WRITING
     + naturalness: Độ tự nhiên của diễn đạt, ngữ điệu tự nhiên (0 - 100)
     + register: Phong cách ngôn ngữ phù hợp với ngữ cảnh (0 - 100) — chỉ dùng cho WRITING
   - overall_score: Điểm tổng hợp chính xác phản ánh chất lượng bài làm (0 - 100).

Cấu trúc JSON đầu ra bắt buộc:
{
  "overall_score": 85,
  "estimated_band": "TOEIC Speaking Level 6 (130-150)",
  "criteria_scores": {
    "task_achievement": 85,
    "pronunciation": 80,
    "fluency": 85,
    "lexical_resource": 85,
    "grammatical_accuracy": 90,
    "coherence": 82,
    "naturalness": 78,
    "register": 80
  },
  "strengths": ["Điểm mạnh cụ thể so với đề bài"],
  "weaknesses": ["Các từ đọc sai hoặc đọc sót so với đề bài"],
  "grammar_errors": [
    {
      "original": "He go to school yesterday",
      "corrected": "He went to school yesterday",
      "category": "TENSE",
      "explanation": "Cần chia động từ ở thì quá khứ đơn vì có trạng từ yesterday"
    }
  ],
  "phoneme_errors": [],
  "stress_errors": [],
  "mispronounced_words": [],
  "covered_ideas": ["Mô tả người phụ nữ đang ngồi làm việc"],
  "missing_ideas": ["Chưa nhắc đến quang cảnh văn phòng phía sau"],
  "vietnamese_english_translatisms": [
    {
      "phrase": "open the light",
      "natural_alternative": "turn on the light"
    }
  ],
  "cefr_distribution": {
    "A1_A2_percent": 70,
    "B1_B2_percent": 25,
    "C1_C2_percent": 5
  },
  "hesitation_filler_words": ["um", "uh"],
  "actionable_tips": ["Luyện nói câu dài hơn bằng cách dùng liên từ nối 'because' hoặc 'although'."],
  "improved_version": "Đoạn văn mẫu diễn đạt chuẩn tự nhiên...",
  "detailed_feedback": "Lời nhận xét sư phạm súc tích (1 Điểm mạnh, 1-2 Điểm ưu tiên cần sửa, 1 Gợi ý hành động tiếp theo)..."
};

LƯU Ý QUAN TRỌNG VỀ ÂM HỌC (ACOUSTIC INTEGRITY):
- Bạn KHÔNG được tự suy diễn lỗi âm vị cụ thể (phoneme_errors) hay trọng âm (stress_errors) chỉ từ chuỗi văn bản transcript của Whisper vì không có dữ liệu sóng âm thực tế. Hãy luôn để 'phoneme_errors': [] và 'stress_errors': [].
- Tập trung đánh giá chuẩn xác: mức độ hoàn thành đề bài (task_achievement), sự phong phú từ vựng (lexical_resource), độ chính xác ngữ pháp (grammatical_accuracy), tính liên kết (coherence) và độ tự nhiên (naturalness).`;

    const studentContent = student_submission;
    const userPrompt = `Đánh giá và so sánh bài làm của học sinh đối chiếu với đề bài:
- Thể loại: ${evaluation_type}
- Đề bài yêu cầu (Reference Prompt / Required Text):
${task_prompt}
- Bài làm thực tế của học sinh (Student Submission / Transcript):
"${studentContent}"
- Nội dung nhận diện âm thanh (Audio Transcription):
"${input_data.audio_transcription || studentContent}"
- Mục tiêu điểm: ${target_band || 'TOEIC'}`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    const outputData = completion.json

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
    const systemPrompt = `Bạn là trợ lý Gia sư AI sư phạm tiếng Anh cao cấp của LingoSphere.
Nhiệm vụ của bạn là phân tích sâu từng câu hỏi trắc nghiệm mà học viên làm sai trong bài kiểm tra.
Với mỗi câu hỏi sai, bạn PHẢI:
1. "why_wrong": Giải thích cặn kẽ tại sao đáp án học viên chọn lại sai (phân tích sự nhầm lẫn về từ loại, thì của động từ, cấu trúc câu, nghĩa của từ hoặc phát âm).
2. "why_correct": Giải thích tại sao đáp án đúng lại chính xác nhất kèm quy tắc ngữ pháp hoặc ngữ cảnh dịch nghĩa.
3. "recommended_topic": Nêu rõ chủ điểm kiến thức cụ thể mà học viên NÊN CHÚ TRỌNG HỌC THÊM (ví dụ: "Cấu trúc câu điều kiện loại 3", "Mệnh đề quan hệ rút gọn", "Từ vựng chuyên ngành Nhân sự TOEIC", "Phân biệt V-ing và To-V", v.v.).
4. "study_focus": Lời khuyên cụ thể cho câu hỏi này: Nên ôn lại bài học nào, mẹo ghi nhớ để không bị lặp lại lỗi sai.
5. "overall_advice": Đưa ra nhận xét tổng thể: Bạn nên chú trọng học thêm những chủ điểm kiến thức nào trước khi làm lại bài thử thách.

Trả về định dạng JSON thuần túy theo cấu trúc:
{
  "summary": "Lời nhận xét ngắn gọn tổng quan về các lỗi học viên đã mắc...",
  "overall_advice": "Lời khuyên tổng thể: Bạn nên chú trọng học thêm các phần...",
  "explanations": [
    {
      "question_number": 1,
      "question_text": "...",
      "user_selected": "...",
      "correct_answer": "...",
      "why_wrong": "Giải thích vì sao đáp án bạn chọn lại sai...",
      "why_correct": "Giải thích tại sao đáp án đúng lại chính xác...",
      "trap_identified": "Bẫy đề bài hay gặp...",
      "recommended_topic": "Chủ đề kiến thức cụ thể cần chú trọng học thêm...",
      "study_focus": "Mẹo học và phần cần ôn kỹ..."
    }
  ]
}`;

    const userPrompt = `Hãy phân tích chi tiết các câu hỏi trắc nghiệm bị sai trong bài kiểm tra "${test_title}" (Loại: ${test_type}):\n${JSON.stringify(wrong_questions, null, 2)}`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);
    return (
      completion.json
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
      completion.json
    );
  }

  async generateQuizForTeacher(dto: TeacherGenerateQuizDto, userId: string) {
    const { question_count, cefr_level, content_or_topic } = dto;
    const questionCount = question_count;
    const systemPrompt = `Bạn là chuyên gia biên soạn đề thi tiếng Anh TOEIC chuyên nghiệp dành cho giảng viên.
Nhiệm vụ của bạn là đọc đoạn văn hoặc chủ đề do giáo viên cung cấp, và tự động tạo ${questionCount} câu hỏi trắc nghiệm chất lượng cao kèm 4 đáp án (A, B, C, D), chỉ rõ đáp án đúng và giải thích chi tiết.
Trả về định dạng JSON thuần túy:
{
  "passage_summary": "Tóm tắt ngắn gọn nội dung bài đọc...",
  "target_cefr": "${cefr_level}",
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
      completion.json
    );
  }

  async generateTopicQuestions(dto: GenerateTopicQuestionsDto, userId: string) {
    const topic = dto.topic || 'General Grammar';
    const count = Math.min(15, Math.max(3, Number(dto.count) || 5));
    const difficulty = dto.difficulty || 'INTERMEDIATE';

    const systemPrompt = `Bạn là chuyên gia khảo thí và biên soạn câu hỏi trắc nghiệm tiếng Anh chuyên nghiệp.
Nhiệm vụ của bạn là tạo chính xác ${count} câu hỏi trắc nghiệm ngữ pháp/từ vựng xoay quanh chủ điểm: "${topic}".
Độ khó: ${difficulty}.
Trả về định dạng JSON thuần túy (không bọc trong markdown code block, không thêm văn bản giải thích ngoài JSON):
{
  "topic": "${topic}",
  "difficulty": "${difficulty}",
  "total_generated": ${count},
  "questions": [
    {
      "question_number": 1,
      "question_text": "Nội dung câu hỏi bằng tiếng Anh...",
      "question_text_vi": "Bản dịch nghĩa câu hỏi sang tiếng Việt...",
      "options": [
        "Lựa chọn A",
        "Lựa chọn B",
        "Lựa chọn C",
        "Lựa chọn D"
      ],
      "correct_answer": "Lựa chọn đúng (phải trùng khớp chính xác với 1 trong 4 lựa chọn trên)",
      "explanation": "Lời giải thích ngữ pháp chi tiết bằng tiếng Việt..."
    }
  ]
}`;

    const userPrompt = `Hãy biên soạn bộ đề gồm ${count} câu trắc nghiệm thực hành chuyên sâu về chủ đề: "${topic}".`;
    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);

    return completion.json;
  }

  async diagnoseUserWeaknesses(dto: DiagnoseWeaknessesDto, userId: string) {
    const { weaknesses, blind_spots_count = 0 } = dto;
    if (!weaknesses || weaknesses.length === 0) {
      return {
        status_badge: '🟢 Kiểm soát tốt',
        headline: 'Chưa phát hiện điểm yếu nghiêm trọng nào trong các lần làm bài gần đây.',
        total_critical_count: 0,
        other_mistakes_count: 0,
        diagnosed_weaknesses: [],
        next_morning_plan: [
          {
            step: 1,
            duration: '5 phút',
            title: 'Duy trì phản xạ từ vựng',
            action_text: 'Vào ôn 10 thẻ từ vựng SRS',
            action_url: '/vocabulary/notebook',
          },
          {
            step: 2,
            duration: '10 phút',
            title: 'Luyện 1 bài đọc hoặc nghe mới',
            action_text: 'Chọn bài đọc ngẫu nhiên',
            action_url: '/reading',
          },
        ],
      };
    }

    const systemPrompt = `Bạn là Chuyên gia Khảo thí và Cố vấn Sư phạm AI hàng đầu của nền tảng LingoSphere.
Nhiệm vụ của bạn là CHẨN ĐOÁN CHUYÊN SÂU & CÁ NHÂN HÓA các điểm yếu cốt lõi của học viên dựa trên các câu hỏi và lỗi sai thực tế họ đã mắc phải qua các kỹ năng (Grammar, Listening, Reading, Writing, Speaking).

Với MỖI ĐIỂM YẾU trong danh sách, bạn PHẢI phân tích kỹ mẫu câu sai thực tế (sample_mistakes) để suy luận:
1. "root_cause": Nguyên nhân cốt lõi cá nhân hóa - học viên nhầm lẫn cấu trúc/thì nào, hiểu sai nghĩa từ vựng trong ngữ cảnh nào, hoặc bị phản xạ dịch word-by-word ra sao. Hãy viết súc tích, mang tính giáo dục cao (khoảng 1-2 câu).
2. "exam_trap": Bẫy đề thi cần đề phòng trong các bài thi TOEIC/IELTS (ví dụ: bẫy từ hạn định, đảo ngữ, đại từ quan hệ rút gọn, các từ đồng âm/gần nghĩa, v.v.).
3. "context_hint": Bối cảnh đề thi hoặc ngữ cảnh giao tiếp thực tế hay gặp điểm yếu này (ví dụ: "Part 5 (Thư tín thương mại)", "Part 7 (Email đàm phán)", "Part 3 (Hội thoại công sở)").
4. "next_morning_step": Hành động cụ thể 3-5 phút học viên nên làm sáng mai để khắc phục dứt điểm.

Đồng thời, bạn tổng hợp một "ai_daily_summary" gồm:
- "status_badge": Nhãn trạng thái (ví dụ: "🔴 Cần can thiệp gấp", "🟡 Cần củng cố trọng tâm", "🟢 Tiến bộ đều").
- "headline": Nhận định tổng quan sắc bén về tình trạng học tập hiện tại.
- "next_morning_plan": Kế hoạch hành động 2-3 bước nhỏ (tổng thời gian 10-15 phút) vào sáng mai cho học viên. Mỗi bước gồm: step (số), duration (phút), title (tiêu đề ngắn), action_text (hành động cụ thể), action_url (đường dẫn tương ứng: /grammar, /reading, /listening, /vocabulary/notebook, /practice/mistakes).

Định dạng trả về JSON THUẦN TÚY (không bọc trong markdown code block, không thêm văn bản ngoài JSON):
{
  "status_badge": "🔴 Cần củng cố trọng tâm",
  "headline": "...",
  "diagnosed_weaknesses": [
    {
      "topic_name": "Tên chủ đề",
      "skill": "grammar | reading | listening | writing | speaking",
      "root_cause": "...",
      "exam_trap": "...",
      "context_hint": "...",
      "next_morning_step": "..."
    }
  ],
  "next_morning_plan": [
    {
      "step": 1,
      "duration": "4 phút",
      "title": "...",
      "action_text": "...",
      "action_url": "/grammar"
    }
  ]
}`;

    const userPrompt = `Hãy chẩn đoán chi tiết các điểm yếu sau của học viên (User ID: ${userId}, Blind spots: ${blind_spots_count}):
${JSON.stringify(weaknesses, null, 2)}`;

    try {
      const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);
      if (completion && completion.json) {
        return completion.json;
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      // Fallback nếu AI lỗi
      return {
        status_badge: '🟡 Cần củng cố',
        headline: `Phát hiện ${weaknesses.length} điểm yếu cần ưu tiên cải thiện trong các bài làm gần đây.`,
        error: errMsg,
        diagnosed_weaknesses: [],
        next_morning_plan: [
          {
            step: 1,
            duration: '5 phút',
            title: 'Ôn tập câu sai',
            action_text: 'Vào sổ tay làm lại các câu chưa chính xác',
            action_url: '/practice/mistakes',
          },
        ],
      };
    }
  }
}

