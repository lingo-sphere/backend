/**
 * @file mistake.service.ts
 * @description Service quản lý mistakes - lưu câu sai từ Course Test
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserMistake, UserMistakeModel } from '../schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeQuestion, PracticeQuestionModel } from '../../core/schemas/practice-question.schema';

@Injectable()
export class MistakeService {
  constructor(
    @InjectModel(UserMistake.name) private readonly mistakeModel: UserMistakeModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    @InjectModel(PracticeQuestion.name) private readonly questionModel: PracticeQuestionModel,
  ) { }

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
          topic_name_vi, status: 'NEED_PRACTICE', first_mistake_at: existing.first_mistake_at || new Date(),
          last_reviewed_at: new Date(), next_due_at: new Date()
        },
        $inc: { total_practice_attempts: 1 }
      }, { new: true });
    }

    return this.mistakeModel.create({
      user_id: userId, question_id, source_type, source_id, source_title, question_text, question_text_vi,
      options, user_answer, correct_answer, explanation, explanation_vi, classification_snapshot, topic_tags,
      topic_name_vi, difficulty_level, cefr_level, status: 'NEED_PRACTICE', first_mistake_at: new Date(),
      last_reviewed_at: new Date(), next_due_at: new Date(),
    });
  }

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

  async getDueMistakes(userId: string, limit = 20) {
    const now = new Date();
    return this.mistakeModel.find({
      user_id: userId, status: { $in: ['NEED_PRACTICE', 'PRACTICING'] },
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

  async markAsPracticed(userId: string, mistakeId: string, isCorrect: boolean) {
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false }).exec();
    if (!mistake) throw new NotFoundException('Không tìm thấy mistake');
    const updateData: Record<string, unknown> = { last_reviewed_at: new Date(), $inc: { total_practice_attempts: 1 } };
    if (isCorrect) {
      updateData.consecutive_correct = mistake.consecutive_correct + 1;
      updateData.total_practice_correct = mistake.total_practice_correct + 1;
      updateData.accuracy_rate = (mistake.total_practice_correct + 1) / (mistake.total_practice_attempts + 1) * 100;
      if (mistake.consecutive_correct + 1 > mistake.best_streak) updateData.best_streak = mistake.consecutive_correct + 1;
      if (mistake.consecutive_correct + 1 >= 3) { updateData.status = 'MASTERED'; updateData.next_due_at = null; }
      else { updateData.next_due_at = this.calculateNextDueDate(mistake.consecutive_correct + 1); }
    } else {
      updateData.consecutive_correct = 0;
      updateData.status = 'NEED_PRACTICE';
      updateData.next_due_at = new Date();
    }
    return this.mistakeModel.findByIdAndUpdate(mistakeId, updateData, { new: true });
  }

  async updateMistakeStatus(userId: string, mistakeId: string, status: string) {
    return this.mistakeModel.findOneAndUpdate({ _id: mistakeId, user_id: userId, isDeleted: false }, { $set: { status } }, { new: true });
  }

  async deleteMistake(userId: string, mistakeId: string) {
    return this.mistakeModel.findOneAndUpdate({ _id: mistakeId, user_id: userId }, { $set: { isDeleted: true, deletedAt: new Date() } });
  }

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

  private calculateNextDueDate(consecutiveCorrect: number): Date {
    const now = new Date();
    const intervals = [0, 0, 1, 3, 7, 14, 30];
    const days = intervals[Math.min(consecutiveCorrect, intervals.length - 1)];
    now.setDate(now.getDate() + days);
    return now;
  }
}
