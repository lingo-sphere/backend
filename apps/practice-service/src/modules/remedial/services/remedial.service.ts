/**
 * @file remedial.service.ts
 * =============================================================================
 * SERVICE - REMEDIAL PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing remedial practice sessions.
 *   Handles question selection, session management, and answer grading.
 *
 * VIETNAMESE:
 *   Service quản lý các phiên luyện tập remedial.
 *   Xử lý chọn câu hỏi, quản lý session, và chấm điểm.
 *
 * DATA FLOW:
 *   RemedialService.submitAnswer() → UserPracticeProfileService.updateProfileFromAttempt()
 *   → Cập nhật skills, weaknesses, daily_stats
 *
 * QUESTION SELECTION STRATEGY:
 *   Priority 1: exact match (domain + exercise_type + grammar/context)
 *   Priority 2: domain + exercise_type + CEFR
 *   Priority 3: domain + CEFR
 *   Priority 4: domain (fallback)
 *
 * SECURITY:
 *   - Server-side grading: KHÔNG tin is_correct từ client
 *   - Session ownership validation
 *   - Question belongs to session validation
 *
 * =============================================================================
 */

import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { subDays } from 'date-fns';
import { PracticeItem, PracticeItemModel } from '../../core/schemas/practice-item.schema';
import { PracticeSession, PracticeSessionModel } from '../../core/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptModel } from '../../core/schemas/practice-attempt.schema';
import { UserMistake, UserMistakeModel, MistakeStatus } from '../../mistakes/schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeMode, SessionStatus } from '../../common/enums';
import { UserPracticeProfileService } from '../../core/services/user-practice-profile.service';
import { OutboxService } from '@libs/common/src';

export interface PracticeTarget {
  domain: string;
  exercise_type?: string;
  context_id?: string;
  grammar_knowledge_id?: string;
  cefr_level?: string;
}

@Injectable()
export class RemedialService {
  constructor(
    @InjectModel(PracticeItem.name) private readonly questionModel: PracticeItemModel,
    @InjectModel(PracticeSession.name) private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name) private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(UserMistake.name) private readonly mistakeModel: UserMistakeModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    private readonly profileService: UserPracticeProfileService,
    private readonly outboxService: OutboxService,
  ) {}

  /**
   * Start a remedial practice session from mistakes
   */
  async startRemedialFromMistakes(
    userId: string,
    mistakeIds: string[],
    questionCount: number = 10,
    sourceType?: string,
    sourceId?: string,
    sourceTitle?: string,
  ) {
    // 1. Validate và lấy mistakes
    const mistakes = await this.mistakeModel.find({
      _id: { $in: mistakeIds },
      user_id: userId,
      isDeleted: false,
    }).lean();

    if (mistakes.length === 0) {
      throw new NotFoundException('Không tìm thấy mistakes nào');
    }

    // 2. Aggregate targets từ mistakes
    const targets = this.aggregateTargets(mistakes);

    // 3. Select questions với priority strategy
    const questions = await this.selectQuestionsForTargets(
      userId,
      targets,
      questionCount,
      mistakes.map(m => m.question_id),
    );

    if (questions.length === 0) {
      throw new BadRequestException('Không tìm thấy câu hỏi phù hợp để luyện tập');
    }

    // 4. Tạo session
    const firstMistake = mistakes[0];
    const session = await this.sessionModel.create({
      user_id: userId,
      practice_mode: PracticeMode.MISTAKE_REVIEW,
      domain: firstMistake.classification_snapshot?.domain || 'GRAMMAR',
      question_ids: questions.map(q => q._id.toString()),
      total_questions: questions.length,
      answered_questions: 0,
      correct_answers: 0,
      status: SessionStatus.IN_PROGRESS,
      started_at: new Date(),
      metadata: {
        source_type: sourceType || firstMistake.source_type,
        source_id: sourceId || firstMistake.source_id,
        source_title: sourceTitle || firstMistake.source_title,
        mistake_ids: mistakeIds,
        targets: targets.map(t => ({
          domain: t.domain,
          exercise_type: t.exercise_type,
          grammar_knowledge_id: t.grammar_knowledge_id,
          context_id: t.context_id,
        })),
      },
    });

    // 5. Return questions (KHÔNG trả correct_answer)
    return {
      session_id: session._id,
      source_info: {
        type: session.metadata?.source_type || 'MISTAKE_REVIEW',
        title: session.metadata?.source_title || 'Ôn tập lỗi sai',
      },
      grammar_info: targets[0]?.grammar_knowledge_id ? {
        grammar_id: targets[0].grammar_knowledge_id,
        topic_name: firstMistake.topic_name_vi,
      } : null,
      questions: questions.map(q => this.formatQuestionForClient(q)),
      targets: targets,
      total_questions: questions.length,
    };
  }

  /**
   * Start a remedial practice session from a target
   */
  async startRemedialFromTarget(
    userId: string,
    target: PracticeTarget,
    questionCount: number = 10,
  ) {
    // 1. Select questions theo target
    const questions = await this.selectQuestionsForTargets(
      userId,
      [target],
      questionCount,
      [], // Không loại trừ mistakes
    );

    if (questions.length === 0) {
      throw new BadRequestException('Không tìm thấy câu hỏi phù hợp');
    }

    // 2. Tạo session
    const session = await this.sessionModel.create({
      user_id: userId,
      practice_mode: PracticeMode.MISTAKE_REVIEW,
      domain: target.domain,
      exercise_type: target.exercise_type,
      context_id: target.context_id,
      grammar_knowledge_id: target.grammar_knowledge_id,
      cefr_level: target.cefr_level,
      question_ids: questions.map(q => q._id.toString()),
      total_questions: questions.length,
      answered_questions: 0,
      correct_answers: 0,
      status: SessionStatus.IN_PROGRESS,
      started_at: new Date(),
      metadata: {
        targets: [target],
      },
    });

    return {
      session_id: session._id,
      domain: target.domain,
      target: target,
      questions: questions.map(q => this.formatQuestionForClient(q)),
      total_questions: questions.length,
    };
  }

  /**
   * Submit answer trong remedial session
   * SERVER-SIDE GRADING
   */
  async submitAnswer(
    userId: string,
    sessionId: string,
    questionId: string,
    userAnswer: string,
    timeSpentSeconds?: number,
  ) {
    // 1. Validate session belongs to user
    const session = await this.sessionModel.findOne({
      _id: sessionId,
      user_id: userId,
      status: SessionStatus.IN_PROGRESS,
    });

    if (!session) {
      throw new NotFoundException('Session không tìm thấy hoặc đã kết thúc');
    }

    // 2. Validate question belongs to session
    if (!session.question_ids.includes(questionId)) {
      throw new ForbiddenException('Câu hỏi không thuộc session này');
    }

    // 3. Lấy question để get correct_answer (SERVER-SIDE GRADING)
    const question = await this.questionModel.findById(questionId).lean();
    if (!question) {
      throw new NotFoundException('Câu hỏi không tìm thấy');
    }

    // 4. Grade answer
    const correctAnswer = question.question_data?.correct_answer?.toString().toUpperCase().trim();
    const submittedAnswer = userAnswer.toUpperCase().trim();

    // Check alternative answers
    const alternativeAnswers = question.question_data?.alternative_answers || [];
    const isCorrect =
      submittedAnswer === correctAnswer ||
      alternativeAnswers.some((alt: string) => alt.toUpperCase().trim() === submittedAnswer);

    // 5. Find associated mistake_id for this question (exact question_id first, then target match)
    let sourceMistakeId: string | undefined;
    if (session.metadata?.mistake_ids?.length) {
      const associatedMistake = await this.findAssociatedMistake(
        userId,
        session.metadata.mistake_ids,
        question,
      );
      sourceMistakeId = associatedMistake?._id?.toString();
    }

    // 6. Create PracticeAttempt
    const attempt = await this.attemptModel.create({
      user_id: userId,
      session_id: session._id,
      question_id: question._id,
      user_answer: userAnswer,
      is_correct: isCorrect,
      time_spent_seconds: timeSpentSeconds || 0,
      domain: session.domain,
      source_mistake_id: sourceMistakeId,
      classification_snapshot: {
        domain: session.domain,
        question_type: question.question_type,
        exercise_type: question.exercise_type,
        context_id: question.context_id,
        grammar_knowledge_id: question.grammar_knowledge_id,
        cefr_level: question.cefr_level,
        passage_id: question.passage_id,
        listening_exercise_id: question.listening_exercise_id,
      },
    });

    // 7. Update mistake progress nếu có mistake_ids trong metadata
    let mistakeProgress: any = null;
    if (session.metadata?.mistake_ids?.length) {
      mistakeProgress = await this.updateMistakeProgressFromQuestion(
        userId,
        session.metadata.mistake_ids,
        question,
        isCorrect,
        sourceMistakeId,
      );
    }

    // 8. Update user practice profile (skills, weaknesses, daily stats)
    try {
      await this.profileService.updateProfileFromAttempt(userId, attempt, isCorrect);
    } catch (error) {
      // Log error but don't fail the request
      console.error('Failed to update user practice profile:', error);
    }

    // 9. Update session
    const newAnsweredCount = session.answered_questions + 1;
    const newCorrectCount = session.correct_answers + (isCorrect ? 1 : 0);
    const isSessionComplete = newAnsweredCount >= session.total_questions;

    await this.sessionModel.findByIdAndUpdate(sessionId, {
      $set: {
        answered_questions: newAnsweredCount,
        correct_answers: newCorrectCount,
        score_percent: Math.round((newCorrectCount / session.total_questions) * 100),
        time_spent_seconds: (session.time_spent_seconds || 0) + (timeSpentSeconds || 0),
        ...(isSessionComplete && {
          status: SessionStatus.COMPLETED,
          completed_at: new Date(),
        }),
      },
    });

    if (isSessionComplete) {
      try {
        await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
          event: 'PRACTICE_COMPLETED',
          user_id: userId,
          session_id: sessionId,
          domain: session.domain || 'REMEDIAL',
          duration_seconds: (session.time_spent_seconds || 0) + (timeSpentSeconds || 0),
          correct_count: newCorrectCount,
          total_questions: session.total_questions,
          timestamp: new Date().toISOString(),
        });
      } catch (evtErr) {
        console.warn(`[RemedialService] Không thể phát sự kiện PRACTICE_COMPLETED:`, evtErr);
      }
    }

    // 10. Return response
    return {
      is_correct: isCorrect,
      correct_answer: isCorrect ? undefined : correctAnswer,
      explanation: question.question_data?.explanation,
      mistake_progress: mistakeProgress,
      is_session_complete: isSessionComplete,
      session_summary: isSessionComplete ? {
        total_questions: session.total_questions,
        correct_answers: newCorrectCount,
        score_percent: Math.round((newCorrectCount / session.total_questions) * 100),
      } : undefined,
    };
  }

  /**
   * Get session details
   */
  async getSession(userId: string, sessionId: string) {
    const session = await this.sessionModel.findOne({
      _id: sessionId,
      user_id: userId,
    });

    if (!session) {
      throw new NotFoundException('Session không tìm thấy');
    }

    // Lấy questions
    const questions = await this.questionModel.find({
      _id: { $in: session.question_ids },
    }).select('-question_data.correct_answer -question_data.alternative_answers');

    return {
      session_id: session._id,
      practice_mode: session.practice_mode,
      domain: session.domain,
      status: session.status,
      total_questions: session.total_questions,
      answered_questions: session.answered_questions,
      correct_answers: session.correct_answers,
      score_percent: session.score_percent,
      time_spent_seconds: session.time_spent_seconds,
      started_at: session.started_at,
      completed_at: session.completed_at,
      metadata: session.metadata,
      questions: questions.map(q => this.formatQuestionForClient(q)),
    };
  }

  // ==========================================================================
  // PRIVATE METHODS
  // ==========================================================================

  /**
   * Aggregate targets từ mistakes
   */
  private aggregateTargets(mistakes: any[]): PracticeTarget[] {
    const targetMap = new Map<string, PracticeTarget>();

    for (const mistake of mistakes) {
      const snapshot = mistake.classification_snapshot || {};
      const key = `${snapshot.domain || 'UNKNOWN'}|${snapshot.exercise_type || ''}|${snapshot.grammar_knowledge_id || ''}|${snapshot.context_id || ''}`;

      if (!targetMap.has(key)) {
        targetMap.set(key, {
          domain: snapshot.domain || 'GRAMMAR',
          exercise_type: snapshot.exercise_type,
          context_id: snapshot.context_id,
          grammar_knowledge_id: snapshot.grammar_knowledge_id,
          cefr_level: snapshot.cefr_level,
        });
      }
    }

    return Array.from(targetMap.values());
  }

  /**
   * Select questions theo priority strategy
   */
  private async selectQuestionsForTargets(
    userId: string,
    targets: PracticeTarget[],
    totalLimit: number,
    excludeQuestionIds: string[] = [],
  ): Promise<any[]> {
    // 1. Get recent attempts để loại trừ
    const sevenDaysAgo = subDays(new Date(), 7);
    const recentAttempts = await this.attemptModel.distinct('question_id', {
      user_id: userId,
      created_at: { $gte: sevenDaysAgo },
    });

    const excludeIds = [...new Set([...excludeQuestionIds, ...recentAttempts])];

    const allQuestions: any[] = [];
    const questionsPerTarget = Math.ceil(totalLimit / Math.max(targets.length, 1));

    for (const target of targets) {
      // Priority 1: exact match
      let questions = await this.questionModel.find({
        status: 'PUBLISHED',
        domain: target.domain,
        ...(target.exercise_type && { exercise_type: target.exercise_type }),
        ...(target.context_id && { context_id: target.context_id }),
        ...(target.grammar_knowledge_id && { grammar_knowledge_id: target.grammar_knowledge_id }),
        _id: { $nin: excludeIds },
      }).limit(questionsPerTarget).lean();

      // Priority 2: fallback - same domain + CEFR
      if (questions.length < questionsPerTarget && target.cefr_level) {
        const more = await this.questionModel.find({
          status: 'PUBLISHED',
          domain: target.domain,
          cefr_level: target.cefr_level,
          ...(target.exercise_type && { exercise_type: target.exercise_type }),
          _id: { $nin: [...excludeIds, ...questions.map(q => q._id)] },
        }).limit(questionsPerTarget - questions.length).lean();
        questions = [...questions, ...more];
      }

      // Priority 3: fallback - same domain only
      if (questions.length < questionsPerTarget) {
        const more = await this.questionModel.find({
          status: 'PUBLISHED',
          domain: target.domain,
          _id: { $nin: [...excludeIds, ...questions.map(q => q._id)] },
        }).limit(questionsPerTarget - questions.length).lean();
        questions = [...questions, ...more];
      }

      allQuestions.push(...questions);
    }

    // Remove duplicates and limit
    const uniqueIds = new Set<string>();
    const uniqueQuestions = allQuestions.filter(q => {
      const id = q._id.toString();
      if (uniqueIds.has(id)) return false;
      uniqueIds.add(id);
      return true;
    });

    return uniqueQuestions.slice(0, totalLimit);
  }

  /**
   * Tìm mistake tương ứng với câu hỏi remedial:
   * Ưu tiên trùng question_id gốc; nếu remedial chọn câu mới cùng chủ điểm (loại trừ question_id gốc),
   * khớp theo grammar_knowledge_id -> (exercise_type + context_id) -> context_id -> exercise_type -> domain.
   */
  private async findAssociatedMistake(
    userId: string,
    mistakeIds: string[],
    question: any,
  ) {
    const baseFilter = {
      _id: { $in: mistakeIds },
      user_id: userId,
      isDeleted: false,
    };

    const exact = await this.mistakeModel.findOne({
      ...baseFilter,
      question_id: question._id.toString(),
    });
    if (exact) return exact;

    const activeFilter = {
      ...baseFilter,
      status: { $ne: MistakeStatus.MASTERED },
    };
    const sortOrder = { consecutive_correct: 1 as const, last_reviewed_at: 1 as const };

    if (question.grammar_knowledge_id) {
      const byGrammar = await this.mistakeModel
        .findOne({
          ...activeFilter,
          'classification_snapshot.grammar_knowledge_id': question.grammar_knowledge_id,
        })
        .sort(sortOrder);
      if (byGrammar) return byGrammar;
    }

    if (question.exercise_type && question.context_id) {
      const byTypeAndContext = await this.mistakeModel
        .findOne({
          ...activeFilter,
          'classification_snapshot.exercise_type': question.exercise_type,
          'classification_snapshot.context_id': question.context_id,
        })
        .sort(sortOrder);
      if (byTypeAndContext) return byTypeAndContext;
    }

    if (question.context_id) {
      const byContext = await this.mistakeModel
        .findOne({
          ...activeFilter,
          'classification_snapshot.context_id': question.context_id,
        })
        .sort(sortOrder);
      if (byContext) return byContext;
    }

    if (question.exercise_type) {
      const byType = await this.mistakeModel
        .findOne({
          ...activeFilter,
          'classification_snapshot.exercise_type': question.exercise_type,
        })
        .sort(sortOrder);
      if (byType) return byType;
    }

    if (question.domain) {
      const byDomain = await this.mistakeModel
        .findOne({
          ...activeFilter,
          'classification_snapshot.domain': question.domain,
        })
        .sort(sortOrder);
      if (byDomain) return byDomain;
    }

    return this.mistakeModel.findOne(activeFilter).sort(sortOrder);
  }

  /**
   * Update mistake progress từ practice attempt
   */
  private async updateMistakeProgressFromQuestion(
    userId: string,
    mistakeIds: string[],
    question: any,
    isCorrect: boolean,
    preferredMistakeId?: string,
  ) {
    const mistake = preferredMistakeId
      ? await this.mistakeModel.findOne({
          _id: preferredMistakeId,
          user_id: userId,
          isDeleted: false,
        })
      : await this.findAssociatedMistake(userId, mistakeIds, question);

    if (!mistake) {
      return null;
    }

    let consecutiveCorrect = mistake.consecutive_correct || 0;
    let newStatus = mistake.status;

    if (isCorrect) {
      consecutiveCorrect += 1;
      if (consecutiveCorrect >= 3) {
        newStatus = MistakeStatus.MASTERED;
        // Xóa SRS
        if (mistake.srs_schedule_id) {
          await this.srsModel.findByIdAndUpdate(mistake.srs_schedule_id, {
            $set: { status: 'COMPLETED', completed_at: new Date() }
          });
        }
      } else {
        newStatus = MistakeStatus.PRACTICING;
      }
    } else {
      consecutiveCorrect = 0;
      newStatus = MistakeStatus.NEED_PRACTICE;
    }

    await this.mistakeModel.findByIdAndUpdate(mistake._id, {
      $set: {
        consecutive_correct: consecutiveCorrect,
        status: newStatus,
        last_reviewed_at: new Date(),
        total_practice_attempts: (mistake.total_practice_attempts || 0) + 1,
        ...(isCorrect && {
          total_practice_correct: (mistake.total_practice_correct || 0) + 1,
        }),
      },
    });

    return {
      mistake_id: mistake._id,
      consecutive_correct: consecutiveCorrect,
      status: newStatus,
      is_mastered: newStatus === MistakeStatus.MASTERED,
    };
  }

  /**
   * Format question cho client (KHÔNG bao gồm correct_answer)
   */
  private formatQuestionForClient(question: any) {
    return {
      _id: question._id,
      domain: question.domain,
      question_type: question.question_type,
      exercise_type: question.exercise_type,
      question_text_en: question.question_text_en,
      question_text_vi: question.question_text_vi,
      instruction_en: question.instruction_en,
      instruction_vi: question.instruction_vi,
      options: question.question_data?.options || [],
      // KHÔNG trả correct_answer
      explanation: question.question_data?.explanation,
      difficulty_level: question.difficulty_level,
      cefr_level: question.cefr_level,
    };
  }
}
