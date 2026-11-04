import { grammarAnswer } from '@libs/common/src/utils/grammar-answer.util';
import { Injectable, NotFoundException, BadRequestException, Logger, Inject, forwardRef } from '@nestjs/common';
import { Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { PracticeSession, PracticeSessionModel } from '../schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptModel } from '../schemas/practice-attempt.schema';
import { GrammarKnowledge, GrammarKnowledgeModel } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { UserPracticeProfile, UserPracticeProfileModel } from '../schemas/user-practice-profile.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserWeaknessService } from './user-weakness.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { SessionStatus } from '../../common/enums';
import {
  CreateGrammarSessionDto,
  SubmitGrammarAnswerDto,
  SubmitGrammarSessionDto,
  GrammarTopicItemDto,
  GrammarLevelSummaryDto,
  GrammarSessionResponseDto,
  GrammarSessionResultDto,
} from '../dto/grammar-practice.dto';

import { OutboxService } from '@libs/common/src';

const CEFR_LEVEL_METADATA: Record<string, { display_name: string; meaning: string }> = {
  A1: { display_name: 'Beginner', meaning: 'Ngữ pháp nền tảng' },
  A2: { display_name: 'Elementary', meaning: 'Ngữ pháp giao tiếp cơ bản' },
  B1: { display_name: 'Intermediate', meaning: 'Ngữ pháp giao tiếp độc lập' },
  B2: { display_name: 'Upper-Intermediate', meaning: 'Cấu trúc phức tạp, diễn đạt chính xác' },
  C1: { display_name: 'Advanced', meaning: 'Cấu trúc nâng cao, sắc thái và văn viết' },
  C2: { display_name: 'Proficiency', meaning: 'Ngữ pháp thành thạo' },
};

@Injectable()
export class GrammarPracticeService {
  private readonly logger = new Logger(GrammarPracticeService.name);

  constructor(
    @InjectModel(PracticeItem.name) private readonly practiceItemModel: PracticeItemModel,
    @InjectModel(PracticeSession.name) private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name) private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(GrammarKnowledge.name) private readonly grammarModel: GrammarKnowledgeModel,
    @InjectModel(UserPracticeProfile.name) private readonly profileModel: UserPracticeProfileModel,
    private readonly profileService: UserPracticeProfileService,
    private readonly weaknessService: UserWeaknessService,
    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,
    private readonly outboxService: OutboxService,
  ) {}

  private async activeTopicIds(): Promise<string[]> {
    const rows = await this.grammarModel.find({}).lean().exec();
    return rows.filter(row => {
      const seen = new Set<string>(); let current: any = row;
      while (current) {
        const id = String(current._id); if (seen.has(id) || current.status !== 'ACTIVE') return false; seen.add(id);
        const parent = current.parent_id ? rows.find(item => String(item._id) === String(current.parent_id)) : current.parent_code ? rows.find(item => item.code === current.parent_code) : null;
        if ((current.parent_id || current.parent_code) && !parent) return false; current = parent;
      }
      return true;
    }).map(row => String(row._id));
  }
  // Session question_ids retain access to archived/soft-deleted content for grading/history.
  private sessionQuestion(id: string) { return this.practiceItemModel.collection.findOne({ _id: new Types.ObjectId(id), domain: { $in: ['GRAMMAR', 'VOCABULARY'] } }); }

  /**
   * Lấy danh sách 5 cấp độ ngữ pháp cùng tiến độ của người dùng
   */
  async getGrammarLevels(userId?: string): Promise<GrammarLevelSummaryDto[]> {
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const activeIds = await this.activeTopicIds();

    let userProfile: any = null;
    if (userId) {
      userProfile = await this.profileModel.findOne({ user_id: userId }).lean().exec();
    }

    const summaries: GrammarLevelSummaryDto[] = [];

    for (const lvl of levels) {
      const meta = CEFR_LEVEL_METADATA[lvl];
      const totalTopics = await this.grammarModel.countDocuments({
        cefr_level: lvl,
        _id: { $in: activeIds }, status: 'ACTIVE',
      });

      const levelStats = userProfile?.grammar?.by_level?.[lvl] || { total: 0, correct: 0 };
      const accuracyRate = levelStats.total > 0
        ? Math.round((levelStats.correct / levelStats.total) * 100)
        : 0;

      // Lấy số topic mà user đã từng luyện tập ít nhất 1 lần
      const userTopics = userProfile?.grammar?.by_topic || {};
      let completedTopics = 0;

      if (Object.keys(userTopics).length > 0) {
        const topicsInLevel = await this.grammarModel.find({ cefr_level: lvl, status: 'ACTIVE', _id: { $in: activeIds } }, { _id: 1 }).lean();
        const levelTopicIds = new Set(topicsInLevel.map((t: any) => t._id.toString()));
        for (const topicId of Object.keys(userTopics)) {
          if (levelTopicIds.has(topicId) && userTopics[topicId].total > 0) {
            completedTopics++;
          }
        }
      }

      const completionRate = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

      // Logic mở khóa: Cấp độ A1 luôn mở khóa mặc định
      // Các cấp độ sau: mở nếu level trước đó hoàn thành >= 80% chủ điểm VÀ >= 80% độ chính xác
      let isUnlocked = lvl === 'A1';
      if (lvl !== 'A1' && userProfile?.grammar?.level_progress?.[lvl]) {
        isUnlocked = userProfile.grammar.level_progress[lvl].is_unlocked;
      }

      summaries.push({
        level: lvl,
        display_name: meta.display_name,
        meaning: meta.meaning,
        is_unlocked: isUnlocked,
        total_topics: totalTopics,
        completed_topics: completedTopics,
        accuracy_rate: accuracyRate,
        completion_rate: completionRate,
      });
    }

    return summaries;
  }

  /**
   * Lấy danh sách chủ đề theo CEFR level
   */
  async getGrammarTopics(level?: string, userId?: string): Promise<GrammarTopicItemDto[]> {
    const filter: any = { status: 'ACTIVE', _id: { $in: await this.activeTopicIds() } };
    if (level) {
      filter.cefr_level = level.toUpperCase();
    }

    const topics = await this.grammarModel.find(filter).sort({ level: 1, code: 1 }).lean().exec();

    let userProfile: any = null;
    if (userId) {
      userProfile = await this.profileModel.findOne({ user_id: userId }).lean().exec();
    }

    const result: GrammarTopicItemDto[] = [];

    for (const t of topics) {
      const topicId = (t as any)._id.toString();
      const questionCount = await this.practiceItemModel.countDocuments({
        domain: { $in: ['GRAMMAR', 'VOCABULARY'] },
        grammar_knowledge_id: topicId, status: 'PUBLISHED', question_type: { $in: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'] },
      });

      const userTopicStats = userProfile?.grammar?.by_topic?.[topicId];
      const userAttempts = userTopicStats?.total || 0;
      const userAccuracy = userAttempts > 0
        ? Math.round((userTopicStats.correct / userAttempts) * 100)
        : 0;

      result.push({
        _id: topicId,
        code: t.code,
        name_en: t.name_en,
        name_vi: t.name_vi,
        category: t.category,
        cefr_level: t.cefr_level || level || 'A1',
        structure_pattern: t.structure_pattern,
        description_vi: t.description_vi,
        total_questions: questionCount,
        user_attempts: userAttempts,
        user_accuracy: userAccuracy,
        is_completed: userAttempts >= 6,
        is_unlocked: true,
      });
    }

    return result;
  }

  /**
   * Tạo phiên làm bài tập ngữ pháp mới
   */
  async createSession(userId: string | undefined, dto: CreateGrammarSessionDto): Promise<GrammarSessionResponseDto> {
    const { grammar_knowledge_id, cefr_level, question_count = 10 } = dto;

    const activeIds = await this.activeTopicIds();
    const query: any = { domain: { $in: ['GRAMMAR', 'VOCABULARY'] }, status: 'PUBLISHED', question_type: { $in: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'] }, grammar_knowledge_id: { $in: activeIds } };

    let topicNameEn = 'General Grammar Practice';
    let topicNameVi = 'Luyện tập Ngữ pháp';
    let sessionCefr = cefr_level || 'A1';

    if (grammar_knowledge_id) {
      if (!activeIds.includes(grammar_knowledge_id)) throw new BadRequestException('Chủ điểm ngữ pháp không tồn tại hoặc không hoạt động');
      query.grammar_knowledge_id = grammar_knowledge_id;
      const grammar = await this.grammarModel.findById(grammar_knowledge_id).lean().exec();
      if (grammar) {
        topicNameEn = grammar.name_en;
        topicNameVi = grammar.name_vi || grammar.name_en;
        sessionCefr = grammar.cefr_level || sessionCefr;
      }
    } else if (cefr_level) {
      query.cefr_level = cefr_level.toUpperCase();
      topicNameEn = `${cefr_level.toUpperCase()} Grammar Practice`;
      topicNameVi = `Luyện ngữ pháp ${cefr_level.toUpperCase()}`;
    }

    const availableItems = await this.practiceItemModel.find(query).lean().exec();

    // Ràng buộc tối thiểu 6 câu hỏi như quy tắc hệ thống
    if (availableItems.length < 6) {
      throw new BadRequestException(
        `Chủ đề này chỉ có ${availableItems.length} câu hỏi, không đủ tối thiểu 6 câu để tạo phiên luyện tập. Vui lòng chọn chủ đề khác.`,
      );
    }

    // Shuffle ngẫu nhiên và lấy số lượng câu hỏi
    const shuffled = [...availableItems].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(question_count, availableItems.length));
    const questionIds = selected.map((i: any) => i._id.toString());

    const effectiveUserId = userId || '';

    const session = await this.sessionModel.create({
      user_id: effectiveUserId,
      practice_mode: 'CONTEXT',
      domain: 'GRAMMAR',
      grammar_knowledge_id,
      cefr_level: sessionCefr,
      question_ids: questionIds,
      total_questions: selected.length,
      answered_questions: 0,
      correct_answers: 0,
      status: SessionStatus.IN_PROGRESS,
      started_at: new Date(),
    });

    const questions = selected.map((item: any, index: number) => {
      const qData = item.question_data || {};
      const options = (qData.options || []).map((opt: any) => ({
        key: opt.key,
        text: opt.text,
      }));

      return {
        question_index: index,
        question_id: item._id.toString(),
        question_type: item.question_type,
        exercise_type: item.exercise_type,
        question_text_en: item.question_text_en,
        question_text_vi: item.question_text_vi,
        instruction_en: item.instruction_en,
        instruction_vi: item.instruction_vi,
        options,
        ordering_items: qData.ordering_items || [],
        target_vocabularies: item.target_vocabularies || [],
      };
    });

    return {
      session_id: (session as any)._id.toString(),
      grammar_knowledge_id,
      topic_name_en: topicNameEn,
      topic_name_vi: topicNameVi,
      cefr_level: sessionCefr,
      total_questions: questions.length,
      questions,
    };
  }

  /**
   * Trả lời từng câu hỏi trong phiên (nếu tương tác trực tiếp)
   */
  async submitAnswer(userId: string | undefined, dto: SubmitGrammarAnswerDto) {
    const { session_id, question_index, answer } = dto;
    const session = await this.sessionModel.findById(session_id);
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const practiceItemId = session.question_ids?.[question_index];
    if (!practiceItemId) {
      throw new BadRequestException('Chỉ số câu hỏi không hợp lệ');
    }

    const practiceItem = await this.sessionQuestion(practiceItemId);
    if (!practiceItem) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const isCorrect = this.checkIsCorrect(practiceItem, answer);

    const answers = (session as any).answers || {};
    answers[question_index.toString()] = answer;

    const newAnsweredCount = Object.keys(answers).length;
    let newCorrectCount = 0;
    for (let i = 0; i < session.total_questions; i++) {
      const ans = answers[i.toString()];
      const itemId = session.question_ids?.[i];
      if (ans && itemId) {
        const item = await this.sessionQuestion(itemId);
        if (item && this.checkIsCorrect(item, ans)) {
          newCorrectCount++;
        }
      }
    }

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: newAnsweredCount,
      correct_answers: newCorrectCount,
    });

    return {
      success: true,
      is_correct: isCorrect,
    };
  }

  /**
   * Nộp toàn bộ bài tập ngữ pháp, tính điểm, cập nhật hồ sơ & lưu lỗi sai
   */
  async submitSession(userId: string | undefined, dto: SubmitGrammarSessionDto): Promise<GrammarSessionResultDto> {
    const { session_id, total_time_seconds = 0, skipped_indices = [] } = dto;

    const session = await this.sessionModel.findById(session_id).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const answers = {
      ...((session as any).answers || {}),
      ...(dto.answers || {}),
    };

    for (const idx of skipped_indices) {
      if (!answers[idx.toString()]) {
        answers[idx.toString()] = '__SKIPPED__';
      }
    }

    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;
    const details = [];

    const effectiveUserId = userId || (session as any).user_id || '';

    // Lấy thông tin topic name để gắn vào snapshot
    let topicNameVi = 'Luyện tập Ngữ pháp';
    if (session.grammar_knowledge_id) {
      const grammar = await this.grammarModel.findById(session.grammar_knowledge_id).lean().exec();
      if (grammar?.name_vi) topicNameVi = grammar.name_vi;
      else if (grammar?.name_en) topicNameVi = grammar.name_en;
    }

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()] || '__SKIPPED__';
      const practiceItemId = session.question_ids?.[i];
      if (!practiceItemId) continue;

      const practiceItem = await this.sessionQuestion(practiceItemId);
      if (!practiceItem) continue;

      const qData = practiceItem.question_data || {};
      const correctAnswer = this.extractCorrectAnswer(practiceItem);
      const isSkipped = !answer || answer === '__SKIPPED__';
      const isCorrect = !isSkipped && this.checkIsCorrect(practiceItem, answer);

      if (isSkipped) {
        skippedCount++;
      } else if (isCorrect) {
        correctCount++;
      } else {
        incorrectCount++;
      }

      details.push({
        question_index: i,
        question_id: practiceItemId,
        user_answer: isSkipped ? '' : answer,
        correct_answer: correctAnswer,
        is_correct: isCorrect,
        explanation: qData.explanation,
        explanation_vi: qData.explanation_vi || qData.explanation,
        target_vocabularies: practiceItem.target_vocabularies || [],
      });

      // Tạo PracticeAttempt
      const timePerQuestion = session.total_questions > 0
        ? Math.floor(total_time_seconds / session.total_questions)
        : 0;

      try {
        const attempt = await this.attemptModel.create({
          user_id: effectiveUserId,
          session_id: session_id,
          question_id: practiceItemId,
          domain: 'GRAMMAR',
          user_answer: isSkipped ? '' : answer,
          correct_answer: correctAnswer,
          is_correct: isCorrect,
          was_skipped: isSkipped,
          question_index: i,
          time_spent_seconds: timePerQuestion,
          classification_snapshot: {
            domain: 'GRAMMAR',
            exercise_type: practiceItem.exercise_type,
            cefr_level: practiceItem.cefr_level || session.cefr_level,
            grammar_knowledge_id: practiceItem.grammar_knowledge_id || session.grammar_knowledge_id,
          },
        });

        // 1. Cập nhật UserPracticeProfile
        if (effectiveUserId) {
          await this.profileService.updateProfileFromAttempt(effectiveUserId, attempt as any, isCorrect);
        }

        // 2. Tự động theo dõi điểm yếu (UserWeakness) cho Grammar & Context
        if (effectiveUserId) {
          const grammarKnowledgeId = practiceItem.grammar_knowledge_id || session.grammar_knowledge_id;
          if (grammarKnowledgeId) {
            await this.weaknessService.track({
              userId: effectiveUserId,
              weaknessType: 'grammar',
              targetId: grammarKnowledgeId.toString(),
              topicName: topicNameVi,
              isCorrect,
              cefrLevel: practiceItem.cefr_level || session.cefr_level,
            });
          }

          const contextId = practiceItem.context_id || session.context_id;
          if (contextId && contextId !== 'general') {
            await this.weaknessService.track({
              userId: effectiveUserId,
              weaknessType: 'context',
              targetId: contextId.toString(),
              isCorrect,
              cefrLevel: practiceItem.cefr_level || session.cefr_level,
            });
          }
        }

        // 3. Tự động lưu lỗi sai vào Mistake Vault (khi trả lời sai)
        if (!isCorrect && effectiveUserId) {
          await this.mistakeService.createMistake({
            user_id: effectiveUserId,
            question_id: practiceItemId,
            source_type: 'PRACTICE_SESSION',
            source_id: session_id,
            source_title: `Luyện tập ngữ pháp: ${topicNameVi}`,
            question_text: practiceItem.question_text_en || 'Grammar Question',
            question_text_vi: practiceItem.question_text_vi,
            options: (qData.options || []).map((o: any) => ({ key: o.key, text: o.text || '' })),
            question_type: practiceItem.question_type,
            ordering_items: qData.ordering_items || [],
            question_data: qData,
            user_answer: isSkipped ? '(Bỏ qua)' : answer,
            correct_answer: correctAnswer,
            explanation: qData.explanation,
            explanation_vi: qData.explanation_vi || qData.explanation,
            classification_snapshot: {
              domain: 'GRAMMAR',
              question_type: practiceItem.question_type,
              exercise_type: practiceItem.exercise_type,
              grammar_knowledge_id: practiceItem.grammar_knowledge_id || session.grammar_knowledge_id,
              cefr_level: practiceItem.cefr_level || session.cefr_level,
            },
            topic_name_vi: topicNameVi,
          });
        }
      } catch (err) {
        this.logger.error(`[GrammarSession] Lỗi ghi attempt / mistake câu ${i}:`, err);
      }
    }

    const totalQuestions = session.total_questions;
    const accuracyRate = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    // Cập nhật trạng thái session
    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: totalQuestions - skippedCount,
      correct_answers: correctCount,
      score_percent: accuracyRate,
      time_spent_seconds: total_time_seconds,
      status: SessionStatus.COMPLETED,
      completed_at: new Date(),
    });

    // Phát sự kiện outbox sang user_queue để gamification cập nhật streak & XP
    if (effectiveUserId) {
      try {
        await this.outboxService.createEvent('user_queue', 'GRAMMAR_COMPLETED', {
          event: 'GRAMMAR_COMPLETED',
          user_id: effectiveUserId,
          session_id,
          domain: 'GRAMMAR',
          grammar_knowledge_id: session.grammar_knowledge_id,
          xp_earned: correctCount * 5,
          duration_seconds: total_time_seconds || 0,
          accuracy_percent: accuracyRate,
          correct_count: correctCount,
          total_questions: totalQuestions,
          timestamp: new Date().toISOString(),
        });
      } catch (evtErr) {
        this.logger.warn(`[GrammarSession] Không thể gửi event GRAMMAR_COMPLETED sang user_queue: ${evtErr}`);
      }
    }

    return {
      session_id,
      total_questions: totalQuestions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      accuracy_rate: accuracyRate,
      total_time_seconds,
      details,
    };
  }

  /**
   * Helper kiểm tra đáp án đúng theo QuestionType
   */
  private checkIsCorrect(practiceItem: any, userAnswer: string): boolean {
    if (!userAnswer) return false;
    const qData = practiceItem.question_data || {};
    const normUserAns = grammarAnswer(userAnswer);

    // Multiple Choice
    if (practiceItem.question_type === 'MULTIPLE_CHOICE') {
      const options = qData.options || [];
      const correctOpt = options.find((o: any) => o.is_correct);
      if (correctOpt) {
        return normUserAns === grammarAnswer(correctOpt.key) || normUserAns === grammarAnswer(correctOpt.text);
      }
    }

    // Fill in the Blank
    if (practiceItem.question_type === 'FILL_BLANK' || practiceItem.question_type === 'SHORT_ANSWER') {
      const correct = grammarAnswer(qData.correct_answer);
      if (normUserAns === correct) return true;

      const alts = (qData.alternative_answers || []).map((a: string) => grammarAnswer(a));
      return alts.includes(normUserAns);
    }

    // Ordering / Sentence Reordering
    if (practiceItem.question_type === 'ORDERING') {
      const correct = grammarAnswer(qData.correct_answer);
      if (normUserAns === correct) return true;
    }

    return false;
  }

  /**
   * Helper trích xuất text đáp án đúng hiển thị cho user
   */
  private extractCorrectAnswer(practiceItem: any): string {
    const qData = practiceItem.question_data || {};
    if (practiceItem.question_type === 'MULTIPLE_CHOICE') {
      const options = qData.options || [];
      const correctOpt = options.find((o: any) => o.is_correct);
      return correctOpt ? `${correctOpt.key}. ${correctOpt.text}` : '';
    }
    return qData.correct_answer || (qData.alternative_answers || [])[0] || '';
  }

  /**
   * Lấy lịch sử các phiên làm bài ngữ pháp của người dùng
   */
  async getGrammarSessions(
    userId?: string,
    limit: number = 10,
    page: number = 1,
  ): Promise<{
    total: number;
    page: number;
    limit: number;
    items: Array<{
      session_id: string;
      practice_mode: string;
      grammar_knowledge_id?: string;
      topic_name_vi?: string;
      topic_name_en?: string;
      cefr_level?: string;
      total_questions: number;
      answered_questions: number;
      correct_answers: number;
      score_percent: number;
      time_spent_seconds: number;
      status: string;
      started_at?: Date;
      completed_at?: Date;
    }>;
  }> {
    if (!userId) {
      return { total: 0, page, limit, items: [] };
    }

    const skip = (Math.max(1, page) - 1) * limit;
    const filter = {
      user_id: userId,
      domain: 'GRAMMAR',
      isDeleted: { $ne: true },
    };

    const [total, sessions] = await Promise.all([
      this.sessionModel.countDocuments(filter),
      this.sessionModel
        .find(filter)
        .sort({ completed_at: -1, created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    const topicIds = [
      ...new Set(
        sessions.map((s: any) => s.grammar_knowledge_id).filter(Boolean),
      ),
    ];

    const grammars =
      topicIds.length > 0
        ? await this.grammarModel.find({ _id: { $in: topicIds } }).lean().exec()
        : [];
    const grammarMap = new Map<any, any>(grammars.map((g) => [g._id.toString(), g]));

    const items = sessions.map((s: any) => {
      const g = s.grammar_knowledge_id
        ? grammarMap.get(s.grammar_knowledge_id.toString())
        : null;
      return {
        session_id: s._id.toString(),
        practice_mode: s.practice_mode,
        grammar_knowledge_id: s.grammar_knowledge_id,
        topic_name_vi: g?.name_vi || g?.name_en || 'Luyện tập Ngữ pháp',
        topic_name_en: g?.name_en || 'Grammar Practice',
        cefr_level: s.cefr_level || g?.cefr_level || 'A1',
        total_questions: s.total_questions || 0,
        answered_questions: s.answered_questions || 0,
        correct_answers: s.correct_answers || 0,
        score_percent: s.score_percent || 0,
        time_spent_seconds: s.time_spent_seconds || 0,
        status: s.status,
        started_at: s.started_at,
        completed_at: s.completed_at,
      };
    });

    return { total, page, limit, items };
  }
}
