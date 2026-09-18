/**
 * @file daily-journal.service.ts
 * @description Service quản lý nhật ký hằng ngày và hồ sơ năng lực
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { UserDailyJournal, UserDailyJournalModel } from '../schemas/user-daily-journal.schema';
import { UserPracticeProfile, UserPracticeProfileModel } from '../schemas/user-practice-profile.schema';
import { SubmitDailyJournalDto } from '../dto/daily-journal.dto';
import { AiWritingEvaluationPayload } from './writing-practice.service';

export interface DailyJournalPromptResult {
  theme?: string;
  theme_vi?: string;
  prompt_question?: string;
  guiding_questions?: string[];
  suggested_vocabulary?: Array<{ word?: string; meaning?: string; example?: string }>;
  min_words?: number;
  max_words?: number;
}

@Injectable()
export class DailyJournalService {
  private readonly logger = new Logger(DailyJournalService.name);

  constructor(
    @InjectModel(UserDailyJournal.name) private readonly journalModel: UserDailyJournalModel,
    @InjectModel(UserPracticeProfile.name) private readonly profileModel: UserPracticeProfileModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) { }

  async getDailyJournalPrompt(): Promise<DailyJournalPromptResult> {
    try {
      const res = await this.discoveryClientService.callService<DailyJournalPromptResult>(
        'ai-service', '/ai/writing/daily-prompt', { timeout: 5000 },
      );
      if (res && res.theme) return res;
    } catch (error) {
      this.logger.warn(`AI prompt fetch failed: ${error}`);
    }
    return {
      theme: 'Reflect on a Meaningful Moment Today',
      theme_vi: 'Chia sẻ về một khoảnh khắc ý nghĩa trong ngày hôm nay',
      prompt_question: 'What is one memorable thing that happened today and how did it make you feel?',
      guiding_questions: ['What happened?', 'Who were you with?', 'What did you learn from it?'],
      suggested_vocabulary: [
        { word: 'memorable', meaning: 'đáng nhớ', example: 'It was a memorable day.' },
        { word: 'gratitude', meaning: 'lòng biết ơn', example: 'I felt immense gratitude.' },
      ],
      min_words: 50, max_words: 150,
    };
  }

  async submitDailyJournal(userId: string, dto: SubmitDailyJournalDto) {
    const { theme, theme_vi, content, word_count } = dto;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existing = await this.journalModel.findOne({ user_id: userId, journal_date: today, isDeleted: false });
    if (existing) {
      return this.journalModel.findByIdAndUpdate(existing._id, { content, word_count, updated_at: new Date() }, { new: true });
    }

    return this.journalModel.create({
      user_id: userId, theme, theme_vi, content, word_count, journal_date: today, status: 'COMPLETED',
    });
  }

  async getDailyJournalHistory(userId: string, limit = 30) {
    return this.journalModel.find({ user_id: userId, isDeleted: false }).sort({ journal_date: -1 }).limit(limit).exec();
  }

  async getUserPracticeProfile(userId: string) {
    let profile = await this.profileModel.findOne({ user_id: userId }).exec();
    if (!profile) {
      profile = await this.profileModel.create({ user_id: userId, total_xp: 0, level: 1, streak_days: 0 });
    }
    return profile;
  }
}
