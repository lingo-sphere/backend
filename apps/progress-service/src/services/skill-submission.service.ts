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
      let input: any = { ...frozenTask, student_submission: locked.essay_text };
      if (skill === 'SPEAKING') {
        const audio = await this.readAudio(locked.audio_url);
        input = {
          ...frozenTask,
          student_submission: '',
          audio_data: audio.data,
          audio_mime_type: frozenTask.audio_mime_type || audio.mime,
        };
      }
      evaluation = await this.discoveryClientService.callService<any>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          timeout: 65000,
          body: {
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
                : 'Chưa chấm được bài viết. Nội dung đã được giữ để thử lại; bài chưa được ghi nhận điểm.',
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
    return this.skillSubmissionModel
      .find(filter)
      .sort({ created_at: -1 })
      .exec();
  }

  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
  ) {
    const submission = await this.skillSubmissionModel.findById(submissionId);
    if (!submission) {
      throw new NotFoundException('Không tìm thấy bài nộp của học viên.');
    }

    if (!['AI_GRADED', 'TEACHER_REVIEWED'].includes(submission.status))
      throw new BadRequestException(
        'Bài chưa có kết quả AI hợp lệ để phúc khảo',
      );
    submission.review_history = [
      ...(submission.review_history || []),
      {
        score: submission.final_score,
        feedback: submission.teacher_feedback,
        teacher_id: submission.teacher_id,
        reviewed_at: new Date(),
      },
    ];
    submission.teacher_score = dto.teacher_score;
    submission.teacher_feedback =
      dto.teacher_feedback || 'Giáo viên đã duyệt bài và chuẩn hóa điểm số.';
    submission.teacher_id = teacherId;
    submission.teacher_name = teacherName;
    submission.is_teacher_reviewed = true;
    submission.final_score = dto.teacher_score;
    submission.status = SubmissionStatus.TEACHER_REVIEWED;
    await submission.save();
    await this.assessmentService.refreshReviewedResult(submission);

    await this.outboxService.createEvent(
      'user_queue',
      'TEACHER_REVIEWED_SUBMISSION',
      {
        event: 'TEACHER_REVIEWED_SUBMISSION',
        user_id: submission.user_id,
        course_id: submission.course_id,
        submission_id: submission._id,
        teacher_score: dto.teacher_score,
        teacher_feedback: submission.teacher_feedback,
        timestamp: new Date().toISOString(),
      },
    );

    return submission;
  }
}
