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
import { teacherReviewSummary } from '@libs/common/src/utils/teacher-review-summary.util';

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
        avg_score: 0,
        avg_listening_score: 0,
        avg_reading_score: 0,
        recent_trend: 'STABLE',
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
        teacher_review: teacherReviewSummary(h.toObject()),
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
        teacher_review: teacherReviewSummary(h.toObject()),
      };
    });
  }

  async updateUserLearningProfile(
    userId: string,
    totalScore: number,
    listeningScore: number,
    readingScore: number,
    partAnalyses: Array<{
      part_number: number;
      raw_score?: number;
      accuracy_percent?: number;
      section?: string;
    }> = [],
  ) {
    const profileData = await this.getMyLearningProfile(userId);
    const p = profileData.profile;

    const prevTests = p.total_tests_taken || 0;
    const newTotalTests = prevTests + 1;
    const newBestScore = Math.max(p.best_score || 0, totalScore);
    const newBestListening = Math.max(p.best_listening_score || 0, listeningScore);
    const newBestReading = Math.max(p.best_reading_score || 0, readingScore);
    const prevAvg = p.avg_score || 0;
    const newAvgScore = Math.round((prevAvg * prevTests + totalScore) / newTotalTests);
    const newAvgListening = Math.round(((p.avg_listening_score || 0) * prevTests + listeningScore) / newTotalTests);
    const newAvgReading = Math.round(((p.avg_reading_score || 0) * prevTests + readingScore) / newTotalTests);
    const recentTrend =
      prevTests === 0
        ? 'STABLE'
        : totalScore >= prevAvg + 15
          ? 'IMPROVING'
          : totalScore <= prevAvg - 15
            ? 'DECLINING'
            : 'STABLE';

    const updatedProfile = await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          total_tests_taken: newTotalTests,
          best_score: newBestScore,
          best_listening_score: newBestListening,
          best_reading_score: newBestReading,
          avg_score: newAvgScore,
          avg_listening_score: newAvgListening,
          avg_reading_score: newAvgReading,
          recent_trend: recentTrend,
          last_test_date: new Date(),
        },
      },
      { upsert: true, new: true },
    );

    if (partAnalyses.length > 0 && updatedProfile?._id) {
      const profileId = String(updatedProfile._id);
      for (const pa of partAnalyses) {
        if (!Number.isFinite(pa.part_number) || pa.part_number <= 0) continue;
        const existingPart = await this.profilePartModel.findOne({
          user_id: userId,
          part_number: pa.part_number,
        });
        const prevPartAttempts = existingPart?.total_attempts || 0;
        const nextPartAttempts = prevPartAttempts + 1;
        const acc = Math.max(0, Math.min(100, Math.round(pa.accuracy_percent ?? 0)));
        const raw = Math.max(0, Number(pa.raw_score ?? 0));
        const nextAvgAcc = Math.round(
          ((existingPart?.avg_accuracy_percent || 0) * prevPartAttempts + acc) / nextPartAttempts,
        );
        const nextBest = Math.max(existingPart?.best_score || 0, raw);
        const label = `Part ${pa.part_number}`;
        const weakAreas = nextAvgAcc < 70 ? [label] : [];
        const strongAreas = nextAvgAcc >= 80 ? [label] : [];

        await this.profilePartModel.findOneAndUpdate(
          { user_id: userId, part_number: pa.part_number },
          {
            $set: {
              profile_id: profileId,
              total_attempts: nextPartAttempts,
              best_score: nextBest,
              avg_accuracy_percent: nextAvgAcc,
              weak_areas: weakAreas,
              strong_areas: strongAreas,
              isDeleted: false,
            },
          },
          { upsert: true },
        );
      }
    }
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
