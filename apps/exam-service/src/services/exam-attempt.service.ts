// Service quản lý phiên thi TOEIC của học viên, tính điểm quy đổi và chi tiết kết quả từng câu hỏi
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ExamAnswer, ExamAnswerModel } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { AttemptStatus, AttemptType, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { ToeicPartAnalysis, ToeicPartAnalysisModel } from '@apps/exam-service/src/schemas/toeic-part-analysis.schema';
import { ToeicQuestionDocument } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { StartExamAttemptDto } from '@apps/exam-service/src/dto/attempt/start-exam-attempt.dto';
import { SubmitExamAttemptDto } from '@apps/exam-service/src/dto/attempt/submit-exam-attempt.dto';
import { ToeicScoringUtil } from '@apps/exam-service/src/utils/toeic-scoring.util';
import { ExamService } from '@apps/exam-service/src/services/exam.service';
import { ExamProfileService } from '@apps/exam-service/src/services/exam-profile.service';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

interface EmbeddedQuestionItem {
  id?: string;
  _id?: string;
  question_number?: number;
  question_text?: string;
  question_text_vi?: string;
  options?: Array<string | { key?: string; text?: string; textEn?: string }>;
  explanation?: string;
  correct_answer?: string;
  correct_option?: string;
  image_url?: string;
  media_url?: string;
  audio_url?: string;
  skill_type?: string;
  part_number?: number;
}

@Injectable()
export class ExamAttemptService {
  constructor(
    @InjectModel(ExamAttempt.name) private readonly attemptModel: ExamAttemptModel,
    @InjectModel(ExamAnswer.name) private readonly answerModel: ExamAnswerModel,
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    @InjectModel(ToeicPartAnalysis.name) private readonly partAnalysisModel: ToeicPartAnalysisModel,
    private readonly examService: ExamService,
    private readonly examProfileService: ExamProfileService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async startExamAttempt(examId: string, userId: string, dto?: StartExamAttemptDto) {
    const { attempt_type, target_part, target_parts } = dto || {};
    const exam = await this.examService.resolveExamByIdOrPlacementSlug(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const realExamId = String(exam._id);
    const isPlacement = Boolean(
      attempt_type === AttemptType.PLACEMENT ||
      exam.is_system_placement ||
      exam.exam_type === 'DIAGNOSTIC_TEST' ||
      examId.includes('placement'),
    );
    const resolvedAttemptType = isPlacement ? AttemptType.PLACEMENT : (attempt_type || AttemptType.FULL_TEST);

    const existingAttempt = await this.attemptModel.findOne({
      exam_id: realExamId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
    });

    const attempt = existingAttempt || (await this.attemptModel.create({
      exam_id: realExamId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
      started_at: new Date(),
      attempt_type: resolvedAttemptType,
      target_part,
      target_parts,
      exam_title: exam.title,
      exam_code: exam.code,
      exam_type: isPlacement ? 'DIAGNOSTIC_TEST' : exam.exam_type,
    }));

    const structure = await this.examService.getExamStructure(realExamId);

    return {
      attempt_id: attempt._id,
      exam,
      structure,
      started_at: attempt.started_at,
    };
  }

  async submitExamAttempt(attemptId: string, userId: string, dto: SubmitExamAttemptDto) {
    const { answers, time_spent_seconds } = dto;
    const attempt = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy bài thi cho ID: ${attemptId}`);
    }

    if (attempt.status === AttemptStatus.SUBMITTED) {
      throw new BadRequestException('Bài thi này đã được nộp trước đó.');
    }

    const exam = await this.examModel.findById(attempt.exam_id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi cho bài làm: ${attempt.exam_id}`);
    }

    if (exam && typeof exam.duration_minutes === 'number' && exam.duration_minutes > 0 && attempt.started_at) {
      const bufferMinutes = 5;
      const maxAllowedMs = (exam.duration_minutes + bufferMinutes) * 60 * 1000;
      const elapsedMs = Date.now() - new Date(attempt.started_at).getTime();
      if (elapsedMs > maxAllowedMs) {
        throw new BadRequestException('Bài thi đã vượt quá thời gian quy định cho phép nộp bài.');
      }
    }
    const examQuestions = await this.examQuestionModel
      .find({ exam_id: attempt.exam_id })
      .populate('question_id')
      .exec();

    const userAnswersMap = new Map<string, string>();
    answers.forEach((ans) => {
      if (ans.selected_option !== undefined && ans.selected_option !== null) {
        userAnswersMap.set(ans.question_id, String(ans.selected_option).trim());
      }
    });

    let correctCount = 0;
    let listeningRawScore = 0;
    let readingRawScore = 0;
    let skippedCount = 0;

    const partStats: Record<number, { total: number; correct: number; skipped: number; section: string }> = {};
    const savedAnswers = [];

    if (examQuestions.length > 0) {
      for (const eq of examQuestions) {
        const q = eq.question_id as unknown as ToeicQuestionDocument;
        if (!q) continue;

        const partNum = eq.part_number;
        if (!partStats[partNum]) {
          partStats[partNum] = {
            total: 0,
            correct: 0,
            skipped: 0,
            section: partNum <= 4 ? 'LISTENING' : 'READING',
          };
        }
        partStats[partNum].total += 1;

        const selected = userAnswersMap.get(q._id.toString()) || userAnswersMap.get(String(eq.question_number));
        const isSkipped = !selected;
        const normalizedSelected = selected ? selected.trim().toUpperCase() : '';
        const normalizedExpected = (q.correct_option || '').trim().toUpperCase();
        const isCorrect = !isSkipped && normalizedExpected.length > 0 && normalizedSelected === normalizedExpected;

        if (isSkipped) {
          skippedCount += 1;
          partStats[partNum].skipped += 1;
        } else if (isCorrect) {
          correctCount += 1;
          partStats[partNum].correct += 1;
          if (partNum <= 4) {
            listeningRawScore += 1;
          } else {
            readingRawScore += 1;
          }
        }

        savedAnswers.push({
          attempt_id: attemptId,
          question_id: q._id.toString(),
          exam_question_id: eq._id.toString(),
          part_number: partNum,
          question_number: eq.question_number,
          selected_option: selected,
          correct_option: q.correct_option,
          is_correct: isCorrect,
          is_skipped: isSkipped,
          confidence_level: 3,
        });
      }
    } else if (exam && Array.isArray(exam.questions) && exam.questions.length > 0) {
      const embeddedQuestions = exam.questions as EmbeddedQuestionItem[];
      embeddedQuestions.forEach((q, idx) => {
        const qId = String(q.id ?? q._id ?? `q-${idx + 1}`);
        const qNum = Number(q.question_number ?? idx + 1);
        const isListening = q.skill_type === 'LISTENING' || (!q.skill_type && (q.media_url || q.audio_url));
        const partNum = typeof q.part_number === 'number' ? q.part_number : (isListening ? 1 : 5);

        if (!partStats[partNum]) {
          partStats[partNum] = {
            total: 0,
            correct: 0,
            skipped: 0,
            section: isListening ? 'LISTENING' : 'READING',
          };
        }
        partStats[partNum].total += 1;

        const selected = userAnswersMap.get(qId) || userAnswersMap.get(String(qNum));
        const isSkipped = !selected;
        const expectedAnswer = String(q.correct_answer || q.correct_option || '').trim().toUpperCase();
        const normalizedSelected = selected ? selected.trim().toUpperCase() : '';
        const isCorrect = !isSkipped && expectedAnswer.length > 0 && normalizedSelected === expectedAnswer;

        if (isSkipped) {
          skippedCount += 1;
          partStats[partNum].skipped += 1;
        } else if (isCorrect) {
          correctCount += 1;
          partStats[partNum].correct += 1;
          if (isListening) {
            listeningRawScore += 1;
          } else {
            readingRawScore += 1;
          }
        }

        savedAnswers.push({
          attempt_id: attemptId,
          question_id: qId,
          exam_question_id: qId,
          part_number: partNum,
          question_number: qNum,
          selected_option: selected,
          correct_option: expectedAnswer,
          is_correct: isCorrect,
          is_skipped: isSkipped,
          confidence_level: 3,
        });
      });
    }

    if (savedAnswers.length > 0) {
      await this.answerModel.insertMany(savedAnswers);
    }

    const totalQuestionsCount = examQuestions.length > 0
      ? examQuestions.length
      : (exam && Array.isArray(exam.questions) ? exam.questions.length : 0);

    const isPlacement = Boolean(
      attempt.attempt_type === AttemptType.PLACEMENT ||
      attempt.exam_type === 'DIAGNOSTIC_TEST' ||
      exam?.is_system_placement ||
      exam?.exam_type === 'DIAGNOSTIC_TEST'
    );

    const listeningQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'LISTENING')
      .reduce((sum, p) => sum + p.total, 0);
    const readingQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'READING')
      .reduce((sum, p) => sum + p.total, 0);

    let scaledScores = ToeicScoringUtil.calculateTotalScore(listeningRawScore, readingRawScore);

    if (isPlacement || totalQuestionsCount < 100 || listeningQuestionsCount < 100 || readingQuestionsCount < 100) {
      const normalizedLisRaw = listeningQuestionsCount > 0
        ? Math.min(100, Math.max(0, Math.round((listeningRawScore / listeningQuestionsCount) * 100)))
        : (listeningRawScore > 0 ? Math.min(100, listeningRawScore) : 0);
      const normalizedReadRaw = readingQuestionsCount > 0
        ? Math.min(100, Math.max(0, Math.round((readingRawScore / readingQuestionsCount) * 100)))
        : (readingRawScore > 0 ? Math.min(100, readingRawScore) : 0);

      const lisScaled = ToeicScoringUtil.calculateListeningScore(normalizedLisRaw);
      const readScaled = ToeicScoringUtil.calculateReadingScore(normalizedReadRaw);

      scaledScores = {
        listening_scaled: lisScaled,
        reading_scaled: readScaled,
        total_scaled: lisScaled + readScaled,
      };
    }

    attempt.status = AttemptStatus.SUBMITTED;
    attempt.submitted_at = new Date();
    attempt.total_time_seconds = time_spent_seconds;
    attempt.total_questions = totalQuestionsCount;
    attempt.answered_questions = answers.length;
    attempt.skipped_questions = skippedCount;
    attempt.correct_questions = correctCount;
    attempt.incorrect_questions = Math.max(0, totalQuestionsCount - correctCount - skippedCount);
    attempt.listening_raw_score = listeningRawScore;
    attempt.reading_raw_score = readingRawScore;
    attempt.listening_scaled_score = scaledScores.listening_scaled;
    attempt.reading_scaled_score = scaledScores.reading_scaled;
    attempt.total_scaled_score = scaledScores.total_scaled;

    if (exam) {
      attempt.exam_title = exam.title;
      attempt.exam_code = exam.code;
      attempt.exam_type = isPlacement ? 'DIAGNOSTIC_TEST' : exam.exam_type;
    }
    if (isPlacement) {
      attempt.attempt_type = AttemptType.PLACEMENT;
    }
    await attempt.save();

    try {
      const examStats = await this.attemptModel.aggregate([
        { $match: { exam_id: attempt.exam_id, status: AttemptStatus.SUBMITTED, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$exam_id',
            total_attempts: { $sum: 1 },
            avg_score: { $avg: '$total_scaled_score' },
          },
        },
      ]);
      if (examStats.length > 0) {
        await this.examModel.findByIdAndUpdate(attempt.exam_id, {
          total_attempts: examStats[0].total_attempts || 1,
          avg_score: Math.round(examStats[0].avg_score || 0),
        });
      }
    } catch {}

    const partAnalysisList = [];
    for (const [partNumStr, stats] of Object.entries(partStats)) {
      const partNum = Number(partNumStr);
      const accPercent = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
      const partAnalysis = await this.partAnalysisModel.create({
        attempt_id: attemptId,
        user_id: userId,
        part_number: partNum,
        section: stats.section,
        total_questions: stats.total,
        correct_count: stats.correct,
        incorrect_count: stats.total - stats.correct - stats.skipped,
        skipped_count: stats.skipped,
        raw_score: stats.correct,
        accuracy_percent: accPercent,
      });
      partAnalysisList.push(partAnalysis);
    }

    await this.examProfileService.updateUserLearningProfile(
      userId,
      scaledScores.total_scaled,
      scaledScores.listening_scaled,
      scaledScores.reading_scaled,
    );

    const eventPayload = {
      event: 'TOEIC_ATTEMPT_SUBMITTED',
      user_id: userId,
      attempt_id: attemptId,
      exam_id: attempt.exam_id.toString(),
      total_scaled_score: scaledScores.total_scaled,
      listening_scaled_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      correct_questions: correctCount,
      total_questions: totalQuestionsCount,
      xp_earned: Math.max(50, Math.round(scaledScores.total_scaled / 5)),
      duration_seconds: attempt.total_time_seconds,
      timestamp: new Date().toISOString(),
    };

    await this.outboxService.createEvent('user_queue', 'TOEIC_ATTEMPT_SUBMITTED', eventPayload);

    if (isPlacement) {
      const placementEventPayload = {
        event: 'USER_PLACEMENT_COMPLETED',
        user_id: userId,
        placement_test_score: scaledScores.total_scaled,
        placement_listening_score: scaledScores.listening_scaled,
        placement_reading_score: scaledScores.reading_scaled,
        placement_skills_type: exam?.placement_type || (exam?.skills_enabled === 'ALL' ? '4SKILLS' : '2SKILLS'),
        placement_tested_at: new Date().toISOString(),
      };
      await this.outboxService.createEvent('user_queue', 'USER_PLACEMENT_COMPLETED', placementEventPayload);
    }

    return {
      attempt_id: attemptId,
      submission_id: attemptId,
      exam_id: attempt.exam_id ? String(attempt.exam_id) : '',
      total_scaled_score: scaledScores.total_scaled,
      total_score: scaledScores.total_scaled,
      listening_scaled_score: scaledScores.listening_scaled,
      listening_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      reading_score: scaledScores.reading_scaled,
      listening_raw_score: listeningRawScore,
      reading_raw_score: readingRawScore,
      correct_questions: correctCount,
      total_correct: correctCount,
      total_questions: totalQuestionsCount,
      skipped_questions: skippedCount,
      total_skipped: skippedCount,
      total_incorrect: Math.max(0, totalQuestionsCount - correctCount - skippedCount),
      part_analysis: partAnalysisList,
    };
  }

  async getAttemptResult(attemptId: string, userId: string) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy kết quả cho ID: ${attemptId}`);
    }

    const answers = await this.answerModel
      .find({ attempt_id: attemptId })
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const partAnalysis = await this.partAnalysisModel
      .find({ attempt_id: attemptId })
      .sort({ part_number: 1 })
      .exec();

    const exam = await this.examModel.findById(attempt.exam_id);
    const mappedAnswers = answers.map((ans) => {
      const rawAns: Record<string, unknown> = ans.toObject();
      let questionDetail: unknown = rawAns.question_id;

      if ((!questionDetail || typeof questionDetail === 'string') && exam && Array.isArray(exam.questions)) {
        const targetQId = String(ans.question_id);
        const embeddedList = exam.questions as EmbeddedQuestionItem[];
        const foundQ = embeddedList.find(
          (eq, idx) =>
            String(eq.id ?? eq._id ?? `q-${idx + 1}`) === targetQId ||
            Number(eq.question_number ?? idx + 1) === ans.question_number,
        );
        if (foundQ) {
          const optKeys = ['A', 'B', 'C', 'D'];
          const rawOpts = Array.isArray(foundQ.options) ? foundQ.options : [];
          const opts = rawOpts.map((o, idx) => {
            if (typeof o === 'string') return { key: optKeys[idx] ?? 'A', text_en: o };
            return {
              key: String(o.key ?? optKeys[idx] ?? 'A'),
              text_en: String(o.text ?? o.textEn ?? ''),
            };
          });
          questionDetail = {
            question_text_en: foundQ.question_text,
            question_text_vi: foundQ.question_text_vi,
            options: opts,
            explanation_en: foundQ.explanation,
            correct_option: String(foundQ.correct_answer ?? foundQ.correct_option ?? ''),
            image_url: foundQ.image_url,
            audio_url: foundQ.media_url ?? foundQ.audio_url,
          };
        }
      }
      return {
        ...rawAns,
        question_id: questionDetail,
      };
    });

    return {
      attempt,
      part_analysis: partAnalysis,
      answers: mappedAnswers,
    };
  }

  async getAdminPlacementAttempts(query: {
    page?: number;
    limit?: number;
    search?: string;
    minScore?: number;
    maxScore?: number;
    fromDate?: string;
    toDate?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = query.limit && Number(query.limit) > 0 ? Math.min(100, Number(query.limit)) : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      status: AttemptStatus.SUBMITTED,
      isDeleted: { $ne: true },
      $or: [
        { attempt_type: AttemptType.PLACEMENT },
        { exam_type: 'DIAGNOSTIC_TEST' },
        { exam_code: { $regex: 'placement', $options: 'i' } },
        { exam_title: { $regex: 'đầu vào', $options: 'i' } },
        { exam_title: { $regex: 'placement', $options: 'i' } },
      ],
    };

    if (query.minScore !== undefined || query.maxScore !== undefined) {
      const scoreFilter: Record<string, number> = {};
      if (query.minScore !== undefined && !isNaN(Number(query.minScore))) {
        scoreFilter.$gte = Number(query.minScore);
      }
      if (query.maxScore !== undefined && !isNaN(Number(query.maxScore))) {
        scoreFilter.$lte = Number(query.maxScore);
      }
      if (Object.keys(scoreFilter).length > 0) {
        filter.total_scaled_score = scoreFilter;
      }
    }

    if (query.fromDate || query.toDate) {
      const dateFilter: Record<string, Date> = {};
      if (query.fromDate) {
        dateFilter.$gte = new Date(query.fromDate);
      }
      if (query.toDate) {
        dateFilter.$lte = new Date(query.toDate);
      }
      filter.submitted_at = dateFilter;
    }

    if (query.search && query.search.trim()) {
      const searchRegex = { $regex: query.search.trim(), $options: 'i' };
      filter.$and = [
        {
          $or: [
            { exam_title: searchRegex },
            { exam_code: searchRegex },
            { user_id: searchRegex },
          ],
        },
      ];
    }

    const sortField = query.sortBy || 'submitted_at';
    const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortDirection };

    const [total, attempts, statsAggregation] = await Promise.all([
      this.attemptModel.countDocuments(filter),
      this.attemptModel.find(filter).sort(sort).skip(skip).limit(limit).exec(),
      this.attemptModel.aggregate([
        {
          $match: {
            status: AttemptStatus.SUBMITTED,
            isDeleted: { $ne: true },
            $or: [
              { attempt_type: AttemptType.PLACEMENT },
              { exam_type: 'DIAGNOSTIC_TEST' },
              { exam_code: { $regex: 'placement', $options: 'i' } },
              { exam_title: { $regex: 'đầu vào', $options: 'i' } },
              { exam_title: { $regex: 'placement', $options: 'i' } },
            ],
          },
        },
        {
          $group: {
            _id: null,
            total_attempts: { $sum: 1 },
            unique_learners: { $addToSet: '$user_id' },
            avg_total_score: { $avg: '$total_scaled_score' },
            avg_listening_score: { $avg: '$listening_scaled_score' },
            avg_reading_score: { $avg: '$reading_scaled_score' },
            highest_score: { $max: '$total_scaled_score' },
            lowest_score: { $min: '$total_scaled_score' },
          },
        },
      ]),
    ]);

    const statsRaw = statsAggregation[0];
    const stats = {
      total_attempts: statsRaw?.total_attempts ?? total,
      unique_learners_count: Array.isArray(statsRaw?.unique_learners) ? statsRaw.unique_learners.length : 0,
      avg_total_score: Math.round(statsRaw?.avg_total_score ?? 0),
      avg_listening_score: Math.round(statsRaw?.avg_listening_score ?? 0),
      avg_reading_score: Math.round(statsRaw?.avg_reading_score ?? 0),
      highest_score: statsRaw?.highest_score ?? 0,
      lowest_score: statsRaw?.lowest_score ?? 0,
    };

    const userIds = Array.from(new Set(attempts.map((a) => a.user_id).filter(Boolean)));
    const userProfilesMap = new Map<string, { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number }>();

    await Promise.all(
      userIds.map(async (uId) => {
        try {
          const userRes = await this.discoveryClientService.callService<{
            profile?: { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number };
          }>('user-service', `/users/profile/${uId}`, { timeout: 3000 });
          if (userRes?.profile) {
            userProfilesMap.set(uId, userRes.profile);
          }
        } catch {}
      }),
    );

    const enrichedResult = attempts.map((a) => {
      const uInfo = userProfilesMap.get(a.user_id);
      return {
        _id: String(a._id),
        attempt_id: String(a._id),
        user_id: a.user_id,
        learner_name: uInfo?.full_name || `Học viên ${a.user_id.slice(-4)}`,
        learner_email: uInfo?.email || '',
        learner_avatar_url: uInfo?.avatar_url || '',
        learner_target_score: uInfo?.target_toeic_score || 0,
        exam_id: String(a.exam_id),
        exam_title: a.exam_title || 'Bài kiểm tra đầu vào TOEIC',
        exam_code: a.exam_code || 'TOEIC_PLACEMENT',
        exam_type: 'PLACEMENT',
        attempt_type: 'PLACEMENT',
        total_scaled_score: a.total_scaled_score ?? 0,
        listening_scaled_score: a.listening_scaled_score ?? 0,
        reading_scaled_score: a.reading_scaled_score ?? 0,
        listening_raw_score: a.listening_raw_score ?? 0,
        reading_raw_score: a.reading_raw_score ?? 0,
        correct_questions: a.correct_questions ?? 0,
        incorrect_questions: a.incorrect_questions ?? 0,
        skipped_questions: a.skipped_questions ?? 0,
        total_questions: a.total_questions ?? 0,
        total_time_seconds: a.total_time_seconds ?? 0,
        started_at: a.started_at,
        submitted_at: a.submitted_at,
        created_at: a.created_at,
        status: a.status,
      };
    });

    return {
      meta: {
        current: page,
        pageSize: limit,
        pages: total > 0 ? Math.ceil(total / limit) : 1,
        total,
      },
      result: enrichedResult,
      stats,
    };
  }

  async getAdminAttemptResult(attemptId: string) {
    const attempt = await this.attemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy kết quả bài thi cho ID: ${attemptId}`);
    }

    const answers = await this.answerModel
      .find({ attempt_id: attemptId })
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const partAnalysis = await this.partAnalysisModel
      .find({ attempt_id: attemptId })
      .sort({ part_number: 1 })
      .exec();

    const exam = await this.examModel.findById(attempt.exam_id);
    const mappedAnswers = answers.map((ans) => {
      const rawAns: Record<string, unknown> = ans.toObject();
      let questionDetail: unknown = rawAns.question_id;

      if ((!questionDetail || typeof questionDetail === 'string') && exam && Array.isArray(exam.questions)) {
        const targetQId = String(ans.question_id);
        const embeddedList = exam.questions as EmbeddedQuestionItem[];
        const foundQ = embeddedList.find(
          (eq, idx) =>
            String(eq.id ?? eq._id ?? `q-${idx + 1}`) === targetQId ||
            Number(eq.question_number ?? idx + 1) === ans.question_number,
        );
        if (foundQ) {
          const optKeys = ['A', 'B', 'C', 'D'];
          const rawOpts = Array.isArray(foundQ.options) ? foundQ.options : [];
          const opts = rawOpts.map((o, idx) => {
            if (typeof o === 'string') return { key: optKeys[idx] ?? 'A', text_en: o };
            return {
              key: String(o.key ?? optKeys[idx] ?? 'A'),
              text_en: String(o.text ?? o.textEn ?? ''),
            };
          });
          questionDetail = {
            question_text_en: foundQ.question_text,
            question_text_vi: foundQ.question_text_vi,
            options: opts,
            explanation_en: foundQ.explanation,
            correct_option: String(foundQ.correct_answer ?? foundQ.correct_option ?? ''),
            image_url: foundQ.image_url,
            audio_url: foundQ.media_url ?? foundQ.audio_url,
          };
        }
      }
      return {
        ...rawAns,
        question_id: questionDetail,
      };
    });

    let learnerInfo: Record<string, unknown> = { user_id: attempt.user_id };
    try {
      const userRes = await this.discoveryClientService.callService<{
        profile?: Record<string, unknown>;
      }>('user-service', `/users/profile/${attempt.user_id}`, { timeout: 3000 });
      if (userRes?.profile) {
        learnerInfo = userRes.profile;
      }
    } catch {}

    return {
      attempt,
      part_analysis: partAnalysis,
      answers: mappedAnswers,
      learner: learnerInfo,
      exam: exam
        ? {
            _id: exam._id,
            title: exam.title,
            code: exam.code,
            duration_minutes: exam.duration_minutes,
            total_questions: exam.total_questions,
          }
        : null,
    };
  }

  async getAdminUserAttempts(userId: string) {
    return this.examProfileService.getUserExamHistory(userId);
  }

  async resetUserData(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.attemptModel.deleteMany({ user_id: userId }).exec(),
      this.answerModel.deleteMany({ user_id: userId }).exec(),
      this.partAnalysisModel.deleteMany({ user_id: userId }).exec(),
      this.examProfileService.resetUserProfile(userId),
    ]);
    return { success: true, message: 'Đã xóa toàn bộ lịch sử thi của người dùng thành công' };
  }
}
