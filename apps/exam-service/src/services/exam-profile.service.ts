// Service quản lý hồ sơ năng lực TOEIC, phân tích điểm mạnh điểm yếu và lịch sử thi của học viên.

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  ToeicLearningProfile,
  ToeicLearningProfileModel,
  ToeicProfilePart,
  ToeicProfilePartModel,
} from '@apps/exam-service/src/schemas/toeic-learning-profile.schema';
import { AttemptStatus, AttemptType, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';

const COMPLETED_ATTEMPT_STATUSES = [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED];

@Injectable()
export class ExamProfileService {
  constructor(
    @InjectModel(ToeicLearningProfile.name) private readonly profileModel: ToeicLearningProfileModel,
    @InjectModel(ToeicProfilePart.name) private readonly profilePartModel: ToeicProfilePartModel,
    @InjectModel(ExamAttempt.name) private readonly attemptModel: ExamAttemptModel,
  ) {}

  async getMyLearningProfile(userId: string) {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_tests_taken: 0,
        best_score: 0,
        best_listening_score: 0,
        best_reading_score: 0,
        latest_score: 0,
        average_score: 0,
        target_score: 0,
      });
    }

    const parts = await this.profilePartModel.find({ user_id: userId }).sort({ part_number: 1 }).exec();
    const history = await this.attemptModel
      .find({ user_id: userId, status: { $in: COMPLETED_ATTEMPT_STATUSES }, isDeleted: { $ne: true } })
      .populate('exam_id')
      .sort({ submitted_at: -1, created_at: -1 })
      .limit(10)
      .exec();

    const formattedHistory = history.map((h) => {
      const rawExam = h.exam_id;
      const examObj = (rawExam && typeof rawExam === 'object' && '_id' in (rawExam as object))
        ? (rawExam as Record<string, unknown>)
        : null;
      return {
        ...h.toObject(),
        exam_id: examObj ? String(examObj._id) : String(h.exam_id),
        exam_title: examObj ? (examObj.title as string) : (h.exam_title ?? ''),
        exam_code: examObj ? (examObj.code as string) : (h.exam_code ?? ''),
        exam_type: examObj ? (examObj.exam_type as string) : (h.exam_type ?? 'FULL_TEST'),
      };
    });

    return {
      profile,
      part_statistics: parts,
      recent_attempts: formattedHistory,
    };
  }

  async getUserExamHistory(userId: string) {
    const history = await this.attemptModel
      .find({ user_id: userId, status: { $in: COMPLETED_ATTEMPT_STATUSES }, isDeleted: { $ne: true } })
      .populate('exam_id')
      .sort({ submitted_at: -1, created_at: -1 })
      .exec();

    return history.map((h) => {
      const rawExam = h.exam_id;
      const examObj = (rawExam && typeof rawExam === 'object' && '_id' in (rawExam as object))
        ? (rawExam as Record<string, unknown>)
        : null;
      const isSystemPlacement = Boolean(
        examObj?.is_system_placement ||
        h.attempt_type === AttemptType.PLACEMENT ||
        examObj?.exam_type === 'DIAGNOSTIC_TEST' ||
        h.exam_type === 'DIAGNOSTIC_TEST' ||
        (h.exam_code && h.exam_code.includes('placement')) ||
        (h.exam_title && h.exam_title.toLowerCase().includes('đầu vào')) ||
        (h.exam_title && h.exam_title.toLowerCase().includes('placement')),
      );
      const resolvedTotalQuestions =
        h.total_questions > 0
          ? h.total_questions
          : typeof examObj?.total_questions === 'number'
            ? examObj.total_questions
            : 0;
      return {
        _id: h._id,
        user_id: h.user_id,
        exam_id: examObj ? String(examObj._id) : String(h.exam_id),
        exam_title: examObj ? (examObj.title as string) : (h.exam_title ?? ''),
        exam_code: examObj ? (examObj.code as string) : (h.exam_code ?? ''),
        exam_type: isSystemPlacement
          ? 'PLACEMENT'
          : (examObj ? (examObj.exam_type as string) : (h.exam_type ?? 'FULL_TEST')),
        attempt_type: isSystemPlacement ? 'PLACEMENT' : h.attempt_type,
        is_system_placement: isSystemPlacement,
        total_questions: resolvedTotalQuestions,
        correct_questions: h.correct_questions,
        incorrect_questions: h.incorrect_questions,
        total_scaled_score: h.total_scaled_score,
        listening_scaled_score: h.listening_scaled_score,
        reading_scaled_score: h.reading_scaled_score,
        speaking_raw_score: h.speaking_raw_score,
        speaking_scaled_score: h.speaking_scaled_score,
        writing_raw_score: h.writing_raw_score,
        writing_scaled_score: h.writing_scaled_score,
        sw_total_scaled_score: h.sw_total_scaled_score,
        skills_enabled: examObj?.skills_enabled,
        placement_type: examObj?.placement_type,
        total_time_seconds: h.total_time_seconds,
        is_best_attempt: h.is_best_attempt,
        status: h.status,
        submitted_at: h.submitted_at,
        created_at: h.created_at,
      };
    });
  }

  async updateUserLearningProfile(
    userId: string,
    totalScore: number,
    listeningScore: number,
    readingScore: number,
  ) {
    const profileData = await this.getMyLearningProfile(userId);
    const p = profileData.profile;

    const newTotalTests = p.total_tests_taken + 1;
    const newBestScore = Math.max(p.best_score, totalScore);
    const newBestListening = Math.max(p.best_listening_score, listeningScore);
    const newBestReading = Math.max(p.best_reading_score, readingScore);
    const newAvgScore = Math.round(((p.avg_score || 0) * p.total_tests_taken + totalScore) / newTotalTests);

    await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          total_tests_taken: newTotalTests,
          best_score: newBestScore,
          best_listening_score: newBestListening,
          best_reading_score: newBestReading,
          latest_score: totalScore,
          latest_listening_score: listeningScore,
          latest_reading_score: readingScore,
          avg_score: newAvgScore,
          last_test_date: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async resetUserProfile(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.profileModel.deleteMany({ user_id: userId }).exec(),
      this.profilePartModel.deleteMany({ user_id: userId }).exec(),
    ]);
    return { success: true };
  }
}
