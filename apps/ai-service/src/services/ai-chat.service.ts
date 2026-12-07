// DTO giao tiếp với trợ lý học tập AI thông minh
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AiChatSession,
  AiChatSessionDocument,
  AiChatSessionStatus,
} from '@apps/ai-service/src/schemas/ai-chat-session.schema';
import {
  AiChatMessage,
  AiChatMessageDocument,
  AiChatMessageType,
  AiChatSenderType,
} from '@apps/ai-service/src/schemas/ai-chat-message.schema';
import {
  UserConversationContext,
  UserConversationContextDocument,
} from '@apps/ai-service/src/schemas/user-conversation-context.schema';
import { CreateChatSessionDto, SendChatMessageDto } from '@apps/ai-service/src/dto/ai-chat.dto';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiLearningProfileService } from '@apps/ai-service/src/services/ai-learning-profile.service';

@Injectable()
export class AiChatService {
  constructor(
    @InjectModel(AiChatSession.name) private readonly sessionModel: Model<AiChatSessionDocument>,
    @InjectModel(AiChatMessage.name) private readonly messageModel: Model<AiChatMessageDocument>,
    @InjectModel(UserConversationContext.name) private readonly contextModel: Model<UserConversationContextDocument>,
    private readonly aiEngineService: AiEngineService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly aiLearningProfileService: AiLearningProfileService,
  ) {}

  async createSession(dto: CreateChatSessionDto, userId: string) {
    const { title, session_type, context } = dto;
    const quota = await this.aiQuotaService.getOrCreateUserQuota(userId);

    const session = await this.sessionModel.create({
      user_id: userId,
      is_premium_at_time: quota.is_premium,
      plan_type_at_time: quota.plan_type,
      title: title,
      session_type,
      context: context,
      status: AiChatSessionStatus.ACTIVE,
    });

    await this.contextModel.create({
      user_id: userId,
      session_id: session._id.toString(),
      conversation_type: session_type,
      topic_context: context,
    });

    const welcomeMsg = await this.messageModel.create({
      session_id: session._id.toString(),
      user_id: userId,
      is_premium_at_time: quota.is_premium,
      plan_type_at_time: quota.plan_type,
      sender_type: AiChatSenderType.AI,
      message: 'Xin chào! Tôi là Gia sư AI LingoSphere. Tôi có thể giúp bạn luyện thi TOEIC, giải đáp ngữ pháp hoặc thực hành từ vựng hôm nay như thế nào?',
      message_type: AiChatMessageType.TEXT,
    });

    session.total_messages = 1;
    await session.save();

    return { session, first_message: welcomeMsg };
  }

  async sendMessage(dto: SendChatMessageDto, userId: string) {
    const { session_id, message, message_type } = dto;
    const session = await this.sessionModel.findOne({ _id: session_id, user_id: userId });
    if (!session) {
      throw new NotFoundException(`Không tìm thấy phiên trò chuyện cho ID: ${session_id}`);
    }

    const quota = await this.aiQuotaService.checkAndDeductQuota(
      userId,
      session.session_type === 'TUTOR' ? 'TUTOR' : 'CHAT',
      0.0015,
      'CHAT',
      session_id,
    );

    const userMsg = await this.messageModel.create({
      session_id: session._id.toString(),
      user_id: userId,
      is_premium_at_time: quota.isPremium,
      plan_type_at_time: quota.planType,
      sender_type: AiChatSenderType.USER,
      message,
      message_type,
    });

    const recentMsgs = await this.messageModel
      .find({ session_id: session._id.toString() })
      .sort({ created_at: -1 })
      .limit(6)
      .exec();

    const chatHistory = recentMsgs
      .reverse()
      .map((m) => ({
        role: m.sender_type === AiChatSenderType.USER ? ('user' as const) : ('assistant' as const),
        content: m.message,
      }));

    let learnerContext = '';
    try {
      learnerContext = await this.aiLearningProfileService.buildTutorContextPrompt(userId);
    } catch {
      learnerContext = '';
    }

    const systemPrompt = `Bạn là Gia sư Tiếng Anh cá nhân (AI Tutor) tận tâm của LingoSphere.
Phong cách giảng dạy: Thân thiện, giải thích cặn kẽ, điều chỉnh độ khó và ví dụ TOEIC phù hợp với trình độ hiện tại của học viên, chỉ ra lỗi sai và khuyến khích học viên.${
      learnerContext
        ? `\n\nHỒ SƠ HỌC TẬP THỰC TẾ CỦA HỌC VIÊN NÀY (chỉ dùng để cá nhân hóa giải thích và gợi ý luyện tập, không bịa thêm dữ liệu):\n${learnerContext}`
        : ''
    }`;

    const fullMessages = [
      { role: 'system' as const, content: systemPrompt },
      ...chatHistory,
    ];

    const completion = await this.aiEngineService.generateChatResponse(fullMessages);

    await this.aiQuotaService.recordExecution(quota.accessLogId, completion);
    const aiMsg = await this.messageModel.create({
      session_id: session._id.toString(),
      user_id: userId,
      is_premium_at_time: quota.isPremium,
      plan_type_at_time: quota.planType,
      sender_type: AiChatSenderType.AI,
      message: completion.text,
      message_type: AiChatMessageType.TEXT,
      ai_metadata: {
        model: completion.model,
        tokens_used: completion.tokens_used,
        processing_time_ms: completion.processing_time_ms,
      },
    });

    session.total_messages += 2;
    session.total_tokens += completion.tokens_used;
    session.total_cost_usd += completion.cost_usd;
    session.last_message_at = new Date();
    await session.save();

    return { user_message: userMsg, ai_response: aiMsg };
  }

  async getMySessions(userId: string) {
    return this.sessionModel.find({ user_id: userId }).sort({ last_message_at: -1, created_at: -1 }).limit(20).exec();
  }

  async getSessionMessages(sessionId: string, userId: string) {
    const session = await this.sessionModel.findOne({ _id: sessionId, user_id: userId });
    if (!session) {
      throw new NotFoundException(`Không tìm thấy phiên chat: ${sessionId}`);
    }

    const messages = await this.messageModel.find({ session_id: sessionId }).sort({ created_at: 1 }).exec();
    return { session, messages };
  }
}
