import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { RedisService, ValidateObjectId } from '@libs/common/src';
import { parseCsvFilter } from '@libs/common/src/utils/multi-filter.util';
import { ReadingPassage, ReadingPassageModel } from '../schemas/reading-passage.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { CreateReadingPassageDto, SubmitReadingAttemptDto } from '../dto/reading.dto';
import { ContextService } from '../../taxonomy/services/context.service';
import { ReadingAdminService } from './reading-admin.service';
import { SaveReadingAdminDto } from '../dto/reading-admin.dto';
import { ReadingSessionsService } from './reading-sessions.service';
import { ReadingExplanationService } from './reading-explanation.service';

@Injectable()
export class ReadingPracticeService {
  constructor(
    @InjectModel(ReadingPassage.name) private readonly passageModel: ReadingPassageModel,
    @InjectModel(PracticeItem.name) private readonly questionModel: PracticeItemModel,
    private readonly adminService: ReadingAdminService,
    private readonly contextService: ContextService,
    private readonly sessionsService: ReadingSessionsService,
    private readonly explanationsService: ReadingExplanationService,
    private readonly redisService: RedisService,
  ) {}

  async createPassage(dto: CreateReadingPassageDto, creatorId?: string) {
    const { creator_id, ...data } = dto;
    return this.adminService.save(null, { ...data, reading_type: dto.reading_type || 'PART_7', status: 'DRAFT', questions: [] } as SaveReadingAdminDto, creatorId);
  }

  async getAllPassages(options?: {
    context_id?: string;
    grammar_knowledge_id?: string;
    reading_type?: string;
    difficulty_level?: string;
    cefr_level?: string;
    limit?: number;
    page?: number;
  }) {
    const {
      context_id,
      grammar_knowledge_id,
      reading_type,
      difficulty_level,
      cefr_level,
      limit = 20,
      page = 1,
    } = options || {};

    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const cacheKey = `practice:cache:reading:list:${context_id || ''}:${grammar_knowledge_id || ''}:${reading_type || ''}:${difficulty_level || ''}:${cefr_level || ''}:${safeLimit}:${safePage}`;
    const cached = await this.redisService.get<any>(cacheKey);
    if (cached) return cached;

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    const requestedContexts = parseCsvFilter(context_id);
    if (requestedContexts.length) {
      const descendantGroups = await Promise.all(
        requestedContexts.map(async (rawId) => {
          const context = /^[a-f\d]{24}$/i.test(rawId)
            ? await this.contextService.getContextById(rawId)
            : await this.contextService.getContextByCode(rawId);
          if (!context) return [];
          return this.contextService.getContextDescendantIds(String(context._id));
        }),
      );
      const uniqueIds = Array.from(new Set(descendantGroups.flat()));
      if (!uniqueIds.length) {
        if (requestedContexts.length === 1) {
          throw new NotFoundException('Không tìm thấy chủ đề');
        }
        return {
          passages: [],
          pagination: { total: 0, page: safePage, limit: safeLimit, total_pages: 0 },
        };
      }
      filter.context_id = { $in: uniqueIds };
    }
    const requestedGrammarIds = parseCsvFilter(grammar_knowledge_id);
    if (requestedGrammarIds.length) {
      const grammarCandidates = requestedGrammarIds.flatMap((id) =>
        Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
      );
      const passageIds = await this.questionModel.distinct('passage_id', {
        domain: 'READING',
        status: 'PUBLISHED',
        isDeleted: { $ne: true },
        grammar_knowledge_id: { $in: grammarCandidates },
      });
      const validPassageObjectIds = passageIds
        .map((id) => String(id))
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (!validPassageObjectIds.length) {
        const emptyResult = {
          passages: [],
          pagination: { total: 0, page: safePage, limit: safeLimit, total_pages: 0 },
        };
        await this.redisService.set(cacheKey, emptyResult, 120);
        return emptyResult;
      }
      filter._id = { $in: validPassageObjectIds };
    }
    if (reading_type) filter.reading_type = reading_type;
    if (difficulty_level) filter.difficulty_level = difficulty_level;
    if (cefr_level) filter.cefr_level = cefr_level;

    const skip = (safePage - 1) * safeLimit;

    const [passages, total] = await Promise.all([
      this.passageModel
        .find(filter)
        .skip(skip)
        .limit(safeLimit)
        .sort({ created_at: -1, _id: -1 })
        .lean()
        .exec(),
      this.passageModel.countDocuments(filter).exec(),
    ]);

    const ids = passages.map(row => String(row._id));
    const counts = ids.length ? await this.questionModel.aggregate([{ $match: { domain: 'READING', passage_id: { $in: ids }, status: 'PUBLISHED', isDeleted: { $ne: true } } }, { $group: { _id: '$passage_id', count: { $sum: 1 } } }]) : [];
    const countMap = new Map(counts.map(row => [String(row._id), row.count]));
    const result = {
      passages: passages.map(row => ({ ...row, question_count: countMap.get(String(row._id)) || 0 })),
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        total_pages: Math.ceil(total / safeLimit),
      },
    };
    await this.redisService.set(cacheKey, result, 120);
    return result;
  }

  @ValidateObjectId()
  async getPassageById(id: string) {
    const passage = await this.passageModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
    if (!passage) throw new NotFoundException(`Không tìm thấy bài đọc ${id}`);

    // Lấy câu hỏi từ PracticeItem (domain = READING)
    const questions = await this.questionModel
      .find({
        domain: 'READING',
        passage_id: id,
        status: 'PUBLISHED',
      })
      .sort({ question_number: 1 })
      .select('-question_data.correct_answer -question_data.alternative_answers -question_data.options.is_correct -question_data.explanation -question_data.explanation_vi')
      .lean()
      .exec();

    return { ...passage.toObject(), questions };
  }

  @ValidateObjectId()
  async getPassageForAttempt(id: string) {
    const passage = await this.passageModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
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
    const result = await this.adminService.addLegacyQuestion(dto, creatorId);
    return result.questions[result.questions.length - 1];
  }

  @ValidateObjectId()
  async getQuestionById(id: string) {
    const question = await this.questionModel.findOne({ _id: id, domain: 'READING', status: 'PUBLISHED' }).select('-question_data.correct_answer -question_data.alternative_answers -question_data.options.is_correct -question_data.explanation -question_data.explanation_vi').lean().exec();
    if (!question) throw new NotFoundException(`Không tìm thấy câu hỏi ${id}`);
    await this.getPassageForAttempt(question.passage_id);
    return question;
  }

  async getQuestionsByPassage(passageId: string) {
    await this.getPassageForAttempt(passageId);
    return this.questionModel
      .find({
        domain: 'READING',
        passage_id: passageId,
        status: 'PUBLISHED',
      })
      .sort({ question_number: 1 })
      .select('-question_data.correct_answer -question_data.alternative_answers -question_data.options.is_correct -question_data.explanation -question_data.explanation_vi')
      .lean()
      .exec();
  }

  // ============================================================================
  // ATTEMPT METHODS
  // ============================================================================

  submitAttempt(userId: string, dto: SubmitReadingAttemptDto) { return this.sessionsService.submit(userId, dto); }
  getAttemptHistory(userId: string, passageId?: string, limit = 20, page = 1, options = {}) { return this.sessionsService.history(userId, passageId, limit, page, options); }
  getAIExplanation(userId: string, attemptId: string) { return this.explanationsService.get(userId, attemptId); }
  getAIExplanationHistory(userId: string, limit = 20, page = 1) { return this.explanationsService.history(userId, limit, page); }
}
