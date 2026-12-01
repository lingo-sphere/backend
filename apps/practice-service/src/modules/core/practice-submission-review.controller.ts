import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { gradeByTeacher, TeacherGradingInput } from '@libs/common/src/utils/teacher-grading.util';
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

  // Pure preview: no saved results, AI calls or quota deduction. Save always
  // re-evaluates against the server's frozen task rather than this draft.
  @Post('admin/grading-preview')
  preview(@User() actor: IUser, @Body() dto: { skill: string; task: Record<string, any>; teacher_grading: TeacherGradingInput }) {
    if (!['ADMIN', 'INSTRUCTOR'].includes(actor.role)) throw new ForbiddenException();
    return gradeByTeacher(dto.skill, dto.task, dto.teacher_grading);
  }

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
  @Get('admin/work-queue')
  workQueue(@User() actor: IUser) { return this.reviews.workQueue(actor); }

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
  @Post('admin/submissions/:skill/:id/claim')
  claim(@Param('skill') skill: string, @Param('id') id: string, @User() actor: IUser,
    @Body() body: { release?: boolean; expected_revision?: number }) { return this.reviews.claim(skill, id, actor, body); }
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
