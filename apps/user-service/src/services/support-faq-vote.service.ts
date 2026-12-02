// Service xử lý lưu trữ và tổng hợp số lượt like/dislike của câu hỏi FAQ hỗ trợ trong MongoDB.
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  FaqVoteType,
  SupportFaqVote,
  SupportFaqVoteModel,
} from '@apps/user-service/src/schemas/support-faq-vote.schema';

export interface SupportFaqVoteSummary {
  faq_id: string;
  like_count: number;
  dislike_count: number;
  user_vote: FaqVoteType | null;
}

interface AggregatedFaqVoteRow {
  _id: string;
  like_count: number;
  dislike_count: number;
}

@Injectable()
export class SupportFaqVoteService {
  constructor(
    @InjectModel(SupportFaqVote.name)
    private readonly faqVoteModel: SupportFaqVoteModel,
  ) {}

  async getFaqVoteSummaries(userId?: string): Promise<SupportFaqVoteSummary[]> {
    const aggregated = await this.faqVoteModel.aggregate<AggregatedFaqVoteRow>([
      {
        $group: {
          _id: '$faq_id',
          like_count: {
            $sum: {
              $cond: [{ $eq: ['$vote_type', FaqVoteType.LIKE] }, 1, 0],
            },
          },
          dislike_count: {
            $sum: {
              $cond: [{ $eq: ['$vote_type', FaqVoteType.DISLIKE] }, 1, 0],
            },
          },
        },
      },
    ]);

    const userVoteMap = new Map<string, FaqVoteType>();
    if (userId && userId.trim()) {
      const userVotes = await this.faqVoteModel
        .find({ user_id: userId.trim() }, { faq_id: 1, vote_type: 1 })
        .lean();
      for (const vote of userVotes) {
        userVoteMap.set(vote.faq_id, vote.vote_type);
      }
    }

    return aggregated.map((row) => ({
      faq_id: row._id,
      like_count: row.like_count,
      dislike_count: row.dislike_count,
      user_vote: userVoteMap.get(row._id) ?? null,
    }));
  }

  async toggleFaqVote(
    userId: string,
    faqId: string,
    voteType: FaqVoteType,
  ): Promise<SupportFaqVoteSummary> {
    const normalizedFaqId = faqId.trim();
    const normalizedUserId = userId.trim();

    if (!normalizedFaqId) {
      throw new BadRequestException('Mã câu hỏi FAQ không hợp lệ');
    }
    if (!normalizedUserId) {
      throw new BadRequestException('Không xác định được người dùng');
    }

    const existing = await this.faqVoteModel.findOne({
      faq_id: normalizedFaqId,
      user_id: normalizedUserId,
    });

    let nextUserVote: FaqVoteType | null = voteType;

    if (existing) {
      if (existing.vote_type === voteType) {
        await this.faqVoteModel.deleteOne({ _id: existing._id });
        nextUserVote = null;
      } else {
        existing.vote_type = voteType;
        await existing.save();
      }
    } else {
      await this.faqVoteModel.create({
        faq_id: normalizedFaqId,
        user_id: normalizedUserId,
        vote_type: voteType,
      });
    }

    const [likeCount, dislikeCount] = await Promise.all([
      this.faqVoteModel.countDocuments({
        faq_id: normalizedFaqId,
        vote_type: FaqVoteType.LIKE,
      }),
      this.faqVoteModel.countDocuments({
        faq_id: normalizedFaqId,
        vote_type: FaqVoteType.DISLIKE,
      }),
    ]);

    return {
      faq_id: normalizedFaqId,
      like_count: likeCount,
      dislike_count: dislikeCount,
      user_vote: nextUserVote,
    };
  }
}
