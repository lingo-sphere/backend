/**
 * @file reading-practice.service.ts
 * =============================================================================
 * SERVICE - READING PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing reading practice. Uses ReadingPassage for content and
 *   PracticeItem (unified) for questions.
 *
 * VIETNAMESE:
 *   Service quản lý bài tập đọc hiểu. Dùng ReadingPassage cho nội dung và
 *   PracticeItem (thống nhất) cho câu hỏi.
 *
 * MIGRATION:
 *   - ReadingQuestion ĐÃ ĐƯỢC THAY THẾ bởi PracticeItem
 *   - Câu hỏi đọc giờ nằm trong collection practice_items với domain = 'READING'
 *
 * =============================================================================
 */

import { Injectable, NotFoundException, Inject, forwardRef, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { Model } from 'mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { ReadingPassage, ReadingPassageModel } from '../schemas/reading-passage.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ReadingAttempt, ReadingAttemptModel } from '../schemas/reading-attempt.schema';
import { ReadingAIExplanation, ReadingAIExplanationDocument, AIExplanationStatus } from '../schemas/reading-ai-explanation.schema';
import {
  CreateReadingPassageDto,
  SubmitReadingAttemptDto,
  ReadingAttemptResultDto,
  ContextInfoDto,
  SkillBreakdownItemDto,
  WrongAnswerItemDto,
} from '../dto/reading.dto';
import { QuestionType } from '../../common/enums';
import { MistakeSourceType } from '../../common/enums/mistake.enums';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { ContextService } from '../../taxonomy/services/context.service';

@Injectable()
export class ReadingPracticeService {
  private readonly logger = new Logger(ReadingPracticeService.name);
  private readonly aiServiceUrl: string;

  constructor(
    @InjectModel(ReadingPassage.name)
    private readonly passageModel: ReadingPassageModel,
    @InjectModel(PracticeItem.name)
    private readonly questionModel: PracticeItemModel,
    @InjectModel(ReadingAttempt.name)
    private readonly attemptModel: ReadingAttemptModel,
    @InjectModel(ReadingAIExplanation.name)
    private readonly aiExplanationModel: Model<ReadingAIExplanationDocument>,
    private readonly outboxService: OutboxService,
    private readonly profileService: UserPracticeProfileService,
    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,
    private readonly contextService: ContextService,
    private readonly httpService: HttpService,
  ) {
    // AI Service URL - ghép từ AI_SERVICE_HOST và AI_SERVICE_PORT có sẵn
    const host = process.env.AI_SERVICE_HOST || '127.0.0.1';
    const port = process.env.AI_SERVICE_PORT || '3007';
    this.aiServiceUrl = `http://${host}:${port}`;
  }

  // ============================================================================
  // PASSAGE METHODS
  // ============================================================================

  async createPassage(dto: CreateReadingPassageDto, creatorId?: string) {
    const {
      title,
      title_vi,
      content,
      content_summary,
      source,
      source_url,
      author,
      published_date,
      context_id,
      reading_type,
      passage_metadata,
      difficulty_level,
      cefr_level,
      tags,
      media_id,
      media_type,
    } = dto;

    const wordCount = content ? content.trim().split(/\s+/).length : 0;

    return this.passageModel.create({
      title,
      title_vi,
      content,
      content_summary,
      source,
      source_url,
      author,
      published_date,
      word_count: wordCount,
      estimated_reading_time_minutes: Math.ceil(wordCount / 200),
      context_id,
      reading_type: reading_type || 'PART_7',
      passage_metadata: passage_metadata || {},
      difficulty_level: difficulty_level || 'MEDIUM',
      cefr_level: cefr_level || 'B1',
      tags: tags || [],
      media_id,
      media_type,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllPassages(options?: {
    context_id?: string;
    reading_type?: string;
    difficulty_level?: string;
    cefr_level?: string;
    limit?: number;
    page?: number;
  }) {
    const {
      context_id,
      reading_type,
      difficulty_level,
      cefr_level,
      limit = 20,
      page = 1,
    } = options || {};

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (context_id) filter.context_id = context_id;
    if (reading_type) filter.reading_type = reading_type;
    if (difficulty_level) filter.difficulty_level = difficulty_level;
    if (cefr_level) filter.cefr_level = cefr_level;

    const skip = (page - 1) * limit;

    const [passages, total] = await Promise.all([
      this.passageModel
        .find(filter)
        .skip(skip)
        .limit(limit)
        .sort({ created_at: -1 })
        .exec(),
      this.passageModel.countDocuments(filter).exec(),
    ]);

    return {
      passages,
      pagination: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  @ValidateObjectId()
  async getPassageById(id: string) {
    const passage = await this.passageModel.findById(id).exec();
    if (!passage) throw new NotFoundException(`Không tìm thấy bài đọc ${id}`);

    // Lấy câu hỏi từ PracticeItem (domain = READING)
    const questions = await this.questionModel
      .find({
        domain: 'READING',
        passage_id: id,
        status: 'PUBLISHED',
      })
      .sort({ question_number: 1 })
      .select('-question_data.correct_answer -question_data.alternative_answers')
      .lean()
      .exec();

    return { ...passage.toObject(), questions };
  }

  async getPassageForAttempt(id: string) {
    const passage = await this.passageModel.findById(id).exec();
    if (!passage)
      throw new NotFoundException(`Không tìm thấy bài đọc ${id}`);

    // Lấy câu hỏi từ PracticeItem (domain = READING) - KHÔNG loại bỏ correct_answer
    // Vì backend cần correct_answer để check đáp án khi submit
    const questions = await this.questionModel
      .find({
        domain: 'READING',
        passage_id: id,
        status: 'PUBLISHED',
      })
      .sort({ question_number: 1 })
      .lean()
      .exec();

    return { passage, questions };
  }

  // ============================================================================
  // QUESTION METHODS (using PracticeItem)
  // ============================================================================

  /**
   * Tạo câu hỏi đọc - sử dụng PracticeItem
   */
  async createQuestion(dto: any, creatorId?: string) {
    const {
      passage_id,
      question_number,
      question_type,
      exercise_type,
      line_start,
      line_end,
      paragraph_index,
      question_text_en,
      question_text_vi,
      instruction_en,
      instruction_vi,
      options,
      correct_answer,
      explanation,
      explanation_vi,
      alternative_answers,
      grammar_knowledge_id,
      vocabulary_ids,
      context_id,
      difficulty_level,
      cefr_level,
    } = dto;

    // Build question_data theo format PracticeItem
    const question_data: any = {
      options: options?.map((opt: any) => ({
        key: opt.key,
        text: opt.text,
        is_correct: opt.is_correct || false,
      })),
      correct_answer,
      alternative_answers: alternative_answers || [],
    };

    if (explanation) {
      question_data.explanation = explanation;
      question_data.explanation_vi = explanation_vi;
    }

    return this.questionModel.create({
      domain: 'READING', // Luôn là READING cho reading questions
      question_type: question_type || QuestionType.MULTIPLE_CHOICE,
      exercise_type,
      passage_id,
      question_number,
      line_start,
      line_end,
      paragraph_index,
      question_text_en,
      question_text_vi,
      instruction_en,
      instruction_vi,
      question_data,
      context_id,
      grammar_knowledge_id,
      vocabulary_ids: vocabulary_ids || [],
      difficulty_level: difficulty_level || 'MEDIUM',
      cefr_level: cefr_level || 'B1',
      creator_id: creatorId,
      status: 'PUBLISHED',
    });
  }

  @ValidateObjectId()
  async getQuestionById(id: string) {
    const question = await this.questionModel.findById(id).lean().exec();
    if (!question) throw new NotFoundException(`Không tìm thấy câu hỏi ${id}`);
    return question;
  }

  async getQuestionsByPassage(passageId: string) {
    return this.questionModel
      .find({
        domain: 'READING',
        passage_id: passageId,
        status: 'PUBLISHED',
      })
      .sort({ question_number: 1 })
      .select('-question_data.correct_answer -question_data.alternative_answers')
      .lean()
      .exec();
  }

  // ============================================================================
  // ATTEMPT METHODS
  // ============================================================================

  async submitAttempt(userId: string, dto: SubmitReadingAttemptDto) {
    const { passage_id, answers, session_id } = dto;
    const { passage, questions } = await this.getPassageForAttempt(passage_id);

    // Build question map từ PracticeItem
    const questionMap = new Map<string, any>(
      questions.map((q: any) => [String(q._id), q]),
    );

    const skillScores: Record<string, { correct: number; total: number }> = {};
    let correctCount = 0;
    const totalQuestions = answers.length;

    const processedAnswers = answers
      .map((ans: any, index: number) => {
        const question = questionMap.get(ans.question_id);
        if (!question) {
          console.warn('[ReadingPractice] Question not found:', ans.question_id);
          return null;
        }

        // Lấy correct_answer từ question_data (PracticeItem format)
        const correctAnswer =
          question.question_data?.correct_answer || question.correct_answer;
        const alternativeAnswers: string[] =
          question.question_data?.alternative_answers ||
          question.alternative_answers ||
          [];

        const isCorrect = this.checkAnswer(
          ans.user_answer || '',
          correctAnswer,
          alternativeAnswers,
        );
        if (isCorrect) correctCount++;

        const skill = question.exercise_type || 'UNKNOWN';
        if (!skillScores[skill]) skillScores[skill] = { correct: 0, total: 0 };
        skillScores[skill].total++;
        if (isCorrect) skillScores[skill].correct++;

        return {
          question_id: ans.question_id,
          question_number: question.question_number || index + 1, // Lưu thứ tự câu hỏi
          user_answer: ans.user_answer || '',
          correct_answer: correctAnswer || '',
          is_correct: isCorrect,
          time_spent_seconds: ans.time_spent_seconds || 0,
          exercise_type: skill,
        };
      })
      .filter(Boolean);

    const scorePercent =
      totalQuestions > 0
        ? Math.round((correctCount / totalQuestions) * 100)
        : 0;
    const totalTime = answers.reduce(
      (sum: number, a: any) => sum + (a.time_spent_seconds || 0),
      0,
    );

    const attempt = await this.attemptModel.create({
      user_id: userId,
      passage_id,
      session_id,
      domain: 'READING',
      answers: processedAnswers,
      skill_scores: skillScores,
      total_questions: totalQuestions,
      correct_count: correctCount,
      score_percent: scorePercent,
      time_spent_seconds: totalTime,
      classification_snapshot: {
        context_id: passage.context_id,
        cefr_level: passage.cefr_level,
        passage_difficulty: passage.difficulty_level,
      },
      status: 'COMPLETED',
      started_at: new Date(Date.now() - totalTime * 1000),
      completed_at: new Date(),
    });

    // Auto-record mistakes and update profile for each question
    for (const ans of processedAnswers) {
      if (!ans) continue;
      const question = questionMap.get(ans.question_id);
      if (!question) continue;

      // If wrong, record into Mistake Vault (SRS)
      if (!ans.is_correct && this.mistakeService) {
        try {
          await this.mistakeService.createMistake({
            user_id: userId,
            question_id: String(question._id),
            source_type: MistakeSourceType.PRACTICE_SESSION,
            source_title: passage.title_vi || passage.title || 'Bài tập Đọc hiểu',
            question_text: question.question_text_en || question.instruction_en || '',
            question_text_vi: question.question_text_vi || question.instruction_vi || '',
            options: question.question_data?.options || [],
            user_answer: ans.user_answer,
            correct_answer: ans.correct_answer,
            explanation: question.question_data?.explanation || question.explanation,
            explanation_vi: question.question_data?.explanation_vi || question.explanation_vi,
            question_type: question.question_type || QuestionType.MULTIPLE_CHOICE,
            exercise_type: question.exercise_type || 'READING_COMPREHENSION',
            topic_name_vi: passage.title_vi || passage.title || 'Bài tập Đọc hiểu',
            classification_snapshot: {
              domain: 'READING',
              question_type: question.question_type || QuestionType.MULTIPLE_CHOICE,
              exercise_type: question.exercise_type || 'READING_COMPREHENSION',
              context_id: question.context_id || passage.context_id,
              cefr_level: question.cefr_level || passage.cefr_level,
              passage_id: String(passage._id),
              context_path: [],
            },
          });
        } catch (err) {
          // Silently log error, do not fail attempt submission
        }
      }
    }

    // Update passage stats
    await this.passageModel.findByIdAndUpdate(passage_id, {
      $inc: { total_attempts: 1 },
    });

    // Update reading skill summary in profile (aggregate stats)
    try {
      await this.profileService.updateReadingStats(userId, {
        questionsAttempted: totalQuestions,
        questionsCorrect: correctCount,
        scorePercent,
        cefrLevel: passage.cefr_level,
        passageType: passage.reading_type,
        skillScores,
      });
    } catch (err) {
      this.logger.warn('[ReadingPractice] Failed to update reading profile stats:', err);
    }

    // Send event to outbox
    await this.outboxService.createEvent('user_queue', 'READING_COMPLETED', {
      event: 'READING_COMPLETED',
      user_id: userId,
      passage_id,
      domain: 'READING',
      xp_earned: correctCount * 10,
      score_percent: scorePercent,
    });

    // Queue AI job for wrong answers (async)
    const wrongAnswers = processedAnswers.filter(a => !a.is_correct);
    if (wrongAnswers.length > 0) {
      try {
        await this.outboxService.createEvent('ai_reading_explanation', 'PENDING', {
          user_id: userId,
          attempt_id: String(attempt._id),
          passage_id,
          passage_title: passage.title,
          passage_title_vi: passage.title_vi,
          reading_type: passage.reading_type,
          wrong_answers: wrongAnswers.map(w => {
            const q = questionMap.get(w.question_id);
            return {
              question_number: q?.question_number || 0,
              question_text: q?.question_text_en || '',
              question_text_vi: q?.question_text_vi || '',
              user_selected: w.user_answer,
              correct_answer: w.correct_answer,
              options: q?.question_data?.options || [],
              exercise_type: q?.exercise_type || 'READING_COMPREHENSION',
            };
          }),
          priority: wrongAnswers.length > 3 ? 'HIGH' : 'NORMAL',
        });
      } catch (err) {
        this.logger.warn('[ReadingPractice] Failed to queue AI explanation job:', err);
      }
    }

    // Build enhanced result response
    const contextInfo = await this.getContextInfo(passage.context_id);
    const skillBreakdown = this.buildSkillBreakdown(skillScores);
    const weakestSkill = this.findWeakestSkill(skillScores);
    const wrongAnswersData = wrongAnswers.map(w => {
      const q = questionMap.get(w.question_id);
      return {
        question_number: q?.question_number || 0,
        question_text: q?.question_text_en || '',
        exercise_type: q?.exercise_type || 'READING_COMPREHENSION',
        user_answer: w.user_answer,
        correct_answer: w.correct_answer,
        explanation: q?.question_data?.explanation || q?.explanation,
        explanation_vi: q?.question_data?.explanation_vi || q?.explanation_vi,
      } as WrongAnswerItemDto;
    });

    // Return enhanced result
    return {
      attempt_id: String(attempt._id),
      score_percent: scorePercent,
      correct_count: correctCount,
      total_questions: totalQuestions,
      time_spent_seconds: totalTime,
      passage_id,
      passage_title: passage.title,
      passage_title_vi: passage.title_vi,
      reading_type: passage.reading_type,
      cefr_level: passage.cefr_level,
      difficulty_level: passage.difficulty_level,
      context: contextInfo,
      skill_breakdown: skillBreakdown,
      wrong_answers: wrongAnswersData,
      wrong_count: wrongAnswers.length,
      ai_explanation_status: wrongAnswers.length > 0 ? 'PENDING' : null,
      weakest_skill: weakestSkill?.exercise_type,
      weakest_skill_vi: weakestSkill ? this.getExerciseTypeLabelVi(weakestSkill.exercise_type) : undefined,
      profile_updated: true,
    } as ReadingAttemptResultDto;
  }

  async getAttemptHistory(
    userId: string,
    passageId?: string,
    limit = 10,
  ) {
    const filter: Record<string, unknown> = {
      user_id: userId,
      status: 'COMPLETED',
    };
    if (passageId) filter.passage_id = passageId;

    return this.attemptModel
      .find(filter)
      .sort({ completed_at: -1 })
      .limit(limit)
      .exec();
  }

  @ValidateObjectId()
  async getAttemptById(attemptId: string) {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt)
      throw new NotFoundException(`Không tìm thấy kết quả ${attemptId}`);
    return attempt;
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  private checkAnswer(
    userAnswer: string,
    correctAnswer: string | undefined,
    alternativeAnswers: string[],
  ): boolean {
    // Handle undefined/null correct answer
    if (!correctAnswer || correctAnswer.trim() === '') {
      console.warn('[ReadingPractice] Question missing correct_answer:', { userAnswer, correctAnswer });
      return false;
    }

    const normalizedUser = (userAnswer || '').toLowerCase().trim();
    const normalizedCorrect = correctAnswer.toLowerCase().trim();

    if (normalizedUser === normalizedCorrect) return true;
    return alternativeAnswers.some(
      (alt: string) => alt && alt.toLowerCase().trim() === normalizedUser,
    );
  }

  // ============================================================================
  // HELPER METHODS - Context & Skill Analysis
  // ============================================================================

  /**
   * Get context info from context code
   */
  private async getContextInfo(contextCode?: string): Promise<ContextInfoDto | null> {
    if (!contextCode) return null;
    try {
      const context = await this.contextService.getContextByCode(contextCode);
      return {
        id: String(context._id),
        code: context.code,
        name_en: context.name_en,
        name_vi: context.name_vi,
        path_string: context.path_string,
        cefr_level: context.cefr_level,
      };
    } catch (err) {
      this.logger.warn(`[ReadingPractice] Context not found: ${contextCode}`);
      return null;
    }
  }

  /**
   * Build skill breakdown from skill scores
   */
  private buildSkillBreakdown(skillScores: Record<string, { correct: number; total: number }>): SkillBreakdownItemDto[] {
    return Object.entries(skillScores).map(([exerciseType, scores]) => {
      const percent = scores.total > 0 ? Math.round((scores.correct / scores.total) * 100) : 0;
      let status: 'excellent' | 'good' | 'needs_improvement';
      if (percent >= 80) status = 'excellent';
      else if (percent >= 60) status = 'good';
      else status = 'needs_improvement';

      return {
        exercise_type: exerciseType,
        label_en: this.getExerciseTypeLabelEn(exerciseType),
        label_vi: this.getExerciseTypeLabelVi(exerciseType),
        correct: scores.correct,
        total: scores.total,
        percent,
        status,
      };
    }).sort((a, b) => a.percent - b.percent); // Sort by weakest first
  }

  /**
   * Find weakest skill from scores
   */
  private findWeakestSkill(skillScores: Record<string, { correct: number; total: number }>): { exercise_type: string; percent: number } | null {
    let weakest: { exercise_type: string; percent: number } | null = null;

    for (const [exerciseType, scores] of Object.entries(skillScores)) {
      const percent = scores.total > 0 ? Math.round((scores.correct / scores.total) * 100) : 0;
      if (!weakest || percent < weakest.percent) {
        weakest = { exercise_type: exerciseType, percent };
      }
    }

    return weakest;
  }

  /**
   * Get exercise type label (English)
   */
  private getExerciseTypeLabelEn(exerciseType: string): string {
    const labels: Record<string, string> = {
      'MAIN_IDEA': 'Main Idea',
      'SPECIFIC_DETAIL': 'Specific Detail',
      'VOCABULARY_IN_CONTEXT': 'Vocabulary in Context',
      'INFERENCE': 'Inference',
      'SENTENCE_INSERTION': 'Sentence Insertion',
      'PARTS_OF_SPEECH': 'Parts of Speech',
      'VERB_TENSE': 'Verb Tense',
      'TASK_CONSTRAINTS': 'Task Constraints',
      'READING_COMPREHENSION': 'Reading Comprehension',
      'TEXT_COMPLETION': 'Text Completion',
      'INFO_MATCHING': 'Information Matching',
    };
    return labels[exerciseType] || exerciseType.replace(/_/g, ' ');
  }

  /**
   * Get exercise type label (Vietnamese)
   */
  private getExerciseTypeLabelVi(exerciseType: string): string {
    const labels: Record<string, string> = {
      'MAIN_IDEA': 'Ý chính',
      'SPECIFIC_DETAIL': 'Chi tiết cụ thể',
      'VOCABULARY_IN_CONTEXT': 'Từ vựng theo ngữ cảnh',
      'INFERENCE': 'Suy luận',
      'SENTENCE_INSERTION': 'Chèn câu',
      'PARTS_OF_SPEECH': 'Từ loại',
      'VERB_TENSE': 'Thì động từ',
      'TASK_CONSTRAINTS': 'Ràng buộc nhiệm vụ',
      'READING_COMPREHENSION': 'Đọc hiểu',
      'TEXT_COMPLETION': 'Hoàn thành đoạn văn',
      'INFO_MATCHING': 'Nối thông tin',
    };
    return labels[exerciseType] || exerciseType.replace(/_/g, ' ');
  }

  // ============================================================================
  // AI EXPLANATION METHODS
  // ============================================================================

  /**
   * Get AI explanation for a reading attempt
   * Creates a new explanation record if not exists (queued for async processing)
   */
  async getAIExplanation(userId: string, attemptId: string): Promise<{
    status: AIExplanationStatus;
    explanation?: ReadingAIExplanationDocument | null;
    retry_after_seconds?: number;
  }> {
    // Get the attempt first to get valid userId and wrong answers info
    let attempt = await this.attemptModel.findById(attemptId).lean();
    if (!attempt && userId && userId !== 'anonymous') {
      attempt = await this.attemptModel.findOne({
        _id: attemptId,
        user_id: userId,
      }).lean();
    }

    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy attempt ${attemptId}`);
    }

    const effectiveUserId = (userId && userId !== 'anonymous') ? userId : (attempt.user_id || 'anonymous');

    // Find existing explanation
    let explanation = await this.aiExplanationModel.findOne({
      attempt_id: attemptId,
    }).lean();

    // If explanation exists and is completed, return it
    if (explanation && explanation.status === AIExplanationStatus.COMPLETED) {
      return { status: explanation.status, explanation };
    }

    // If explanation exists and is still processing, return current status
    if (explanation && explanation.status === AIExplanationStatus.PROCESSING) {
      return {
        status: AIExplanationStatus.PROCESSING,
        explanation,
        retry_after_seconds: 5,
      };
    }

    // If explanation failed, allow retry (max 3 retries)
    if (explanation && explanation.status === AIExplanationStatus.FAILED) {
      if ((explanation.retry_count || 0) >= 3) {
        return {
          status: AIExplanationStatus.FAILED,
          explanation,
        };
      }
    }

    // Get passage info
    const passage = await this.passageModel.findById(attempt.passage_id).lean();
    if (!passage) {
      throw new NotFoundException(`Không tìm thấy passage`);
    }

    // Get questions for wrong answers
    const wrongAnswerIds = attempt.answers
      .filter((a: any) => !a.is_correct)
      .map((a: any) => a.question_id);

    const questions = await this.questionModel
      .find({
        _id: { $in: wrongAnswerIds },
        domain: 'READING',
      })
      .lean();

    const questionMap = new Map(questions.map((q: any) => [String(q._id), q]));

    const wrongAnswers = attempt.answers
      .filter((a: any) => !a.is_correct)
      .map((a: any) => {
        const q = questionMap.get(a.question_id);
        return {
          question_number: q?.question_number || 0,
          question_text: q?.question_text_en || '',
          question_text_vi: q?.question_text_vi || '',
          user_selected: a.user_answer,
          correct_answer: a.correct_answer,
          options: q?.question_data?.options || [],
          exercise_type: q?.exercise_type || 'READING_COMPREHENSION',
        };
      });

    // Update or create explanation record
    const priority = wrongAnswers.length > 3 ? 'HIGH' : 'NORMAL';

    if (explanation) {
      // Update existing record for retry
      explanation = await this.aiExplanationModel.findByIdAndUpdate(
        explanation._id,
        {
          status: AIExplanationStatus.PENDING,
          retry_count: (explanation.retry_count || 0) + 1,
          error_message: undefined,
        },
        { new: true },
      );
    } else {
      // Create new explanation record
      explanation = await this.aiExplanationModel.create({
        user_id: effectiveUserId,
        attempt_id: attemptId,
        passage_id: String(attempt.passage_id),
        passage_title: passage.title,
        passage_title_vi: passage.title_vi,
        reading_type: passage.reading_type,
        status: AIExplanationStatus.PENDING,
        priority,
        retry_count: 0,
        ai_result: null,
      });
    }

    // Queue for async processing
    await this.outboxService.createEvent('ai_reading_explanation', 'PENDING', {
      user_id: effectiveUserId,
      attempt_id: attemptId,
      explanation_id: String(explanation._id),
      passage_title: passage.title,
      passage_title_vi: passage.title_vi,
      reading_type: passage.reading_type,
      wrong_answers: wrongAnswers,
      priority,
    });

    return {
      status: AIExplanationStatus.PENDING,
      explanation,
      retry_after_seconds: 10,
    };
  }

  /**
   * Process AI explanation job (called by worker/consumer)
   * This method is called when the outbox event is processed
   */
  async processAIExplanationJob(job: {
    user_id: string;
    attempt_id: string;
    explanation_id: string;
    passage_title: string;
    passage_title_vi?: string;
    reading_type?: string;
    wrong_answers: Array<{
      question_number: number;
      question_text: string;
      question_text_vi?: string;
      user_selected: string;
      correct_answer: string;
      options: Array<{ key: string; text: string }>;
      exercise_type: string;
    }>;
    priority: string;
  }): Promise<void> {
    const { explanation_id, wrong_answers, passage_title, reading_type } = job;

    try {
      // Update status to processing
      await this.aiExplanationModel.findByIdAndUpdate(explanation_id, {
        status: AIExplanationStatus.PROCESSING,
      });

      // Call AI service (via HTTP - simplified for now)
      // In production, this would call the AI service endpoint
      const aiResult = await this.callAIForExplanation({
        test_title: passage_title,
        test_type: `Reading - ${reading_type || 'General'}`,
        wrong_questions: wrong_answers.map((w) => ({
          question_number: w.question_number,
          question_text: w.question_text,
          user_selected: w.user_selected,
          correct_answer: w.correct_answer,
          options: w.options,
        })),
      });

      // Update explanation with result
      await this.aiExplanationModel.findByIdAndUpdate(explanation_id, {
        status: AIExplanationStatus.COMPLETED,
        ai_result: aiResult,
        processed_at: new Date(),
        error_message: undefined,
      });

      this.logger.log(`[Reading] AI explanation completed for attempt ${job.attempt_id}`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`[Reading] AI explanation failed: ${errorMessage}`);

      await this.aiExplanationModel.findByIdAndUpdate(explanation_id, {
        status: AIExplanationStatus.FAILED,
        error_message: errorMessage,
      });
    }
  }

  /**
   * Call AI service for explanation
   * Makes HTTP call to AI service's explainTestErrors endpoint
   */
  private async callAIForExplanation(data: {
    test_title: string;
    test_type: string;
    wrong_questions: Array<{
      question_number: number;
      question_text: string;
      user_selected: string;
      correct_answer: string;
      options: Array<{ key: string; text: string }>;
    }>;
  }): Promise<any> {
    try {
      this.logger.log(`[Reading] Calling AI service at ${this.aiServiceUrl}/ai/evaluations/explain-test-errors`);

      const response = await this.httpService.axiosRef.post(
        `${this.aiServiceUrl}/ai/evaluations/explain-test-errors`,
        {
          test_title: data.test_title,
          test_type: data.test_type,
          wrong_questions: data.wrong_questions.map((q) => ({
            question_number: q.question_number,
            question_text: q.question_text,
            user_selected_answer: q.user_selected, // Map to AI service field name
            correct_answer: q.correct_answer,
          })),
        },
        {
          timeout: 60000, // 60 second timeout
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      if (response.data) {
        this.logger.log(`[Reading] AI explanation received successfully`);
        return response.data;
      }

      throw new Error('AI service returned empty response');
    } catch (error) {
      const err = error as any;
      const message = err.response?.data?.message || err.message || 'Unknown error';
      this.logger.error(`[Reading] AI service call failed: ${message}`);
      throw new Error(`AI service error: ${message}`);
    }
  }

  /**
   * Get user's AI explanation history
   */
  async getAIExplanationHistory(userId: string, limit = 10, page = 1): Promise<{
    items: ReadingAIExplanationDocument[];
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  }> {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.aiExplanationModel
        .find({ user_id: userId })
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.aiExplanationModel.countDocuments({ user_id: userId }),
    ]);

    return {
      items: items as ReadingAIExplanationDocument[],
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    };
  }
}
