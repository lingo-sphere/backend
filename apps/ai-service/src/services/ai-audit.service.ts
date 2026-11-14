import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AiPremiumAccessLog, AiPremiumAccessLogDocument } from '../schemas/ai-user-quota.schema';
import { aiAuditQuery } from './ai-audit-query';

@Injectable()
export class AiAuditService {
  constructor(@InjectModel(AiPremiumAccessLog.name) private readonly logs: Model<AiPremiumAccessLogDocument>) {}

  async list(query: Record<string, string>) {
    const { match, page, pageSize } = aiAuditQuery(query);
    const [result] = await this.logs.aggregate([
      { $match: match },
      { $sort: { created_at: -1, _id: -1 } },
      { $facet: {
        items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize },
          // Never expose submissions, prompts or provider response bodies.
          { $project: { user_id: 1, created_at: 1, feature_type: 1, source_service: 1, source_id: 1,
            access_granted: 1, denial_reason: 1, plan_type: 1, audit_version: 1, quota_deducted: 1,
            quota_before: 1, quota_limit: 1, quota_remaining: 1, quota_unlimited: 1, quota_period: 1, exercise_context: 1, execution: 1 } }],
        summary: [{ $group: { _id: null, total: { $sum: 1 },
          denied: { $sum: { $cond: [{ $eq: ['$access_granted', false] }, 1, 0] } },
          quota_deducted: { $sum: { $ifNull: ['$quota_deducted', 0] } },
          unknown_quota: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$quota_deducted', null] }, null] }, 1, 0] } },
          input_tokens: { $sum: '$execution.input_tokens' }, output_tokens: { $sum: '$execution.output_tokens' },
        } }],
      } },
    ]);
    const summary = result?.summary?.[0] || { total: 0, denied: 0, quota_deducted: 0, unknown_quota: 0, input_tokens: 0, output_tokens: 0 };
    delete summary._id;
    return { items: result?.items || [], summary, page, page_size: pageSize, total: summary.total, timezone: 'Asia/Ho_Chi_Minh', generated_at: new Date().toISOString() };
  }
}
