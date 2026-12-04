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
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { independentContext, independentSkillSource } from '@libs/common/src/independent-grading/independent-grading.util';

@UseGuards(JwtAuthGuard)
@Controller('practice')
export class PracticeSubmissionReviewController {
  constructor(private readonly reviews: PracticeSubmissionReviewService, private readonly independent: IndependentGradingService) {}

  @Post('admin/submissions/:skill/:id/independent/:action')
  async independentAssessment(@Param('skill') skill: string, @Param('id') id: string,
    @Param('action') action: string, @User() actor: IUser, @Body() dto: any) {
    if (!['ADMIN', 'INSTRUCTOR'].includes(actor.role) || !['open', 'submit', 'exposure', 'preview', 'comparison', 'release', 'decline'].includes(action)) throw new ForbiddenException();
    const row = await this.reviews.independentDetail(skill, id, actor);
    const key = row.teacher_consensus_summary?.source_key || `PRACTICE:${skill}:${id}`;
    const evidence = independentSkillSource(row);
    const context = independentContext(row, row.record_type === 'GRADING_REQUEST' ? 'PRACTICE_REQUEST' : 'PRACTICE_RESULT', id);
    if (action === 'preview') { await this.independent.assertCanGrade(key, actor.user_id); return this.independent.preview(evidence, row.task_snapshot, dto); }
    if (action === 'open') return this.independent.open(key, actor.user_id, evidence, context, actor.name || actor.email || actor.user_id, dto?.view_only === true);
    if (action === 'comparison') return { ...await this.independent.comparison(key, actor.user_id, context), official_score: row.overall_score ?? null };
    if (action === 'release' || action === 'decline') return this.independent.release(key, actor.user_id, action === 'decline', dto?.lease_token);
    if (action === 'exposure') return this.independent.noteExposure(key, actor.user_id);
    return this.independent.submit(key, actor.user_id, evidence, row.task_snapshot, dto, context);
  }

  @Get('admin/independent-queue')
  independentQueue(@User() actor: IUser) { return this.reviews.independentQueue(actor); }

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
