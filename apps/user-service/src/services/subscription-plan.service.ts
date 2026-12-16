/**
 * @file subscription-plan.service.ts
 * @description Service quản lý các gói cước dịch vụ và khởi tạo dữ liệu gói cước mặc định
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { CreateSubscriptionPlanDto, UpdateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';

@Injectable()
export class SubscriptionPlanService {
  private readonly logger = new Logger(SubscriptionPlanService.name);

  constructor(
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
  ) {}

  async seedDefaultPlans(): Promise<void> {
    const plans = [
      {
        name_en: 'Free',
        name_vi: 'Miễn Phí',
        slug: 'free',
        plan_type: 'FREE',
        tier: 0,
        price: 0,
        original_price: 0,
        discount: '',
        duration_days: 36500,
        billing_cycle: 'MONTHLY',
        price_monthly: 0,
        price_yearly: 0,
        ai_evaluation_quota_monthly: 15,
        ai_translation_quota_monthly: 5,
        ai_chat_quota_monthly: 30,
        is_premium: false,
        features: [
          'Luyện Listening, Reading, Grammar, IPA (tối đa 5 lượt / kỹ năng / ngày)',
          'Giải thích lỗi Reading/Test AI (đi theo 5 lượt Reading / ngày)',
          'Tối đa 5 câu hỏi Gia sư AI / ngày (1k context)',
          'Tối đa 5 lượt Dịch thuật AI / ngày (1k context)',
          'Chấm Luyện nói & Luyện viết AI (tối đa 5 lượt / kỹ năng / ngày)',
          'Chấm bài Khóa học đã mua & Đề thi không giới hạn',
          'Chẩn đoán điểm yếu AI trên Dashboard (3 lượt / ngày)',
        ],
        has_full_toeic_access: false,
        has_full_grammar_access: false,
        is_active: true,
      },
      {
        name_en: 'VIP 1 Month',
        name_vi: 'Gói VIP 1 Tháng',
        slug: 'vip-1-month',
        plan_type: 'PREMIUM',
        tier: 1,
        price: 79000,
        original_price: 79000,
        discount: '',
        duration_days: 30,
        billing_cycle: 'MONTHLY',
        price_monthly: 79000,
        is_premium: true,
        features: [
          'Mở khóa toàn bộ bài giảng TOEIC',
          'Gia sư AI không giới hạn câu hỏi',
          'Dịch thuật AI không giới hạn',
          'Luyện thi & chấm điểm tự động',
          'Hỗ trợ giải thích ngữ cảnh chi tiết',
        ],
        is_active: true,
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        has_priority_support: true,
        has_ad_free: true,
      },
      {
        name_en: 'VIP 3 Months',
        name_vi: 'Gói VIP 3 Tháng',
        slug: 'vip-3-month',
        plan_type: 'PREMIUM',
        tier: 2,
        price: 169000,
        original_price: 237000,
        discount: '-29%',
        duration_days: 90,
        billing_cycle: 'QUARTERLY',
        price_monthly: 56333,
        price_quarterly: 169000,
        is_premium: true,
        features: [
          'Tất cả quyền lợi Gói 1 Tháng',
          'Tiết kiệm 29% chi phí',
          'Lộ trình luyện thi 3 tháng cấp tốc',
          'Theo dõi tiến độ học tập thông minh',
          'Hỗ trợ kỹ thuật ưu tiên 24/7',
        ],
        is_active: true,
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        has_priority_support: true,
        has_ad_free: true,
      },
      {
        name_en: 'VIP 1 Year',
        name_vi: 'Gói VIP 1 Năm',
        slug: 'vip-1-year',
        plan_type: 'PREMIUM',
        tier: 3,
        price: 499000,
        original_price: 948000,
        discount: '-47%',
        duration_days: 365,
        billing_cycle: 'YEARLY',
        price_monthly: 41583,
        price_yearly: 499000,
        is_premium: true,
        is_popular: true,
        features: [
          'Tất cả đặc quyền VIP cao cấp',
          'Tiết kiệm 47% chi phí (~41k/tháng)',
          'Cam kết tiến bộ vượt bậc TOEIC',
          'Đầy đủ kho đề thi & Flashcard',
          'Mô hình gia sư AI siêu tốc',
        ],
        is_active: true,
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        has_priority_support: true,
        has_ad_free: true,
      },
      {
        name_en: 'VIP Lifetime',
        name_vi: 'Gói VIP Trọn Đời',
        slug: 'vip-lifetime',
        plan_type: 'PREMIUM',
        tier: 4,
        price: 1849000,
        original_price: 2641429,
        discount: '-30%',
        duration_days: 36500,
        billing_cycle: 'LIFETIME',
        price_lifetime: 1849000,
        is_premium: true,
        features: [
          'Sở hữu tài khoản VIP vĩnh viễn',
          'Miễn phí cập nhật tính năng mới trọn đời',
          'Không phát sinh chi phí duy trì',
          'Đặc quyền hỗ trợ VIP 1-1',
          'Quyền truy cập toàn bộ tài liệu độc quyền',
        ],
        is_active: true,
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        has_priority_support: true,
        has_ad_free: true,
      },
    ];

    for (const plan of plans) {
      const existing = await this.planModel.findOne({ slug: plan.slug });
      if (!existing) {
        await this.planModel.create(plan);
      }
    }

    await this.planModel.deleteMany({ slug: 'premium' });
    this.logger.log('Khởi tạo hoặc đồng bộ gói Subscription thành công');
  }

  async createSubscriptionPlan(dto: CreateSubscriptionPlanDto) {
    const {
      name_en,
      name_vi,
      slug,
      plan_type,
      tier,
      price_monthly,
      price_yearly,
      ai_evaluation_quota_monthly,
      ai_evaluation_unlimited,
      ai_translation_quota_monthly,
      ai_translation_unlimited,
      ai_chat_quota_monthly,
      ai_chat_unlimited,
      is_premium,
      has_full_toeic_access,
      has_full_grammar_access,
    } = dto;

    return this.planModel.create({
      name_en,
      name_vi,
      slug,
      plan_type,
      tier: tier !== undefined ? tier : 1,
      price_monthly,
      price_yearly,
      ai_evaluation_quota_monthly: ai_evaluation_quota_monthly !== undefined ? ai_evaluation_quota_monthly : 10,
      ai_evaluation_unlimited,
      ai_translation_quota_monthly: ai_translation_quota_monthly !== undefined ? ai_translation_quota_monthly : 50,
      ai_translation_unlimited,
      ai_chat_quota_monthly: ai_chat_quota_monthly !== undefined ? ai_chat_quota_monthly : 20,
      ai_chat_unlimited,
      is_premium,
      has_full_toeic_access,
      has_full_grammar_access,
      is_active: true,
    });
  }

  async getAllSubscriptionPlans() {
    return this.planModel.find({ is_active: true }).sort({ tier: 1 }).exec();
  }

  async getAdminSubscriptionPlans() {
    return this.planModel.find({}).sort({ tier: 1 }).exec();
  }

  async updateSubscriptionPlan(planId: string, dto: UpdateSubscriptionPlanDto) {
    let plan = null;
    if (planId && planId.match(/^[0-9a-fA-F]{24}$/)) {
      plan = await this.planModel.findById(planId);
    }
    if (!plan) {
      plan = await this.planModel.findOne({ slug: planId });
    }
    if (!plan) {
      throw new NotFoundException(`Không tìm thấy gói dịch vụ với ID: ${planId}`);
    }

    if (dto.name_vi !== undefined) plan.name_vi = dto.name_vi;
    if (dto.name_en !== undefined) plan.name_en = dto.name_en;
    if (dto.name !== undefined && !dto.name_vi) plan.name_vi = dto.name;
    if (dto.price !== undefined) {
      plan.price = Number(dto.price);
      if (plan.billing_cycle === 'MONTHLY') plan.price_monthly = Number(dto.price);
      else if (plan.billing_cycle === 'QUARTERLY') plan.price_quarterly = Number(dto.price);
      else if (plan.billing_cycle === 'YEARLY') plan.price_yearly = Number(dto.price);
      else if (plan.billing_cycle === 'LIFETIME') plan.price_lifetime = Number(dto.price);
    }
    if (dto.original_price !== undefined) plan.original_price = Number(dto.original_price);
    if (plan.original_price && plan.original_price > plan.price) {
      plan.discount = `-${Math.round(((plan.original_price - plan.price) / plan.original_price) * 100)}%`;
    } else if (dto.discount !== undefined) {
      plan.discount = dto.discount;
    } else {
      plan.discount = '';
    }
    if (dto.duration_days !== undefined) plan.duration_days = Number(dto.duration_days);
    if (dto.features !== undefined) plan.features = dto.features;
    if (dto.is_popular !== undefined) plan.is_popular = Boolean(dto.is_popular);
    if (dto.is_active !== undefined) plan.is_active = Boolean(dto.is_active);

    await plan.save();
    return plan;
  }

  async getSubscriptionPlanBySlug(slug: string) {
    const plan = await this.planModel.findOne({ slug });
    if (!plan) throw new NotFoundException(`Không tìm thấy gói dịch vụ ${slug}`);
    return plan;
  }
}
