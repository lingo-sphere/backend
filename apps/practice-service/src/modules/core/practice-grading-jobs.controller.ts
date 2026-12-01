import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IUser, JwtAuthGuard, User } from '@libs/common/src';
import { PracticeGradingJobsService } from './services/practice-grading-jobs.service';
@UseGuards(JwtAuthGuard)
@Controller('practice/grading-jobs')
export class PracticeGradingJobsController {
  constructor(private readonly jobs: PracticeGradingJobsService) {}
  @Get(':skill') list(@Param('skill') skill: string, @User() actor: IUser) {
    return this.jobs.list(skill, actor.user_id);
  }
  @Post(':skill/:id/retry') retry(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.jobs.retry(skill, id, actor.user_id);
  }
  @Post(':skill/:id/support') support(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @User() actor: IUser,
  ) {
    return this.jobs.requestSupport(skill, id, actor.user_id);
  }
}
