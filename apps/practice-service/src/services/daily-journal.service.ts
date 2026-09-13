// Service quản lý viết nhật ký hằng ngày và hồ sơ năng lực luyện tập của người dùng.

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { UserDailyJournal, UserDailyJournalModel } from '@apps/practice-service/src/schemas/user-daily-journal.schema';
import { UserPracticeProfile, UserPracticeProfileModel } from '@apps/practice-service/src/schemas/user-practice-profile.schema';
import { SubmitDailyJournalDto } from '@apps/practice-service/src/dto/daily-journal.dto';
import { AiWritingEvaluationPayload } from '@apps/practice-service/src/services/writing-practice.service';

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
  ) {}

  async getDailyJournalPrompt(): Promise<DailyJournalPromptResult> {
    try {
      const res = await this.discoveryClientService.callService<DailyJournalPromptResult>(
        'ai-service',
        '/ai/writing/daily-prompt',
        { timeout: 5000 },
      );
      if (res && res.theme) {
        return res;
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
        min_words: 50,
        max_words: 200,
      };
    } catch {
      return {
        theme: 'Reflect on a Meaningful Moment Today',
        theme_vi: 'Chia sẻ về một khoảnh khắc ý nghĩa trong ngày hôm nay',
        prompt_question: 'What is one memorable thing that happened today and how did it make you feel?',
        guiding_questions: ['What happened?', 'Who were you with?', 'What did you learn from it?'],
        suggested_vocabulary: [
          { word: 'memorable', meaning: 'đáng nhớ', example: 'It was a memorable day.' },
          { word: 'gratitude', meaning: 'lòng biết ơn', example: 'I felt immense gratitude.' },
        ],
        min_words: 50,
        max_words: 200,
      };
    }
  }

  async submitDailyJournal(userId: string, dto: SubmitDailyJournalDto) {
    const { content, prompt_theme, prompt_question, writing_time_seconds } = dto;
    const today = new Date().toISOString().split('T')[0];
    const words = content.trim().split(/\s+/);
    const wordCount = words.length;

    let aiEvaluation: AiWritingEvaluationPayload | null = null;
    try {
      interface AiEvaluationResponse {
        output_data: AiWritingEvaluationPayload;
      }
      const aiResponse = await this.discoveryClientService.callService<AiEvaluationResponse>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'practice',
            source_type: 'DAILY_JOURNAL',
            source_id: today,
            evaluation_type: 'WRITING',
            input_data: {
              task_prompt: prompt_theme,
              question_context: prompt_question,
              student_submission: content,
            },
          },
          timeout: 20000,
        },
      );
      if (aiResponse) {
        aiEvaluation = aiResponse.output_data;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`AI Service nhật ký: ${msg}`);
    }

    const journalOverallScore = aiEvaluation && aiEvaluation.overall_score !== undefined
      ? Number((aiEvaluation.overall_score / 10).toFixed(1))
      : 0;

    const journal = await this.journalModel.findOneAndUpdate(
      { user_id: userId, date: today },
      {
        $set: {
          user_id: userId,
          date: today,
          prompt_theme,
          prompt_question,
          content,
          word_count: wordCount,
          writing_time_seconds: writing_time_seconds ? writing_time_seconds : 0,
          overall_score: journalOverallScore,
          ai_feedback: aiEvaluation ? aiEvaluation : null,
          is_streak_counted: true,
        },
      },
      { upsert: true, new: true },
    );

    await this.outboxService.createEvent('user_queue', 'JOURNAL_ENTRY_SUBMITTED', {
      event: 'JOURNAL_ENTRY_SUBMITTED',
      user_id: userId,
      date: today,
      xp_earned: 40,
      word_count: wordCount,
    });

    return journal;
  }

  async getDailyJournalHistory(userId: string, limit: number = 30) {
    return this.journalModel.find({ user_id: userId }).sort({ date: -1 }).limit(limit).exec();
  }

  async getUserPracticeProfile(userId: string) {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_sessions: 0,
        total_time_minutes: 0,
        total_questions_attempted: 0,
        overall_accuracy: 0,
        skills: { grammar: 0, vocabulary: 0, listening: 0, speaking: 0, writing: 0 },
        estimated_cefr: 'B1',
      });
    }
    return profile;
  }

  async updateUserPracticeProfile(
    userId: string,
    domain: string,
    questionsAttempted: number,
    correctCount: number,
    durationMinutes: number,
  ) {
    const profile = await this.getUserPracticeProfile(userId);
    const newTotalQuestions = profile.total_questions_attempted + questionsAttempted;
    const oldCorrect = Math.round((profile.overall_accuracy / 100) * profile.total_questions_attempted);
    const newTotalCorrect = oldCorrect + correctCount;
    const newAccuracy = newTotalQuestions > 0 ? (newTotalCorrect / newTotalQuestions) * 100 : 0;

    const skills = profile.skills;
    const currentSkill = skills[domain.toLowerCase()];
    if (typeof currentSkill === 'number') {
      skills[domain.toLowerCase()] = Math.min(100, currentSkill + (correctCount > 0 ? 5 : -2));
    }

    await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          total_sessions: profile.total_sessions + 1,
          total_time_minutes: profile.total_time_minutes + durationMinutes,
          total_questions_attempted: newTotalQuestions,
          overall_accuracy: Number(newAccuracy.toFixed(1)),
          skills: skills,
          last_activity_date: new Date().toISOString().split('T')[0],
        },
      },
    );
  }
}
