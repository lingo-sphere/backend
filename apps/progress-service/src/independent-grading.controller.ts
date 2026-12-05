// Controller quản lý quy trình chấm điểm độc lập cho bài kiểm tra kỹ năng và phiên thi khóa học.

import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { IUser, JwtAuthGuard, User, isStaffRole } from '@libs/common/src';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { independentContext, independentSessionSource, independentSkillSource } from '@libs/common/src/independent-grading/independent-grading.util';
import { SkillSubmissionService } from './services/skill-submission.service';
import { CourseTestSession } from './schemas/course-test-session.schema';
import { UserSkillSubmission } from './schemas/user-skill-submission.schema';

@UseGuards(JwtAuthGuard)
@Controller('progress/teacher/independent')
export class CourseIndependentGradingController {
  constructor(private readonly submissions: SkillSubmissionService, private readonly independent: IndependentGradingService,
    @InjectModel(CourseTestSession.name) private readonly sessions: Model<any>,
    @InjectModel(UserSkillSubmission.name) private readonly skills: Model<any>) {}

  private assert(actor: IUser, action: string) {
    if (!isStaffRole(actor?.role) || !['open', 'submit', 'exposure', 'preview', 'comparison', 'release', 'decline', 'legacy'].includes(action)) throw new ForbiddenException();
  }

  @Get('courses/:courseId/queue')
  queue(@Param('courseId') id: string, @User() actor: IUser) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException();
    return this.submissions.independentQueue(id, actor);
  }
  @Get('queue')
  globalQueue(@User() actor: IUser) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException();
    return this.submissions.independentQueue(undefined, actor);
  }

  @Post('submissions/:id/:action')
  async skill(@Param('id') id: string, @Param('action') action: string, @User() actor: IUser, @Body() dto: any) {
    this.assert(actor, action);
    const row = await this.submissions.independentSubmission(id, actor);
    const source = independentSkillSource(row), key = `COURSE_SKILL:${id}`;
    if (action === 'legacy') {
      await this.independent.legacyAiAccess(key, actor.user_id);
      return { ...row, teacher_rubric: source.fixed_rubric };
    }
    const context = independentContext(row, 'COURSE_SKILL', id);
    if (action === 'preview') { await this.independent.assertCanGrade(key, actor.user_id); return this.independent.preview(source, row.task_snapshot, dto); }
    if (action === 'open') return this.independent.open(key, actor.user_id, source, context, actor.name || actor.email || actor.user_id, dto?.view_only === true);
    if (action === 'comparison') return { ...await this.independent.comparison(key, actor.user_id, context), official_score: row.final_score ?? null };
    if (action === 'release' || action === 'decline') return this.independent.release(key, actor.user_id, action === 'decline', dto?.lease_token);
    if (action === 'exposure') return this.independent.noteExposure(key, actor.user_id);
    return this.independent.submit(key, actor.user_id, source, row.task_snapshot, dto, context);
  }

  @Post('courses/:courseId/sessions/:id/:action')
  async session(@Param('courseId') courseId: string, @Param('id') id: string, @Param('action') action: string,
    @User() actor: IUser, @Body() dto: any) {
    this.assert(actor, action);
    await this.submissions.authorizeIndependentCourse(courseId, actor);
    if (!/^[a-f\d]{24}$/i.test(id)) throw new NotFoundException('Không tìm thấy phiên kiểm tra');
    const row: any = await this.sessions.findOne({ _id: id, course_id: courseId, isDeleted: { $ne: true } }).lean();
    if (!row || row.status === 'IN_PROGRESS') throw new NotFoundException('Không tìm thấy bài kiểm tra đã nộp');
    const children = await this.skills.find({ session_id: id, course_id: courseId, isDeleted: { $ne: true } })
      .select('_id skill').sort({ _id: 1 }).lean();
    const source = { ...independentSessionSource(row), submissions: children.map(r => ({ id: String(r._id), skill: r.skill })) };
    const key = `COURSE_SESSION:${id}`;
    const context = { ...independentContext({ ...row, skill: 'OBJECTIVE' }, 'COURSE_SESSION', id),
      session_id: id, question_skills: source.questions.map(q => ({ index: q.index, skill: q.skill_type })) };
    if (action === 'open') return this.independent.open(key, actor.user_id, source, context, actor.name || actor.email || actor.user_id, dto?.view_only === true);
    if (action === 'comparison') {
      if (!source.questions.length && source.submissions.length) {
        const allowed = await Promise.all(source.submissions.map(s => this.independent.canReadLegacy(`COURSE_SKILL:${s.id}`, actor.user_id)));
        if (!allowed.every(Boolean)) throw new ForbiddenException('Cần nộp phiếu các phần kỹ năng trước khi đối chiếu');
        return { container_only: true, children: source.submissions };
      }
      return { ...await this.independent.comparison(key, actor.user_id, context), official_score: row.score ?? null, section: 'OBJECTIVE' };
    }
    if (action === 'release' || action === 'decline') {
      if (action === 'decline') for (const s of source.submissions) await this.independent.release(`COURSE_SKILL:${s.id}`, actor.user_id, true);
      return this.independent.release(key, actor.user_id, action === 'decline', dto?.lease_token);
    }
    if (action === 'exposure') {
      if (!source.questions.length && source.submissions.length) {
        const allowed = await Promise.all(source.submissions.map(s => this.independent.canReadLegacy(`COURSE_SKILL:${s.id}`, actor.user_id)));
        if (!allowed.every(Boolean)) throw new ForbiddenException('Cần hoàn tất phiếu kỹ năng trước khi đối chiếu');
        return { recorded: true };
      }
      return this.independent.noteExposure(key, actor.user_id);
    }
    if (!source.questions.length) throw new BadRequestException('Không có phần trắc nghiệm để nộp phiếu tổng');
    return this.independent.submit(key, actor.user_id, source, null, dto, context);
  }
}
