/**
 * @file mistake.service.ts
 * @description Service quản lý mistakes - lưu câu sai từ Course Test
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { UserMistake, UserMistakeModel, MistakeStatus } from '../schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel, SrsContentType } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeQuestion, PracticeQuestionModel } from '../../core/schemas/practice-question.schema';

@Injectable()
export class MistakeService {
  constructor(
    @InjectModel(UserMistake.name) private readonly mistakeModel: UserMistakeModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    @InjectModel(PracticeQuestion.name) private readonly questionModel: PracticeQuestionModel,
  ) { }

  // ============================================================================
  // CREATE & RECORD
  // ============================================================================

  async createMistake(data: {
    user_id: string; question_id: string; source_type: string; source_id?: string; source_title?: string;
    question_text: string; question_text_vi?: string; options?: Array<{ key: string; text: string }>;
    user_answer: string; correct_answer: string; explanation?: string; explanation_vi?: string;
    classification_snapshot: {
      domain: string; question_type?: string; exercise_type?: string; context_path: string[];
      context_id?: string; grammar_knowledge_id?: string; grammar_structure?: string; cefr_level?: string;
      passage_id?: string; exercise_id?: string;
    };
    topic_tags?: string[]; topic_name_vi?: string; difficulty_level?: string; cefr_level?: string;
  }) {
    const { user_id: userId, question_id, source_type, source_id, source_title, question_text, question_text_vi,
      options, user_answer, correct_answer, explanation, explanation_vi, classification_snapshot,
      topic_tags = [], topic_name_vi, difficulty_level, cefr_level } = data;

    const existing = await this.mistakeModel.findOne({ user_id: userId, question_id, isDeleted: false }).exec();
    if (existing) {
      return this.mistakeModel.findByIdAndUpdate(existing._id, {
        $set: {
          user_answer, correct_answer, explanation, explanation_vi, classification_snapshot, topic_tags,
          topic_name_vi, status: MistakeStatus.NEED_PRACTICE, first_mistake_at: existing.first_mistake_at || new Date(),
          last_reviewed_at: new Date(), next_due_at: new Date()
        },
        $inc: { total_practice_attempts: 1 }
      }, { new: true });
    }

    return this.mistakeModel.create({
      user_id: userId, question_id, source_type, source_id, source_title, question_text, question_text_vi,
      options, user_answer, correct_answer, explanation, explanation_vi, classification_snapshot, topic_tags,
      topic_name_vi, difficulty_level, cefr_level, status: MistakeStatus.NEED_PRACTICE, first_mistake_at: new Date(),
      last_reviewed_at: new Date(), next_due_at: new Date(),
    });
  }

  async recordBatchMistakes(userId: string, mistakes: Array<{
    question_id: string; source_type: string; source_id?: string; source_title?: string;
    question_text: string; options?: Array<{ key: string; text: string }>;
    user_answer: string; correct_answer: string; explanation?: string;
    topic_tags?: string[]; topic_name_vi?: string; difficulty_level?: string;
  }>) {
    if (!mistakes || mistakes.length === 0) {
      return { recorded_count: 0 };
    }

    let recordedCount = 0;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

    for (const item of mistakes) {
      const existing = await this.mistakeModel.findOne({
        user_id: userId,
        question_id: item.question_id,
        isDeleted: false,
      });

      if (existing) {
        let scheduleId = existing.srs_schedule_id;
        if (scheduleId) {
          await this.srsModel.findByIdAndUpdate(scheduleId, {
            $set: {
              interval_days: 1,
              repetitions: 0,
              due_at: tomorrow,
              due_type: 'NEW',
              status: 'PENDING',
            },
          });
        }

        await this.mistakeModel.findByIdAndUpdate(existing._id, {
          $set: {
            user_answer: item.user_answer,
            correct_answer: item.correct_answer,
            explanation: item.explanation || existing.explanation,
            topic_tags: item.topic_tags?.length ? item.topic_tags : existing.topic_tags,
            topic_name_vi: item.topic_name_vi || existing.topic_name_vi,
            difficulty_level: item.difficulty_level || existing.difficulty_level,
            consecutive_correct: 0,
            status: MistakeStatus.NEED_PRACTICE,
            last_reviewed_at: new Date(),
            next_due_at: tomorrow,
          },
        });
        recordedCount++;
      } else {
        const srsRecord = await this.srsModel.create({
          user_id: userId,
          content_type: SrsContentType.MISTAKE,
          content_id: item.question_id,
          due_at: tomorrow,
          due_type: 'NEW',
          interval_days: 1,
          repetitions: 0,
          ease_factor: 2.5,
          lapses: 0,
          status: 'PENDING',
        });

        await this.mistakeModel.create({
          user_id: userId,
          question_id: item.question_id,
          source_type: item.source_type,
          source_id: item.source_id,
          source_title: item.source_title || 'Bài kiểm tra',
          question_text: item.question_text,
          options: item.options,
          user_answer: item.user_answer,
          correct_answer: item.correct_answer,
          explanation: item.explanation || '',
          topic_tags: item.topic_tags || [],
          topic_name_vi: item.topic_name_vi || 'Ngữ pháp chung',
          difficulty_level: item.difficulty_level || 'INTERMEDIATE',
          srs_schedule_id: srsRecord._id.toString(),
          consecutive_correct: 0,
          status: MistakeStatus.NEED_PRACTICE,
          next_due_at: tomorrow,
        });
        recordedCount++;
      }
    }

    return { recorded_count: recordedCount };
  }

  // ============================================================================
  // GET METHODS
  // ============================================================================

  async getUserMistakes(userId: string, options?: {
    status?: string; domain?: string; grammar_knowledge_id?: string; context_id?: string; limit?: number; page?: number;
  }) {
    const { status, domain, grammar_knowledge_id, context_id, limit = 20, page = 1 } = options || {};
    const filter: Record<string, unknown> = { user_id: userId, isDeleted: false };
    if (status) filter.status = status;
    if (domain) filter['classification_snapshot.domain'] = domain;
    if (grammar_knowledge_id) filter['classification_snapshot.grammar_knowledge_id'] = grammar_knowledge_id;
    if (context_id) filter['classification_snapshot.context_id'] = context_id;
    const skip = (page - 1) * limit;
    const [mistakes, total] = await Promise.all([
      this.mistakeModel.find(filter).skip(skip).limit(limit).sort({ next_due_at: 1 }).exec(),
      this.mistakeModel.countDocuments(filter).exec(),
    ]);
    return { mistakes, pagination: { total, page, limit, total_pages: Math.ceil(total / limit) } };
  }

  async getMyMistakes(userId: string, query: { page?: number; limit?: number; status?: string; tag?: string; is_due?: boolean }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { user_id: userId, isDeleted: false };

    if (query.status && query.status !== 'ALL') {
      filter.status = query.status;
    }

    if (query.tag) {
      filter.topic_tags = query.tag;
    }

    if (query.is_due) {
      filter.next_due_at = { $lte: new Date() };
      filter.status = { $ne: MistakeStatus.MASTERED };
    }

    const [items, total, dueCount, practicingCount, masteredCount, topicAggregation] = await Promise.all([
      this.mistakeModel.find(filter).sort({ next_due_at: 1, created_at: -1 }).skip(skip).limit(limit).lean().exec(),
      this.mistakeModel.countDocuments(filter),
      this.mistakeModel.countDocuments({
        user_id: userId,
        next_due_at: { $lte: new Date() },
        status: { $ne: MistakeStatus.MASTERED },
      }),
      this.mistakeModel.countDocuments({
        user_id: userId,
        status: { $in: [MistakeStatus.NEED_PRACTICE, MistakeStatus.PRACTICING] },
      }),
      this.mistakeModel.countDocuments({
        user_id: userId,
        status: MistakeStatus.MASTERED,
      }),
      this.mistakeModel.aggregate([
        { $match: { user_id: userId, status: { $ne: MistakeStatus.MASTERED } } },
        { $group: { _id: '$topic_name_vi', count: { $sum: 1 }, tag: { $first: '$topic_tags' } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const topicGroups = topicAggregation.map((t) => ({
      topic_name: t._id || 'Chủ đề khác',
      count: t.count,
      tag: Array.isArray(t.tag) && t.tag.length > 0 ? t.tag[0] : (t._id as string),
    }));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
      stats: {
        total_due_today: dueCount,
        total_practicing: practicingCount,
        total_mastered: masteredCount,
        total_all: total,
      },
      topic_groups: topicGroups,
    };
  }

  async getDueMistakes(userId: string, limit = 20) {
    const now = new Date();
    return this.mistakeModel.find({
      user_id: userId, status: { $in: [MistakeStatus.NEED_PRACTICE, MistakeStatus.PRACTICING] },
      next_due_at: { $lte: now }, isDeleted: false
    }).limit(limit).sort({ next_due_at: 1 }).exec();
  }

  async getMistakesByDomain(userId: string, domain: string) {
    return this.mistakeModel.find({ user_id: userId, 'classification_snapshot.domain': domain, isDeleted: false })
      .sort({ created_at: -1 }).exec();
  }

  async getMistakesByGrammar(userId: string, grammarKnowledgeId: string) {
    return this.mistakeModel.find({ user_id: userId, 'classification_snapshot.grammar_knowledge_id': grammarKnowledgeId, isDeleted: false })
      .sort({ created_at: -1 }).exec();
  }

  async getMistakeStats(userId: string) {
    const stats = await this.mistakeModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const domainStats = await this.mistakeModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$classification_snapshot.domain', count: { $sum: 1 }, avg_accuracy: { $avg: '$accuracy_rate' } } },
    ]);
    return {
      by_status: stats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
      by_domain: domainStats.reduce((acc, s) => ({ ...acc, [s._id]: { count: s.count, avg_accuracy: s.avg_accuracy } }), {})
    };
  }

  // ============================================================================
  // UPDATE & REVIEW
  // ============================================================================

  async markAsPracticed(userId: string, mistakeId: string, isCorrect: boolean) {
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false }).exec();
    if (!mistake) throw new NotFoundException('Không tìm thấy mistake');
    const updateData: Record<string, unknown> = { last_reviewed_at: new Date(), $inc: { total_practice_attempts: 1 } };
    if (isCorrect) {
      updateData.consecutive_correct = mistake.consecutive_correct + 1;
      updateData.total_practice_correct = mistake.total_practice_correct + 1;
      updateData.accuracy_rate = (mistake.total_practice_correct + 1) / (mistake.total_practice_attempts + 1) * 100;
      if (mistake.consecutive_correct + 1 > mistake.best_streak) updateData.best_streak = mistake.consecutive_correct + 1;
      if (mistake.consecutive_correct + 1 >= 3) { updateData.status = MistakeStatus.MASTERED; updateData.next_due_at = null; }
      else { updateData.next_due_at = this.calculateNextDueDate(mistake.consecutive_correct + 1); }
    } else {
      updateData.consecutive_correct = 0;
      updateData.status = MistakeStatus.NEED_PRACTICE;
      updateData.next_due_at = new Date();
    }
    return this.mistakeModel.findByIdAndUpdate(mistakeId, updateData, { new: true });
  }

  @ValidateObjectId()
  async reviewMistake(userId: string, mistakeId: string, dto: { is_correct: boolean }) {
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false });
    if (!mistake) {
      throw new NotFoundException(`Không tìm thấy câu hỏi sai cho ID: ${mistakeId}`);
    }

    let consecutiveCorrect = mistake.consecutive_correct || 0;
    let newStatus = mistake.status;
    let nextDueAt: Date;

    if (dto.is_correct) {
      consecutiveCorrect += 1;
      if (consecutiveCorrect >= 3) {
        newStatus = MistakeStatus.MASTERED;
        nextDueAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      } else {
        newStatus = MistakeStatus.PRACTICING;
        const intervalDays = consecutiveCorrect === 1 ? 3 : 7;
        nextDueAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);
      }
    } else {
      consecutiveCorrect = 0;
      newStatus = MistakeStatus.NEED_PRACTICE;
      nextDueAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }

    const updated = await this.mistakeModel.findByIdAndUpdate(
      mistakeId,
      {
        $set: {
          consecutive_correct: consecutiveCorrect,
          status: newStatus,
          last_reviewed_at: new Date(),
          next_due_at: nextDueAt,
        },
      },
      { new: true },
    );

    return {
      message: dto.is_correct
        ? newStatus === MistakeStatus.MASTERED
          ? 'Tuyệt vời! Bạn đã làm chủ hoàn toàn câu hỏi này!'
          : `Làm đúng! Tiến độ: ${consecutiveCorrect}/3 lần liên tiếp.`
        : 'Chưa chính xác, câu này sẽ được lên lịch ôn lại vào ngày mai.',
      is_correct: dto.is_correct,
      consecutive_correct: consecutiveCorrect,
      status: newStatus,
      next_due_at: nextDueAt,
      mistake: updated,
    };
  }

  async updateMistakeStatus(userId: string, mistakeId: string, status: string) {
    return this.mistakeModel.findOneAndUpdate({ _id: mistakeId, user_id: userId, isDeleted: false }, { $set: { status } }, { new: true });
  }

  // ============================================================================
  // PRACTICE QUESTIONS
  // ============================================================================

  async getPracticeQuestionsForMistakes(userId: string, limit = 10) {
    const dueMistakes = await this.getDueMistakes(userId, limit);
    const questions = [];
    for (const mistake of dueMistakes) {
      const classification = mistake.classification_snapshot;
      const similarQuestions = await this.questionModel.find({
        status: 'PUBLISHED', domain: classification.domain,
        ...(classification.grammar_knowledge_id && { grammar_knowledge_id: classification.grammar_knowledge_id }),
        ...(classification.context_id && { context_id: classification.context_id }),
      }).where('_id').ne(mistake.question_id).limit(5).select('-question_data.options.is_correct').exec();
      questions.push({ mistake, similar_questions: similarQuestions });
    }
    return questions;
  }

  async getTopicDrillQuestions(userId: string, tag: string, limit = 10) {
    const cleanTag = (tag || '').trim();
    const queryLimit = Math.min(30, Math.max(5, Number(limit) || 10));

    const filter: Record<string, unknown> = {
      isDeleted: { $ne: true },
    };

    if (cleanTag) {
      filter.$or = [
        { topic_id: cleanTag },
        { domain: { $regex: new RegExp(cleanTag, 'i') } },
        { tags: { $in: [cleanTag] } },
        { question_text_en: { $regex: new RegExp(cleanTag, 'i') } },
      ];
    }

    const questions = await this.questionModel
      .find(filter)
      .limit(queryLimit)
      .lean()
      .exec();

    return {
      topic: cleanTag,
      total_found: questions.length,
      questions: questions.map((q) => ({
        _id: q._id,
        question_text: (q as any).question_text_en,
        question_text_vi: (q as any).question_text_vi,
        options: (q as any).question_data?.options || [],
        correct_answer: (q as any).question_data?.correct_answer || '',
        explanation: (q as any).question_data?.explanation || '',
        difficulty_level: q.difficulty_level,
        domain: q.domain,
      })),
    };
  }

  // ============================================================================
  // DELETE
  // ============================================================================

  async deleteMistake(userId: string, mistakeId: string) {
    return this.mistakeModel.findOneAndUpdate({ _id: mistakeId, user_id: userId }, { $set: { isDeleted: true, deletedAt: new Date() } });
  }

  // ============================================================================
  // HELPERS
  // ============================================================================

  private calculateNextDueDate(consecutiveCorrect: number): Date {
    const now = new Date();
    const intervals = [0, 0, 1, 3, 7, 14, 30];
    const days = intervals[Math.min(consecutiveCorrect, intervals.length - 1)];
    now.setDate(now.getDate() + days);
    return now;
  }
}
