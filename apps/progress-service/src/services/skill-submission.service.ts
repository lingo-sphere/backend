import { WRITING_TASK_REVIEW_MESSAGE } from '@libs/common/src/utils/writing-score-policy.util';
import { availableTeacherRubric, gradeByTeacher } from '@libs/common/src/utils/teacher-grading.util';
// Course submissions retain their input on failure; only validated AI output becomes a grade.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import {
  validatedSpeakingResult,
  SPEAKING_UNAVAILABLE_MESSAGE,
} from '@libs/common/src/utils/speaking-grading.util';
import {
  validatedWritingResult,
  validateWritingTask,
  WritingTask,
} from '@libs/common/src/utils/writing-grading.util';
import {
  UserSkillSubmission,
  UserSkillSubmissionModel,
  SubmissionStatus,
} from '../schemas/user-skill-submission.schema';
import {
  SubmitSpeakingDto,
  SubmitWritingDto,
  TeacherReviewSubmissionDto,
} from '../dto/skill-submission.dto';
import { CourseAssessmentService } from './course-assessment.service';
import { CourseProgressService } from './course-progress.service';

@Injectable()
export class SkillSubmissionService {
  constructor(
    @InjectModel(UserSkillSubmission.name)
    private readonly skillSubmissionModel: UserSkillSubmissionModel,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly assessmentService: CourseAssessmentService,
    private readonly courseProgressService: CourseProgressService,
  ) {}

  async submitSpeakingSubmission(
    userId: string,
    courseId: string,
    dto: SubmitSpeakingDto,
  ) {
    return this.submitSkill(userId, courseId, 'SPEAKING', dto);
  }

  async submitWritingSubmission(
    userId: string,
    courseId: string,
    dto: SubmitWritingDto,
  ) {
    return this.submitSkill(userId, courseId, 'WRITING', dto);
  }

  private async submitSkill(
    userId: string,
    courseId: string,
    skill: 'SPEAKING' | 'WRITING',
    dto: SubmitSpeakingDto | SubmitWritingDto,
  ) {
    const targetId = await this.courseProgressService.resolveCourseIdForUser(
      userId,
      courseId,
    );
    const session = await this.assessmentService.getSession(
      userId,
      targetId,
      dto.session_id,
    );
    const task = session.assessment_snapshot[skill.toLowerCase()];
    if (!task?.task_prompt?.trim())
      throw new BadRequestException(
        'Bài kiểm tra chưa có đề bài cho kỹ năng này',
      );
    const filter = {
      user_id: userId,
      course_id: targetId,
      session_id: String(session._id),
      skill,
    };
    let submission = await this.skillSubmissionModel.findOne(filter);
    if (
      submission &&
      ['AI_GRADED', 'TEACHER_REVIEWED'].includes(submission.status)
    )
      return submission;
    if (!submission) {
      if (
        session.status !== 'IN_PROGRESS' ||
        session.expires_at.getTime() <= Date.now()
      )
        throw new ForbiddenException(
          'Đã hết thời gian nộp nội dung mới. Chỉ được chấm lại bài đã nộp.',
        );
      if (
        skill === 'SPEAKING' &&
        (dto as SubmitSpeakingDto).audio_url.length > 11 * 1024 * 1024
      )
        throw new BadRequestException(
          'Bản ghi âm quá lớn. Vui lòng dùng audio tối đa 8MB.',
        );
      if (skill === 'WRITING')
        validateWritingTask({
          ...task,
          student_submission: (dto as SubmitWritingDto).essay_text,
        } as WritingTask);
      try {
        submission = await this.skillSubmissionModel.create({
          ...filter,
          module_id: session.module_id,
          test_type: session.test_type,
          task_snapshot: {
            ...task,
            ...(skill === 'WRITING' ? { grading_version: 'writing-v4' } : {}),
            ...(skill === 'SPEAKING' ? { task_policy_version: 'speaking-task-gate-v1' } : {}),
            audio_mime_type: (dto as SubmitSpeakingDto).audio_mime_type,
          },
          audio_url:
            skill === 'SPEAKING'
              ? (dto as SubmitSpeakingDto).audio_url
              : undefined,
          essay_text:
            skill === 'WRITING'
              ? (dto as SubmitWritingDto).essay_text
              : undefined,
          user_name: dto.user_name,
          user_email: dto.user_email,
          submitted_at: new Date(),
          status: SubmissionStatus.PENDING,
          ai_score: null,
          final_score: null,
        });
      } catch (error) {
        if (
          typeof error !== 'object' ||
          error === null ||
          !('code' in error) ||
          error.code !== 11000
        ) throw error;
        submission = await this.skillSubmissionModel.findOne(filter);
      }
    }
    // Retries use the frozen submission, never the new request's content or prompt.
    const locked = await this.skillSubmissionModel.findOneAndUpdate(
      {
        _id: submission._id,
        $or: [
          { status: { $in: ['PENDING', 'GRADING_FAILED'] } },
          {
            status: 'PROCESSING',
            grading_started_at: { $lt: new Date(Date.now() - 120000) },
          },
        ],
      },
      { $set: { status: 'PROCESSING', grading_started_at: new Date() } },
      { new: true },
    );
    if (!locked)
      throw new ConflictException(
        'Bài đang được chấm. Vui lòng đợi và thử lại.',
      );
    let evaluation: any;
    let output: any;
    try {
      const frozenTask = locked.task_snapshot;
      let input: any = { ...frozenTask, ...(skill === 'WRITING' ? { grading_version: frozenTask.grading_version || 'writing-v2' } : {}), student_submission: locked.essay_text };
      if (skill === 'SPEAKING') {
        const audio = await this.readAudio(locked.audio_url);
        input = {
          ...frozenTask,
          student_submission: '',
          audio_data: audio.data,
          audio_mime_type: frozenTask.audio_mime_type || audio.mime,
          reference_text: frozenTask.reference_text || frozenTask.source_text || (['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(frozenTask.exercise_type) ? frozenTask.task_prompt : ''),
        };
      }
      evaluation = await this.discoveryClientService.callService<any>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          timeout: 65000,
          body: {
            exercise_id: String(locked.session_id), exercise_title: `Bài kiểm tra khóa học - ${skill}`,
            source_service: 'COURSE',
            source_type:
              skill === 'SPEAKING' ? 'SPEAKING_ATTEMPT' : 'WRITING_SUBMISSION',
            source_id: String(locked._id),
            evaluation_type: skill,
            input_data: input,
          },
        },
      );
      if (evaluation?.status !== 'COMPLETED')
        throw new Error('Evaluation did not complete');
      output =
        skill === 'SPEAKING'
          ? validatedSpeakingResult(
              evaluation.output_data,
              frozenTask.exercise_type,
              frozenTask.grading_standard,
              frozenTask,
            )
          : validatedWritingResult(evaluation.output_data, input);
    } catch {
      await this.skillSubmissionModel.updateOne(
        { _id: locked._id, status: 'PROCESSING' },
        {
          $set: {
            status: 'GRADING_FAILED',
            ai_score: null,
            final_score: null,
            grading_error:
              skill === 'SPEAKING'
                ? SPEAKING_UNAVAILABLE_MESSAGE
                : evaluation?.provider_metrics?.failure_code === 'TASK_ASSESSMENT_UNRESOLVED' ? WRITING_TASK_REVIEW_MESSAGE : 'Chưa chấm được bài viết. Nội dung đã được giữ để thử lại; bài chưa được ghi nhận điểm.',
          },
        },
      );
      return this.skillSubmissionModel.findById(locked._id);
    }
    const criteria = output.criteria_scores;
    const result = await this.skillSubmissionModel.findOneAndUpdate(
      { _id: locked._id, status: 'PROCESSING' },
      {
        $set: {
          status: 'AI_GRADED',
          ai_score: output.overall_score,
          final_score: output.overall_score,
          ai_evaluation: output,
          grading_version: output.grading_version,
          evaluation_id: String(evaluation._id),
          grading_model: evaluation.model_id,
          grading_error: null,
          whisper_transcript:
            skill === 'SPEAKING' ? output.transcript : undefined,
          ai_feedback: {
            pronunciation_score: criteria.pronunciation,
            fluency_score: criteria.fluency,
            grammar_score: criteria.grammatical_accuracy,
            vocabulary_score: criteria.lexical_resource,
            detailed_comment: output.detailed_feedback,
            improvement_tips: output.actionable_tips || output.weaknesses || [],
          },
        },
      },
      { new: true },
    );
    await this.outboxService.createEvent('user_queue', `${skill}_SUBMITTED`, {
      event: `${skill}_SUBMITTED`,
      user_id: userId,
      course_id: targetId,
      submission_id: String(locked._id),
      session_id: String(session._id),
      ai_score: output.overall_score,
      timestamp: new Date().toISOString(),
    });
    return result;
  }

  private async readAudio(
    url: string,
  ): Promise<{ data: string; mime: string }> {
    const match = url?.match(
      /^data:(audio\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,([\s\S]+)$/,
    );
    if (match) {
      const data = Buffer.from(match[2], 'base64');
      if (data.length < 100 || data.length > 50 * 1024 * 1024)
        throw new BadRequestException('Audio không hợp lệ');
      return { data: data.toString('base64'), mime: match[1] };
    }
    // Only fetch media hosted by this application, never arbitrary client-supplied URLs.
    const gateway = this.configService
      .getOrThrow<string>('gatewayUrl')
      .replace(/\/+$/, '');
    const target = new URL(url, gateway);
    const allowed = new URL(gateway);
    const mediaOrigin =
      this.configService.get<string>('MEDIA_PUBLIC_URL') ||
      this.configService.get<string>('R2_PUBLIC_URL');
    if (
      target.origin !== allowed.origin &&
      (!mediaOrigin || target.origin !== new URL(mediaOrigin).origin)
    )
      throw new BadRequestException(
        'URL ghi âm không thuộc kho media của ứng dụng',
      );
    const response = await firstValueFrom(
      this.httpService.get(target.href, {
        responseType: 'arraybuffer',
        timeout: 15000,
        maxContentLength: 50 * 1024 * 1024,
        maxRedirects: 0,
      }),
    );
    const audio = Buffer.from(response.data);
    if (audio.length < 100) throw new BadRequestException('Audio không hợp lệ');
    return {
      data: audio.toString('base64'),
      mime: String(response.headers['content-type'] || 'audio/webm').split(
        ';',
      )[0],
    };
  }

  async getCourseSubmissions(
    courseId: string,
    moduleId?: string,
    userId?: string,
  ) {
    const filter: Record<string, unknown> = { course_id: courseId };
    if (moduleId) filter.module_id = moduleId;
    if (userId) filter.user_id = userId;
    const rows = await this.skillSubmissionModel.find(filter).sort({ created_at: -1 }).lean();
    return rows.map(row => ({ ...row, teacher_rubric: availableTeacherRubric(row.skill, row.task_snapshot) }));
  }

  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
  ) {
    let submission = await this.skillSubmissionModel.findById(submissionId);
    if (!submission) {
      throw new NotFoundException('Không tìm thấy bài nộp của học viên.');
    }

    const originalStatus = submission.status, revision = submission.review_revision || 0;
    if (dto.expected_revision !== undefined && dto.expected_revision !== revision)
      throw new ConflictException('Bài đã được cập nhật. Hãy tải lại trước khi lưu');
    const manual = submission.status === 'GRADING_FAILED';
    if (!['AI_GRADED', 'TEACHER_REVIEWED', 'GRADING_FAILED'].includes(submission.status))
      throw new BadRequestException('Bài đang xử lý hoặc chưa có bài nộp để chấm');
    if (dto.decision === 'KEEP_AI') {
      if (manual || !Number.isFinite(submission.ai_score)) throw new BadRequestException('Chưa có điểm AI để giữ nguyên');
      if (submission.task_snapshot?.grading_version === 'writing-v4' || submission.task_snapshot?.task_policy_version === 'speaking-task-gate-v1') {
        dto.teacher_grading = { criteria_scores: submission.ai_evaluation.criteria_scores, raw_score: submission.ai_evaluation.raw_score, task_assessment: submission.ai_evaluation.task_assessment };
        dto.teacher_feedback = dto.teacher_feedback?.trim() || 'Giáo viên giữ nguyên kết quả AI và xác nhận đánh giá đáp ứng đề.';
      }
      dto.teacher_score = submission.ai_score;
    }
    if (manual && !dto.teacher_grading) throw new BadRequestException('Bài AI lỗi cần phiếu chấm theo rubric');
    if (submission.skill === 'SPEAKING' && !submission.audio_url) throw new BadRequestException('Thiếu audio gốc để chấm bài nói');
    if (submission.skill === 'WRITING' && !submission.essay_text?.trim()) throw new BadRequestException('Thiếu bài viết gốc');
    if (dto.teacher_grading && (!dto.teacher_feedback?.trim() || dto.teacher_feedback.trim().length < 10))
      throw new BadRequestException('Cần nhận xét giải thích điểm ít nhất 10 ký tự');
    if ((submission.task_snapshot?.grading_version === 'writing-v4' || submission.task_snapshot?.task_policy_version === 'speaking-task-gate-v1') && !dto.teacher_grading)
      throw new BadRequestException('Bài này cần phiếu chấm và đánh giá đáp ứng đề');
    const teacherGrade = dto.teacher_grading ? gradeByTeacher(submission.skill, { ...submission.task_snapshot, student_submission: submission.essay_text, transcript: submission.whisper_transcript || submission.ai_evaluation?.transcript }, dto.teacher_grading, dto.decision === 'KEEP_AI' ? 'AI_TRANSCRIPT' : 'TEACHER_AUDIO_REVIEW') : null;
    const effectiveScore = teacherGrade?.overall_score ?? dto.teacher_score;
    if (!Number.isFinite(effectiveScore) || effectiveScore < 0 || effectiveScore > 100) throw new BadRequestException('Điểm giáo viên không hợp lệ');
    submission.review_history = [
      ...(submission.review_history || []),
      {
        history_version: 1, previous_score: submission.final_score,
        previous_raw_score: submission.teacher_grading?.raw_score ?? submission.ai_evaluation?.raw_score ?? null,
        score: effectiveScore, raw_score: teacherGrade?.raw_score ?? null, max_score: teacherGrade?.max_score ?? 100,
        grading_standard: teacherGrade?.rubric_snapshot.standard || 'PRACTICAL',
        teacher_grading: teacherGrade || null,
        feedback: dto.teacher_feedback,
        teacher_id: teacherId, reviewer_name: teacherName,
        reviewed_at: new Date(),
      },
    ];
    submission.teacher_score = effectiveScore;
    submission.teacher_grading = teacherGrade || null;
    if (manual) submission.grading_version = `teacher:${teacherGrade.rubric_snapshot.version}`;
    submission.teacher_feedback =
      dto.teacher_feedback || 'Giáo viên đã duyệt bài và chuẩn hóa điểm số.';
    submission.teacher_id = teacherId;
    submission.teacher_name = teacherName;
    submission.is_teacher_reviewed = true;
    submission.final_score = effectiveScore;
    submission.status = SubmissionStatus.TEACHER_REVIEWED;
    const saved = await this.skillSubmissionModel.findOneAndUpdate({ _id: submission._id, status: originalStatus,
      $or: [{ review_revision: revision }, ...(revision === 0 ? [{ review_revision: { $exists: false } }] : [])],
    }, { $set: { teacher_score: effectiveScore, teacher_feedback: submission.teacher_feedback, teacher_grading: teacherGrade || null,
      teacher_id: teacherId, teacher_name: teacherName, is_teacher_reviewed: true, final_score: effectiveScore,
      status: SubmissionStatus.TEACHER_REVIEWED, grading_version: submission.grading_version, review_history: submission.review_history,
    }, $inc: { review_revision: 1 } }, { new: true });
    if (!saved) throw new ConflictException('Bài đang được chấm hoặc đã được cập nhật. Hãy tải lại trước khi lưu');
    submission = saved;
    await this.assessmentService.refreshReviewedResult(submission);

    await this.outboxService.createEvent(
      'user_queue',
      'TEACHER_REVIEWED_SUBMISSION',
      {
        event: 'TEACHER_REVIEWED_SUBMISSION',
        user_id: submission.user_id,
        course_id: submission.course_id,
        submission_id: submission._id,
        teacher_score: effectiveScore,
        teacher_feedback: submission.teacher_feedback,
        timestamp: new Date().toISOString(),
      },
    );

    return submission;
  }
}
