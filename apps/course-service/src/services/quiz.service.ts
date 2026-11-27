// Service quản lý câu hỏi bài học và chấm điểm bài trắc nghiệm
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CourseLesson, CourseLessonModel } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionModel } from '@apps/course-service/src/schemas/lesson-question.schema';
import { CreateLessonQuestionDto } from '@apps/course-service/src/dto/question/create-lesson-question.dto';
import { UpdateLessonQuestionDto } from '@apps/course-service/src/dto/question/update-lesson-question.dto';
import { SubmitLessonQuizDto } from '@apps/course-service/src/dto/question/submit-lesson-quiz.dto';
import { normalizeToRelativePath, OutboxService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class QuizService {
  constructor(
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    private readonly outboxService: OutboxService,
  ) {}

  @ValidateObjectId()
  async createQuestion(lessonId: string, dto: CreateLessonQuestionDto) {
    const { question_type, audio_url, image_url, prompt, options, correct_option, explanation, order_index, domain, skill_type, context_id, grammar_knowledge_id, exercise_type } = dto;
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const count = await this.questionModel.countDocuments({ lesson_id: lessonId });
    return this.questionModel.create({
      lesson_id: lessonId,
      question_type,
      domain,
      skill_type,
      context_id,
      grammar_knowledge_id,
      exercise_type,
      audio_url: normalizeToRelativePath(audio_url) || undefined,
      image_url: normalizeToRelativePath(image_url) || undefined,
      prompt,
      options,
      correct_option: correct_option.trim().toUpperCase(),
      explanation: explanation,
      order_index: typeof order_index === 'number' ? order_index : count + 1,
    });
  }

  @ValidateObjectId()
  async getLessonQuestions(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const questions = await this.questionModel.find({ lesson_id: lessonId }).sort({ order_index: 1 }).lean().exec();
    return questions.map((q) => ({
      _id: q._id,
      lesson_id: q.lesson_id,
      question_type: q.question_type,
      domain: q.domain,
      skill_type: q.skill_type,
      context_id: q.context_id,
      grammar_knowledge_id: q.grammar_knowledge_id,
      exercise_type: q.exercise_type,
      audio_url: q.audio_url,
      image_url: q.image_url,
      prompt: q.prompt,
      options: q.options,
      order_index: q.order_index,
    }));
  }

  @ValidateObjectId()
  async updateQuestion(questionId: string, dto: UpdateLessonQuestionDto) {
    const { correct_option, audio_url, image_url } = dto;
    const updated = await this.questionModel.findByIdAndUpdate(
      questionId,
      {
        $set: {
          ...dto,
          ...(audio_url !== undefined ? { audio_url: normalizeToRelativePath(audio_url) || undefined } : {}),
          ...(image_url !== undefined ? { image_url: normalizeToRelativePath(image_url) || undefined } : {}),
          ...(correct_option ? { correct_option: correct_option.trim().toUpperCase() } : {}),
        },
      },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy câu hỏi cho ID: ${questionId}`);
    }
    return updated;
  }

  @ValidateObjectId()
  async deleteQuestion(questionId: string) {
    const deleted = await this.questionModel.deleteOne({ _id: questionId });
    if (deleted.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy câu hỏi cho ID: ${questionId}`);
    }
    return { message: 'Đã xóa vĩnh viễn câu hỏi thành công' };
  }

  @ValidateObjectId()
  async submitLessonQuiz(lessonId: string, userId: string, dto: SubmitLessonQuizDto) {
    const { answers, time_spent_seconds } = dto;
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const questions = await this.questionModel.find({ lesson_id: lessonId }).exec();
    if (!questions || questions.length === 0) {
      throw new BadRequestException('Bài học này chưa có câu hỏi trắc nghiệm để làm bài.');
    }

    let correctCount = 0;
    const answerMap = new Map<string, string>();
    answers.forEach((ans) => answerMap.set(ans.question_id, (ans.selected_option ?? '').trim()));

    const results = questions.map((q) => {
      const selected = answerMap.get(q._id.toString());
      const isCorrect = Boolean(selected && q.correct_option && selected.toUpperCase() === q.correct_option.toUpperCase());
      if (isCorrect) correctCount += 1;

      return {
        question_id: q._id,
        prompt: q.prompt,
        selected_option: selected,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        explanation: q.explanation,
      };
    });

    const score = Math.round((correctCount / questions.length) * 100);
    const isCompleted = score >= 50;

    const eventPayload = {
      event: 'LESSON_COMPLETED',
      user_id: userId,
      course_id: lesson.course_id.toString(),
      module_id: lesson.module_id.toString(),
      lesson_id: lessonId,
      lesson_title: lesson.title,
      is_completed: isCompleted,
      score,
      xp_earned: isCompleted ? 50 : 0,
      correct_count: correctCount,
      total_questions: questions.length,
      duration_seconds: time_spent_seconds,
      time_spent_seconds: time_spent_seconds,
      timestamp: new Date().toISOString(),
    };

    if (isCompleted) {
      await this.outboxService.createEvent('user_queue', 'LESSON_COMPLETED', eventPayload);
      await this.outboxService.createEvent('progress_queue', 'LESSON_COMPLETED', eventPayload);
    }

    return {
      message: isCompleted ? 'Chúc mừng! Bạn đã hoàn thành bài Quiz!' : 'Bạn chưa đạt yêu cầu của bài Quiz, hãy xem lại lời giải nhé!',
      score,
      correct_count: correctCount,
      total_questions: questions.length,
      is_completed: isCompleted,
      results,
    };
  }
}
