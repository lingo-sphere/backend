import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiRecommendation,
  AiRecommendationDocument,
  AiRecommendationStatus,
  AiRecommendationType,
} from '@apps/ai-service/src/schemas/ai-recommendation.schema';
import { GenerateRecommendationDto, ActionRecommendationDto } from '@apps/ai-service/src/dto/ai-recommendation.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';

@Injectable()
export class AiRecommendationService {
  private readonly logger = new Logger(AiRecommendationService.name);

  constructor(
    @InjectModel(AiRecommendation.name) private readonly recommendationModel: Model<AiRecommendationDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
  ) {}

  async generateRecommendations(userId: string, dto?: GenerateRecommendationDto) {
    const quota = await this.aiQuotaService.getOrCreateUserQuota(userId);

    const systemPrompt = `Bạn là chuyên gia tư vấn lộ trình học TOEIC LingoSphere.
Dựa vào thông tin điểm mạnh/yếu của học viên, hãy đề xuất 2-3 gợi ý học tập cụ thể, thực tế dưới dạng JSON:
{
  "recommendations": [
    {
      "recommendation_type": "TOEIC",
      "title": "Luyện nghe Part 3: Hội thoại văn phòng",
      "title_vi": "Luyện nghe Part 3: Hội thoại văn phòng",
      "content": "Bạn thường mất điểm ở các câu hỏi suy luận ngữ cảnh văn phòng trong Part 3. Hãy luyện 10 câu hỏi ngắn để nâng phản xạ.",
      "content_vi": "Bạn thường mất điểm ở các câu hỏi suy luận ngữ cảnh văn phòng trong Part 3. Hãy luyện 10 câu hỏi ngắn để nâng phản xạ.",
      "target_content_type": "toeic_part",
      "target_content_id": "part_3",
      "reason_code": "WEAK_AREA",
      "reason_detail": "Tỷ lệ đúng Part 3 hiện tại dưới 60%",
      "priority": 8,
      "estimated_minutes": 15
    }
  ]
}`;

    const userPrompt = `Học viên có thông tin:
- Điểm yếu cần cải thiện: ${dto?.weak_areas?.join(', ') || 'Từ vựng chuyên ngành Nhân sự, Ngữ pháp Mệnh đề quan hệ, TOEIC Part 7'}
- Mục tiêu điểm TOEIC: ${dto?.target_band || '750+'}
- Điểm thi gần nhất: ${dto?.toeic_score || 620}`;

    const completion = await this.aiEngineService.generateCompletion(userPrompt, systemPrompt);
    const recsList = ((completion.json as Record<string, unknown>)?.recommendations as Array<Record<string, unknown>>) || [
      {
        recommendation_type: dto?.recommendation_type || AiRecommendationType.TOEIC,
        title: 'Cải thiện từ vựng TOEIC chủ đề Business & Marketing',
        title_vi: 'Cải thiện từ vựng TOEIC chủ đề Business & Marketing',
        content: 'Học 20 từ vựng cốt lõi thường xuất hiện trong đề thi TOEIC Part 7 để nâng cao tốc độ đọc hiểu.',
        content_vi: 'Học 20 từ vựng cốt lõi thường xuất hiện trong đề thi TOEIC Part 7 để nâng cao tốc độ đọc hiểu.',
        target_content_type: 'topic',
        target_content_id: 'business_marketing',
        reason_code: 'WEAK_AREA',
        reason_detail: 'Cần bổ sung vốn từ vựng đọc hiểu',
        priority: 7,
        estimated_minutes: 20,
      },
    ];


    const savedDocs = [];
    for (const item of recsList) {
      const doc = await this.recommendationModel.create({
        user_id: userId,
        is_premium_at_time: quota.is_premium,
        plan_type_at_time: quota.plan_type,
        recommendation_type: item.recommendation_type || AiRecommendationType.GENERAL,
        title: item.title,
        title_vi: item.title_vi || item.title,
        content: item.content,
        content_vi: item.content_vi || item.content,
        target_content_type: item.target_content_type,
        target_content_id: item.target_content_id,
        reason_code: item.reason_code,
        reason_detail: item.reason_detail,
        priority: item.priority || 5,
        estimated_minutes: item.estimated_minutes || 15,
        ai_confidence: 0.95,
        status: AiRecommendationStatus.PENDING,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Hết hạn sau 7 ngày
      });
      savedDocs.push(doc);
    }

    return savedDocs;
  }

  async getMyRecommendations(userId: string) {
    return this.recommendationModel
      .find({ user_id: userId, status: { $in: [AiRecommendationStatus.PENDING, AiRecommendationStatus.SHOWN] } })
      .sort({ priority: -1, created_at: -1 })
      .limit(10)
      .exec();
  }

  async actionRecommendation(id: string, userId: string, dto: ActionRecommendationDto) {
    const { user_feedback } = dto;
    const doc = await this.recommendationModel.findOne({ _id: id, user_id: userId });
    if (!doc) {
      throw new NotFoundException(`Không tìm thấy gợi ý học tập cho ID: ${id}`);
    }

    doc.user_feedback = user_feedback;
    if (user_feedback === 'COMPLETED') {
      doc.status = AiRecommendationStatus.COMPLETED;
      doc.completed_at = new Date();
    } else if (user_feedback === 'DISMISSED') {
      doc.status = AiRecommendationStatus.DISMISSED;
    } else {
      doc.status = AiRecommendationStatus.SHOWN;
      doc.shown_at = new Date();
    }

    await doc.save();
    return doc;
  }
}
