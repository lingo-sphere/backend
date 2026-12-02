// DTO xác thực dữ liệu đánh giá hữu ích (LIKE/DISLIKE) cho câu hỏi thường gặp FAQ.
import { IsEnum } from 'class-validator';
import { FaqVoteType } from '@apps/user-service/src/schemas/support-faq-vote.schema';

export class VoteSupportFaqDto {
  @IsEnum(FaqVoteType)
  vote_type: FaqVoteType;
}
