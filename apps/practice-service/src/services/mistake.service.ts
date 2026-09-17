// Service quản lý sổ tay câu hỏi làm sai và lịch ôn tập lặp ngắt quãng SRS

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserMistake, UserMistakeModel, MistakeStatus } from '@apps/practice-service/src/schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel, SrsContentType } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';
import { PracticeQuestion, PracticeQuestionModel } from '@apps/practice-service/src/schemas/practice-question.schema';
import { SrsService } from '@apps/practice-service/src/services/srs.service';
import { RecordMistakeItemDto } from '@apps/practice-service/src/dto/mistake/record-mistake.dto';
import { QueryMistakesDto } from '@apps/practice-service/src/dto/mistake/query-mistakes.dto';
import { ReviewMistakeDto } from '@apps/practice-service/src/dto/mistake/review-mistake.dto';
import { ValidateObjectId } from '@libs/common/src';

@Injectable()
export class MistakeService {
  constructor(
    @InjectModel(UserMistake.name) private readonly userMistakeModel: UserMistakeModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    @InjectModel(PracticeQuestion.name) private readonly practiceQuestionModel: PracticeQuestionModel,
    private readonly srsService: SrsService,
  ) {}

  async recordBatchMistakes(userId: string, mistakes: RecordMistakeItemDto[]) {
    if (!mistakes || mistakes.length === 0) {
      return { recorded_count: 0 };
    }

    let recordedCount = 0;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

    for (const item of mistakes) {
      const existing = await this.userMistakeModel.findOne({
        user_id: userId,
        question_id: item.question_id,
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

        await this.userMistakeModel.findByIdAndUpdate(existing._id, {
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
          content_type: SrsContentType.MISTAKE_QUESTION,
          content_id: item.question_id,
          due_at: tomorrow,
          due_type: 'NEW',
          interval_days: 1,
          repetitions: 0,
          ease_factor: 2.5,
          lapses: 0,
          status: 'PENDING',
        });

        await this.userMistakeModel.create({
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

  async getMyMistakes(userId: string, query: QueryMistakesDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { user_id: userId };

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
      this.userMistakeModel.find(filter).sort({ next_due_at: 1, created_at: -1 }).skip(skip).limit(limit).lean().exec(),
      this.userMistakeModel.countDocuments(filter),
      this.userMistakeModel.countDocuments({
        user_id: userId,
        next_due_at: { $lte: new Date() },
        status: { $ne: MistakeStatus.MASTERED },
      }),
      this.userMistakeModel.countDocuments({
        user_id: userId,
        status: { $in: [MistakeStatus.NEED_PRACTICE, MistakeStatus.PRACTICING] },
      }),
      this.userMistakeModel.countDocuments({
        user_id: userId,
        status: MistakeStatus.MASTERED,
      }),
      this.userMistakeModel.aggregate([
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

  async getDueMistakes(userId: string) {
    return this.userMistakeModel
      .find({
        user_id: userId,
        next_due_at: { $lte: new Date() },
        status: { $ne: MistakeStatus.MASTERED },
      })
      .sort({ next_due_at: 1 })
      .limit(30)
      .lean()
      .exec();
  }

  @ValidateObjectId()
  async reviewMistake(userId: string, mistakeId: string, dto: ReviewMistakeDto) {
    const mistake = await this.userMistakeModel.findOne({ _id: mistakeId, user_id: userId });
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

    if (mistake.srs_schedule_id) {
      await this.srsService.submitSrsReview(userId, {
        srs_id: mistake.srs_schedule_id,
        grade: dto.is_correct ? (consecutiveCorrect >= 3 ? 5 : 4) : 1,
      });
    }

    const updated = await this.userMistakeModel.findByIdAndUpdate(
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

    const questions = await this.practiceQuestionModel
      .find(filter)
      .limit(queryLimit)
      .lean()
      .exec();

    return {
      topic: cleanTag,
      total_found: questions.length,
      questions: questions.map((q) => ({
        _id: q._id,
        question_text: q.question_text_en,
        question_text_vi: q.question_text_vi,
        options: q.question_data?.options || [],
        correct_answer: q.question_data?.correct_answer || '',
        explanation: q.question_data?.explanation || '',
        difficulty_level: q.difficulty_level,
        domain: q.domain,
      })),
    };
  }
}
