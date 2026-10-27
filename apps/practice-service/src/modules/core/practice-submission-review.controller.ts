import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IUser, JwtAuthGuard, User } from '@libs/common/src';
import {
  DecidePracticeReviewDto,
  PracticeReviewQueryDto,
  RequestPracticeReviewDto,
} from './dto/practice-review.dto';
import { PracticeSubmissionReviewService } from './services/practice-submission-review.service';

@UseGuards(JwtAuthGuard)
@Controller('practice')
export class PracticeSubmissionReviewController {
  constructor(private readonly reviews: PracticeSubmissionReviewService) {}

  @Get('review-results/:skill/:id')
  own(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.reviews.ownerResult(skill, id, actor.user_id);
  }
  @Post('review-results/:skill/:id/request')
  request(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
    @Body() dto: RequestPracticeReviewDto,
  ) {
    return this.reviews.requestReview(skill, id, actor.user_id, dto.reason);
  }
  @Get('review-results/:skill/:id/submission')
  submission(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.reviews.ownerSubmission(skill, id, actor.user_id);
  }
  @Get('admin/submissions/:skill')
  list(
    @Param('skill') skill: string,
    @User() actor: IUser,
    @Query() query: PracticeReviewQueryDto,
  ) {
    return this.reviews.list(skill, actor, query);
  }
  @Get('admin/submissions/:skill/:id')
  detail(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.reviews.detail(skill, id, actor);
  }
  @Post('admin/submissions/:skill/:id/review')
  review(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
    @Body() dto: DecidePracticeReviewDto,
  ) {
    return this.reviews.decide(skill, id, actor, dto);
  }
  @Post('admin/submission-requests/:skill/:id/retry')
  retry(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.reviews.retry(skill, id, actor);
  }
}
