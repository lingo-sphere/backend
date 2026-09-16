// Service quản lý các bộ luyện tập, câu hỏi và phiên làm bài tổng hợp.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { PracticeSet, PracticeSetModel } from '@apps/practice-service/src/schemas/practice-set.schema';
import { PracticeQuestion, PracticeQuestionModel } from '@apps/practice-service/src/schemas/practice-question.schema';
import { PracticeSession, PracticeSessionModel } from '@apps/practice-service/src/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptModel } from '@apps/practice-service/src/schemas/practice-attempt.schema';
import { CreatePracticeSetDto } from '@apps/practice-service/src/dto/practice-set.dto';
import { CreatePracticeQuestionDto } from '@apps/practice-service/src/dto/practice-question.dto';
import { StartPracticeSessionDto, SubmitPracticeSessionDto } from '@apps/practice-service/src/dto/practice-session.dto';
import { DailyJournalService } from '@apps/practice-service/src/services/daily-journal.service';

@Injectable()
export class PracticeSetService {
  constructor(
    @InjectModel(PracticeSet.name) private readonly setModel: PracticeSetModel,
    @InjectModel(PracticeQuestion.name) private readonly questionModel: PracticeQuestionModel,
    @InjectModel(PracticeSession.name) private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name) private readonly attemptModel: PracticeAttemptModel,
    private readonly journalService: DailyJournalService,
    private readonly outboxService: OutboxService,
  ) {}

  async createPracticeSet(dto: CreatePracticeSetDto, creatorId?: string) {
    const { name, name_vi, description, description_vi, set_type, domain, toeic_skill, difficulty_level, cefr_level, tags } = dto;
    return this.setModel.create({
      name,
      name_vi,
      description,
      description_vi,
      set_type,
      domain,
      toeic_skill,
      difficulty_level,
      cefr_level,
      tags: tags,
      total_questions: 0,
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
      visibility: 'PUBLISHED',
    });
  }

  async getAllPracticeSets(domain?: string, cefrLevel?: string) {
    const filter: Record<string, unknown> = { visibility: 'PUBLISHED' };
    if (domain) filter.domain = domain;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.setModel.find(filter).sort({ created_at: -1 }).exec();
  }

  private sanitizePracticeQuestion(q: unknown) {
    const qObj = (q && typeof (q as { toObject?: () => Record<string, unknown> }).toObject === 'function')
      ? (q as { toObject: () => Record<string, unknown> }).toObject()
      : { ...(q as Record<string, unknown>) };

    if (qObj.question_data && typeof qObj.question_data === 'object') {
      const qData = { ...(qObj.question_data as Record<string, unknown>) };
      delete qData.correct_answer;
      if (Array.isArray(qData.options)) {
        qData.options = qData.options.map((opt: unknown) => {
          if (opt && typeof opt === 'object') {
            const { is_correct, ...safeOpt } = opt as Record<string, unknown>;
            return safeOpt;
          }
          return opt;
        });
      }
      qObj.question_data = qData;
    }
    return qObj;
  }

  @ValidateObjectId()
  async getPracticeSetById(id: string) {
    const [set, questions] = await Promise.all([
      this.setModel.findById(id).exec(),
      this.questionModel.find({ set_id: id, status: 'PUBLISHED' }).exec(),
    ]);
    if (!set) throw new NotFoundException(`Không tìm thấy bộ luyện tập ${id}`);
    const sanitizedQuestions = questions.map((q) => this.sanitizePracticeQuestion(q));
    return { ...set.toObject(), questions: sanitizedQuestions };
  }

  async createPracticeQuestion(dto: CreatePracticeQuestionDto, creatorId?: string) {
    const { set_id, question_type, domain, question_text_en, question_text_vi, instruction_en, instruction_vi, media_id, media_type, question_data, difficulty_level, cefr_level, lexical_item_id, grammar_point_id, topic_id, ipa_symbol_id } = dto;
    const question = await this.questionModel.create({
      set_id,
      question_type,
      domain,
      question_text_en,
      question_text_vi,
      instruction_en,
      instruction_vi,
      media_id,
      media_type,
      question_data,
      difficulty_level,
      cefr_level,
      lexical_item_id,
      grammar_point_id,
      topic_id,
      ipa_symbol_id,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });

    if (set_id) {
      await this.setModel.findByIdAndUpdate(set_id, {
        $inc: { total_questions: 1 },
      });
    }

    return question;
  }

  @ValidateObjectId()
  async getQuestionsBySetId(setId: string) {
    const questions = await this.questionModel.find({ set_id: setId, status: 'PUBLISHED' }).exec();
    return questions.map((q) => this.sanitizePracticeQuestion(q));
  }

  async startPracticeSession(userId: string, dto: StartPracticeSessionDto) {
    const { session_type, domain, source, source_id } = dto;
    return this.sessionModel.create({
      user_id: userId,
      session_type,
      domain,
      source,
      source_id,
      started_at: new Date(),
      status: 'IN_PROGRESS',
    });
  }

  @ValidateObjectId()
  async submitPracticeSession(userId: string, sessionId: string, dto: SubmitPracticeSessionDto) {
    const { answers, duration_seconds } = dto;
    const session = await this.sessionModel.findById(sessionId);
    if (!session) throw new NotFoundException('Không tìm thấy phiên luyện tập');

    let correctCount = 0;
    const totalQuestions = answers.length;

    for (let i = 0; i < answers.length; i++) {
      const ans = answers[i];
      const question = await this.questionModel.findById(ans.question_id);
      const questionOptions = question?.question_data?.options as Array<{ text: string; is_correct: boolean }> | undefined;
      const isCorrect = question
        ? question.question_data?.correct_answer === ans.user_answer ||
          questionOptions?.some((o) => o.text === ans.user_answer && o.is_correct)
        : false;

      if (isCorrect) correctCount++;

      await this.attemptModel.create({
        user_id: userId,
        session_id: sessionId,
        question_id: ans.question_id,
        user_answer: ans.user_answer,
        is_correct: !!isCorrect,
        question_order: i + 1,
        time_spent_seconds: ans.time_spent_seconds,
        hints_used: ans.hints_used,
        confidence_level: ans.confidence_level !== undefined ? ans.confidence_level : 0,
        domain: session.domain,
      });

      if (question) {
        await this.questionModel.findByIdAndUpdate(ans.question_id, {
          $inc: { total_attempts: 1, correct_count: isCorrect ? 1 : 0 },
        });
      }
    }

    const scorePercent = totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;
    const endedAt = new Date();
    const totalDurationSeconds = duration_seconds !== undefined ? duration_seconds : Math.round((endedAt.getTime() - session.started_at.getTime()) / 1000);

    const updatedSession = await this.sessionModel.findByIdAndUpdate(
      sessionId,
      {
        $set: {
          ended_at: endedAt,
          duration_seconds: totalDurationSeconds,
          total_questions: totalQuestions,
          correct_count: correctCount,
          score_percent: scorePercent,
          status: 'COMPLETED',
        },
      },
      { new: true },
    );

    await this.journalService.updateUserPracticeProfile(userId, session.domain, totalQuestions, correctCount, Math.round(totalDurationSeconds / 60));

    const xpEarned = correctCount * 10;
    await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
      event: 'PRACTICE_COMPLETED',
      user_id: userId,
      session_id: sessionId,
      domain: session.domain,
      xp_earned: xpEarned,
      total_questions: totalQuestions,
      correct_count: correctCount,
      score_percent: scorePercent,
      completed_at: endedAt,
    });

    return updatedSession;
  }
}
