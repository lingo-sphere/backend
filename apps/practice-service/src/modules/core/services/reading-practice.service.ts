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

import { Injectable, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { ReadingPassage, ReadingPassageModel } from '../schemas/reading-passage.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ReadingAttempt, ReadingAttemptModel } from '../schemas/reading-attempt.schema';
import {
  CreateReadingPassageDto,
  SubmitReadingAttemptDto,
} from '../dto/reading.dto';
import { QuestionType } from '../../common/enums';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { MistakeService } from '../../mistakes/services/mistake.service';

@Injectable()
export class ReadingPracticeService {
  constructor(
    @InjectModel(ReadingPassage.name)
    private readonly passageModel: ReadingPassageModel,
    @InjectModel(PracticeItem.name)
    private readonly questionModel: PracticeItemModel,
    @InjectModel(ReadingAttempt.name)
    private readonly attemptModel: ReadingAttemptModel,
    private readonly outboxService: OutboxService,
    private readonly profileService: UserPracticeProfileService,
    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,
  ) {}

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
      .map((ans: any) => {
        const question = questionMap.get(ans.question_id);
        if (!question) return null;

        // Lấy correct_answer từ question_data (PracticeItem format)
        const correctAnswer =
          question.question_data?.correct_answer || question.correct_answer;
        const alternativeAnswers =
          question.question_data?.alternative_answers ||
          question.alternative_answers ||
          [];

        const isCorrect = this.checkAnswer(
          ans.user_answer,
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
          user_answer: ans.user_answer,
          correct_answer: correctAnswer,
          is_correct: isCorrect,
          time_spent_seconds: ans.time_spent_seconds,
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

      // Update User Practice Profile Analytics
      try {
        await this.profileService.updateProfileFromAttempt(userId, {
          domain: 'READING',
          is_correct: ans.is_correct,
          exercise_type: question.exercise_type || 'READING_COMPREHENSION',
          context_id: question.context_id || passage.context_id,
          cefr_level: question.cefr_level || passage.cefr_level,
          time_spent_seconds: ans.time_spent_seconds,
        } as any, ans.is_correct);
      } catch (err) {
        // Silently handle profile update error to not block attempt submission
      }

      // If wrong, record into Mistake Vault (SRS)
      if (!ans.is_correct && this.mistakeService) {
        try {
          await this.mistakeService.createMistake({
            user_id: userId,
            domain: 'READING',
            question_id: String(question._id),
            user_answer: ans.user_answer,
            is_correct: false,
            question_type: question.question_type || QuestionType.MULTIPLE_CHOICE,
            exercise_type: question.exercise_type || 'READING_COMPREHENSION',
            topic_name_vi: passage.title_vi || passage.title || 'Bài tập Đọc hiểu',
            explanation: question.question_data?.explanation || question.explanation,
            explanation_vi: question.question_data?.explanation_vi || question.explanation_vi,
            options: question.question_data?.options || [],
            question_text_en: question.question_text_en || question.instruction_en || '',
            question_text_vi: question.question_text_vi || question.instruction_vi || '',
            correct_answer: ans.correct_answer,
            classification_snapshot: {
              domain: 'READING',
              question_type: question.question_type || QuestionType.MULTIPLE_CHOICE,
              exercise_type: question.exercise_type || 'READING_COMPREHENSION',
              context_id: question.context_id || passage.context_id,
              cefr_level: question.cefr_level || passage.cefr_level,
              passage_id: String(passage._id),
            },
          } as any);
        } catch (err) {
          // Silently log error, do not fail attempt submission
        }
      }
    }

    // Update passage stats
    await this.passageModel.findByIdAndUpdate(passage_id, {
      $inc: { total_attempts: 1 },
    });

    // Send event to outbox
    await this.outboxService.createEvent('user_queue', 'READING_COMPLETED', {
      event: 'READING_COMPLETED',
      user_id: userId,
      passage_id,
      domain: 'READING',
      xp_earned: correctCount * 10,
      score_percent: scorePercent,
    });

    return attempt;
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
    correctAnswer: string,
    alternativeAnswers: string[],
  ): boolean {
    const normalizedUser = userAnswer.toLowerCase().trim();
    const normalizedCorrect = correctAnswer.toLowerCase().trim();

    if (normalizedUser === normalizedCorrect) return true;
    return alternativeAnswers.some(
      (alt: string) => alt.toLowerCase().trim() === normalizedUser,
    );
  }
}
