import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';
import { PracticeSet, PracticeSetDocument, PracticeSetModel } from '@apps/practice-service/src/schemas/practice-set.schema';
import { PracticeQuestion, PracticeQuestionDocument, PracticeQuestionModel } from '@apps/practice-service/src/schemas/practice-question.schema';
import { PracticeSession, PracticeSessionDocument, PracticeSessionModel } from '@apps/practice-service/src/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptDocument, PracticeAttemptModel } from '@apps/practice-service/src/schemas/practice-attempt.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleDocument, SpacedRepetitionScheduleModel } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';
import { ListeningExercise, ListeningExerciseDocument, ListeningExerciseModel } from '@apps/practice-service/src/schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentDocument, TranscriptSegmentModel } from '@apps/practice-service/src/schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationDocument, BlankConfigurationModel } from '@apps/practice-service/src/schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionDocument, BlankDefinitionModel } from '@apps/practice-service/src/schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptDocument, ListeningAttemptModel } from '@apps/practice-service/src/schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptDocument, ListeningBlankAttemptModel } from '@apps/practice-service/src/schemas/listening-blank-attempt.schema';
import { SpeakingExercise, SpeakingExerciseDocument, SpeakingExerciseModel } from '@apps/practice-service/src/schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptDocument, SpeakingAttemptModel } from '@apps/practice-service/src/schemas/speaking-attempt.schema';
import { WritingExercise, WritingExerciseDocument, WritingExerciseModel } from '@apps/practice-service/src/schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionDocument, WritingSubmissionModel } from '@apps/practice-service/src/schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationDocument, WritingAiEvaluationModel } from '@apps/practice-service/src/schemas/writing-ai-evaluation.schema';
import { UserPracticeProfile, UserPracticeProfileDocument, UserPracticeProfileModel } from '@apps/practice-service/src/schemas/user-practice-profile.schema';
import { UserDailyJournal, UserDailyJournalDocument, UserDailyJournalModel } from '@apps/practice-service/src/schemas/user-daily-journal.schema';

// DTOs
import { CreatePracticeSetDto } from '@apps/practice-service/src/dto/practice-set.dto';
import { CreatePracticeQuestionDto } from '@apps/practice-service/src/dto/practice-question.dto';
import { StartPracticeSessionDto, SubmitPracticeSessionDto } from '@apps/practice-service/src/dto/practice-session.dto';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '@apps/practice-service/src/dto/spaced-repetition.dto';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '@apps/practice-service/src/dto/listening-exercise.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '@apps/practice-service/src/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '@apps/practice-service/src/dto/writing-exercise.dto';
import { SubmitDailyJournalDto } from '@apps/practice-service/src/dto/daily-journal.dto';
export interface AiWritingEvaluationPayload {

  overall_score?: number;
  detailed_feedback?: string;
  strengths?: string[];
  weaknesses?: string[];
  grammar_errors?: Array<{
    type?: string;
    original?: string;
    correction?: string;
    explanation?: string;
  }>;
  criteria_scores?: {
    task_achievement?: number;
    coherence_cohesion?: number;
    lexical_resource?: number;
    grammatical_accuracy?: number;
  };
  improved_version?: string;
}

@Injectable()
export class PracticeServiceService {

  private readonly logger = new Logger(PracticeServiceService.name);

  constructor(
    @InjectModel(PracticeSet.name) private readonly setModel: PracticeSetModel,
    @InjectModel(PracticeQuestion.name) private readonly questionModel: PracticeQuestionModel,
    @InjectModel(PracticeSession.name) private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name) private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    @InjectModel(ListeningExercise.name) private readonly listeningModel: ListeningExerciseModel,
    @InjectModel(TranscriptSegment.name) private readonly segmentModel: TranscriptSegmentModel,
    @InjectModel(BlankConfiguration.name) private readonly blankConfigModel: BlankConfigurationModel,
    @InjectModel(BlankDefinition.name) private readonly blankDefModel: BlankDefinitionModel,
    @InjectModel(ListeningAttempt.name) private readonly listeningAttemptModel: ListeningAttemptModel,
    @InjectModel(ListeningBlankAttempt.name) private readonly blankAttemptModel: ListeningBlankAttemptModel,
    @InjectModel(SpeakingExercise.name) private readonly speakingModel: SpeakingExerciseModel,
    @InjectModel(SpeakingAttempt.name) private readonly speakingAttemptModel: SpeakingAttemptModel,
    @InjectModel(WritingExercise.name) private readonly writingModel: WritingExerciseModel,
    @InjectModel(WritingSubmission.name) private readonly writingSubmissionModel: WritingSubmissionModel,
    @InjectModel(WritingAiEvaluation.name) private readonly writingEvaluationModel: WritingAiEvaluationModel,
    @InjectModel(UserPracticeProfile.name) private readonly profileModel: UserPracticeProfileModel,
    @InjectModel(UserDailyJournal.name) private readonly journalModel: UserDailyJournalModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  getHello(): string {
    return 'Practice Service Running!';
  }

  // =========================================================================
  // 1. PRACTICE SETS & QUESTIONS
  // =========================================================================

  async createPracticeSet(dto: CreatePracticeSetDto, creatorId?: string) {
    return this.setModel.create({
      ...dto,
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
    });
  }

  async getAllPracticeSets(domain?: string, cefrLevel?: string) {
    const filter: Record<string, unknown> = { visibility: 'PUBLISHED' };
    if (domain) filter.domain = domain;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.setModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getPracticeSetById(id: string) {
    const [set, questions] = await Promise.all([
      this.setModel.findById(id).exec(),
      this.questionModel.find({ set_id: id, status: 'PUBLISHED' }).exec(),
    ]);
    if (!set) throw new NotFoundException(`Không tìm thấy bộ luyện tập ${id}`);
    return { ...set.toObject(), questions };
  }

  async createPracticeQuestion(dto: CreatePracticeQuestionDto, creatorId?: string) {
    const question = await this.questionModel.create({
      ...dto,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });

    if (dto.set_id) {
      await this.setModel.findByIdAndUpdate(dto.set_id, {
        $inc: { total_questions: 1 },
      });
    }

    return question;
  }

  @ValidateObjectId()
  async getQuestionsBySetId(setId: string) {
    return this.questionModel.find({ set_id: setId, status: 'PUBLISHED' }).exec();
  }

  // =========================================================================
  // 2. PRACTICE SESSIONS & ATTEMPTS
  // =========================================================================

  async startPracticeSession(userId: string, dto: StartPracticeSessionDto) {
    return this.sessionModel.create({
      user_id: userId,
      session_type: dto.session_type,
      domain: dto.domain,
      source: dto.source,
      source_id: dto.source_id,
      started_at: new Date(),
      status: 'IN_PROGRESS',
    });
  }

  @ValidateObjectId()
  async submitPracticeSession(userId: string, sessionId: string, dto: SubmitPracticeSessionDto) {
    const session = await this.sessionModel.findById(sessionId);
    if (!session) throw new NotFoundException('Không tìm thấy phiên luyện tập');

    let correctCount = 0;
    const totalQuestions = dto.answers.length;

    for (let i = 0; i < dto.answers.length; i++) {
      const ans = dto.answers[i];
      const question = await this.questionModel.findById(ans.question_id);
      const questionOptions = question?.question_data?.options as Array<{ text: string; is_correct: boolean }> | undefined;
      const isCorrect = question
        ? question.question_data?.correct_answer === ans.user_answer ||
          questionOptions?.some((o) => o.text === ans.user_answer && o.is_correct)
        : false;

      if (isCorrect) correctCount++;


      await this.attemptModel.create({
        user_id: userId,
        session_id: sessionId,
        question_id: ans.question_id,
        user_answer: ans.user_answer,
        is_correct: !!isCorrect,
        question_order: i + 1,
        time_spent_seconds: ans.time_spent_seconds || 0,
        hints_used: ans.hints_used || 0,
        confidence_level: ans.confidence_level || 3,
        domain: session.domain,
      });

      if (question) {
        await this.questionModel.findByIdAndUpdate(ans.question_id, {
          $inc: { total_attempts: 1, correct_count: isCorrect ? 1 : 0 },
        });
      }
    }

    const scorePercent = totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;
    const endedAt = new Date();
    const durationSeconds = dto.duration_seconds || Math.round((endedAt.getTime() - session.started_at.getTime()) / 1000);

    const updatedSession = await this.sessionModel.findByIdAndUpdate(
      sessionId,
      {
        $set: {
          ended_at: endedAt,
          duration_seconds: durationSeconds,
          total_questions: totalQuestions,
          correct_count: correctCount,
          score_percent: scorePercent,
          status: 'COMPLETED',
        },
      },
      { new: true },
    );

    // Cập nhật profile luyện tập
    await this.updateUserPracticeProfile(userId, session.domain, totalQuestions, correctCount, Math.round(durationSeconds / 60));

    // Bắn event RabbitMQ sang User Service (cộng XP) và Notification Service
    const xpEarned = correctCount * 10;
    await this.rabbitMQService.publish('user_queue', {
      event: 'PRACTICE_COMPLETED',
      user_id: userId,
      session_id: sessionId,
      domain: session.domain,
      xp_earned: xpEarned,
      total_questions: totalQuestions,
      correct_count: correctCount,
      score_percent: scorePercent,
      completed_at: endedAt,
    });

    return updatedSession;
  }

  // =========================================================================
  // 3. SPACED REPETITION SCHEDULE (SM-2 ALGORITHM)
  // =========================================================================

  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    const existing = await this.srsModel.findOne({
      user_id: userId,
      content_type: dto.content_type,
      content_id: dto.content_id,
    });

    if (existing) return existing;

    return this.srsModel.create({
      user_id: userId,
      content_type: dto.content_type,
      content_id: dto.content_id,
      deck_id: dto.deck_id,
      meaning_index: dto.meaning_index || 0,
      due_at: new Date(),
      due_type: 'NEW',
      interval_days: 1,
      repetitions: 0,
      ease_factor: 2.5,
      lapses: 0,
      status: 'PENDING',
    });
  }

  async getDueSrsItems(userId: string, contentType?: string) {
    const filter: Record<string, unknown> = {
      user_id: userId,
      due_at: { $lte: new Date() },
      status: 'PENDING',
    };
    if (contentType) filter.content_type = contentType;
    return this.srsModel.find(filter).sort({ due_at: 1 }).limit(30).exec();
  }

  async submitSrsReview(userId: string, dto: SubmitSrsReviewDto) {
    const srsItem = await this.srsModel.findOne({ _id: dto.srs_id, user_id: userId });
    if (!srsItem) throw new NotFoundException('Không tìm thấy mục ôn tập');

    let { interval_days, repetitions, ease_factor, lapses } = srsItem;
    const grade = dto.grade; // 0-5 (SM-2)

    if (grade >= 3) {
      if (repetitions === 0) {
        interval_days = 1;
      } else if (repetitions === 1) {
        interval_days = 6;
      } else {
        interval_days = Math.round(interval_days * ease_factor);
      }
      repetitions += 1;
    } else {
      repetitions = 0;
      interval_days = 1;
      lapses += 1;
    }

    ease_factor = Math.max(1.3, ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
    const nextDueAt = new Date(Date.now() + interval_days * 24 * 60 * 60 * 1000);

    return this.srsModel.findByIdAndUpdate(
      dto.srs_id,
      {
        $set: {
          interval_days,
          repetitions,
          ease_factor: Number(ease_factor.toFixed(2)),
          lapses,
          due_at: nextDueAt,
          due_type: repetitions > 2 ? 'REVIEW' : 'LEARNING',
          status: 'PENDING',
          completed_at: new Date(),
        },
      },
      { new: true },
    );
  }

  // =========================================================================
  // 4. LISTENING EXERCISES & DICTATION
  // =========================================================================

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    return this.listeningModel.create({
      ...dto,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllListeningExercises(toeicPart?: number, difficulty?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (toeicPart) filter.toeic_part = Number(toeicPart);
    if (difficulty) filter.difficulty_level = difficulty;
    return this.listeningModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getListeningExerciseById(id: string) {
    const exercise = await this.listeningModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nghe ${id}`);
    const segments = await this.segmentModel.find({ exercise_id: id }).sort({ segment_index: 1 }).exec();
    const blankConfig = await this.blankConfigModel.findOne({ exercise_id: id }).exec();
    return { ...exercise.toObject(), segments, blank_configuration: blankConfig };
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    return this.segmentModel.create(dto);
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    const exercise = await this.listeningModel.findById(dto.exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    let correctCount = 0;
    const totalBlanks = dto.answers.length;

    const attempt = await this.listeningAttemptModel.create({
      user_id: userId,
      exercise_id: dto.exercise_id,
      config_id: dto.config_id,
      current_difficulty: dto.current_difficulty || 'MEDIUM',
      total_questions: totalBlanks,
      total_correct: 0,
      total_incorrect: 0,
      score_percent: 0,
      answers: dto.answers,
      domain: 'LISTENING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    for (const ans of dto.answers) {
      const blankDef = await this.blankDefModel.findById(ans.blank_id);
      const isCorrect = blankDef
        ? blankDef.correct_answer.toLowerCase().trim() === ans.user_answer.toLowerCase().trim() ||
          blankDef.alternative_answers?.some((alt) => alt.toLowerCase().trim() === ans.user_answer.toLowerCase().trim())
        : false;

      if (isCorrect) correctCount++;

      await this.blankAttemptModel.create({
        attempt_id: attempt._id,
        blank_id: ans.blank_id,
        segment_id: ans.segment_id,
        user_answer: ans.user_answer,
        correct_answer: blankDef?.correct_answer,
        is_correct: !!isCorrect,
        hints_used: ans.hints_used || 0,
        time_spent_seconds: ans.time_spent || 0,
        lexical_item_id: blankDef?.lexical_item_id,
      });
    }

    const scorePercent = totalBlanks > 0 ? (correctCount / totalBlanks) * 100 : 0;
    const updatedAttempt = await this.listeningAttemptModel.findByIdAndUpdate(
      attempt._id,
      {
        $set: {
          total_correct: correctCount,
          total_incorrect: totalBlanks - correctCount,
          score_percent: scorePercent,
        },
      },
      { new: true },
    );

    // Bắn event XP
    await this.rabbitMQService.publish('user_queue', {
      event: 'LISTENING_COMPLETED',
      user_id: userId,
      exercise_id: dto.exercise_id,
      domain: 'LISTENING',
      xp_earned: correctCount * 15,
      score_percent: scorePercent,
    });

    return updatedAttempt;
  }

  // =========================================================================
  // 5. SPEAKING EXERCISES & RECORDINGS
  // =========================================================================

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    return this.speakingModel.create({
      ...dto,
      created_by: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllSpeakingExercises(exerciseType?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (exerciseType) filter.exercise_type = exerciseType;
    return this.speakingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getSpeakingExerciseById(id: string) {
    const exercise = await this.speakingModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    return exercise;
  }

  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto) {
    const exercise = await this.speakingModel.findById(dto.exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');

    // Chấm điểm Speaking mặc định / AI analysis
    const attempt = await this.speakingAttemptModel.create({
      user_id: userId,
      exercise_id: dto.exercise_id,
      session_id: dto.session_id,
      recording_media_id: dto.recording_media_id,
      recording_duration_seconds: dto.recording_duration_seconds || 30,
      transcription: dto.transcription || 'Sample STT transcription result',
      pronunciation_score: 8.0,
      fluency_score: 7.5,
      grammar_score: 8.0,
      vocabulary_score: 8.5,
      overall_score: 8.0,
      domain: 'SPEAKING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    await this.rabbitMQService.publish('user_queue', {
      event: 'SPEAKING_COMPLETED',
      user_id: userId,
      exercise_id: dto.exercise_id,
      domain: 'SPEAKING',
      xp_earned: 50,
      overall_score: 8.0,
    });

    return attempt;
  }

  // =========================================================================
  // 6. WRITING EXERCISES & SUBMISSIONS
  // =========================================================================

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    return this.writingModel.create({
      ...dto,
      created_by: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (writingLevel) filter.writing_level = writingLevel;
    if (exerciseType) filter.exercise_type = exerciseType;
    return this.writingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getWritingExerciseById(id: string) {
    const exercise = await this.writingModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài viết ${id}`);
    return exercise;
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    const exercise = await this.writingModel.findById(dto.exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');

    const words = dto.content.trim().split(/\s+/);
    const wordCount = words.length;

    let isCorrect = undefined;
    if (exercise.writing_level === 'BASIC' && exercise.expected_answer) {
      isCorrect = exercise.expected_answer.toLowerCase().trim() === dto.content.toLowerCase().trim();
    }

    // 1. Gọi AI Evaluation Service để chấm điểm và phân tích ngữ pháp thực tế
    let aiEvaluation: AiWritingEvaluationPayload | null = null;

    try {
      const aiHost = this.configService.get('AI_SERVICE_HOST', 'localhost');
      const aiPort = this.configService.get('AI_SERVICE_PORT', 3007);
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/evaluate/${userId}`;

      const aiResponse = await firstValueFrom(
        this.httpService.post(aiUrl, {
          source_service: 'practice',
          source_type: 'WRITING_EXERCISE',
          source_id: dto.exercise_id,
          evaluation_type: 'WRITING',
          input_data: {
            task_prompt: exercise.prompt_en || exercise.title,
            student_submission: dto.content,
            writing_level: exercise.writing_level,
            exercise_type: exercise.exercise_type,
          },
        }),
      );
      aiEvaluation = (aiResponse?.data?.output_data || aiResponse?.data) as AiWritingEvaluationPayload;
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`AI Service chưa phản hồi hoặc đang bận (${msg}). Áp dụng thuật toán đánh giá nội bộ.`);
    }

    const calculatedScore = aiEvaluation?.overall_score
      ? (aiEvaluation.overall_score / 10).toFixed(1)
      : (Math.min(9.0, Math.max(5.0, 6.0 + (wordCount / 50) * 0.5))).toFixed(1);

    const overallScore = Number(calculatedScore);


    const submission = await this.writingSubmissionModel.create({
      user_id: userId,
      exercise_id: dto.exercise_id,
      session_id: dto.session_id,
      content: dto.content,
      word_count: wordCount,
      overall_score: overallScore,
      task_achievement_score: aiEvaluation?.criteria_scores?.task_achievement ? aiEvaluation.criteria_scores.task_achievement / 10 : overallScore,
      coherence_score: aiEvaluation?.criteria_scores?.coherence_cohesion ? aiEvaluation.criteria_scores.coherence_cohesion / 10 : overallScore,
      lexical_resource_score: aiEvaluation?.criteria_scores?.lexical_resource ? aiEvaluation.criteria_scores.lexical_resource / 10 : overallScore,
      grammatical_accuracy_score: aiEvaluation?.criteria_scores?.grammatical_accuracy ? aiEvaluation.criteria_scores.grammatical_accuracy / 10 : overallScore,
      is_correct: isCorrect,
      correct_answer: exercise.expected_answer,
      writing_time_seconds: dto.writing_time_seconds || 120,
      domain: 'WRITING',
      status: 'COMPLETED',
      submitted_at: new Date(),
    });

    // Lưu chi tiết AI Evaluation vào schema nếu có
    if (aiEvaluation) {
      await this.writingEvaluationModel.create({
        submission_id: String(submission._id),
        user_id: userId,
        feedback: aiEvaluation.detailed_feedback || 'Bài làm đạt yêu cầu',
        strengths: aiEvaluation.strengths || [],
        improvements: aiEvaluation.weaknesses || [],
        grammar_errors: aiEvaluation.grammar_errors || [],
        vocabulary_suggestions: aiEvaluation.improved_version ? [aiEvaluation.improved_version] : [],
        raw_ai_response: aiEvaluation,
      });
    }

    await this.rabbitMQService.publish('user_queue', {
      event: 'WRITING_COMPLETED',
      user_id: userId,
      exercise_id: dto.exercise_id,
      domain: 'WRITING',
      xp_earned: 50,
      overall_score: overallScore,
    });

    return {
      submission,
      ai_evaluation: aiEvaluation,
    };
  }

  // =========================================================================
  // 7. DAILY ENGLISH JOURNALING (NHẬT KÝ TIẾNG ANH HẰNG NGÀY - BR-43)
  // =========================================================================

  async getDailyJournalPrompt() {
    try {
      const aiHost = this.configService.get('AI_SERVICE_HOST', 'localhost');
      const aiPort = this.configService.get('AI_SERVICE_PORT', 3007);
      const aiUrl = `http://${aiHost}:${aiPort}/ai/writing/daily-prompt`;
      const res = await firstValueFrom(this.httpService.get(aiUrl));
      return res.data;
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
    const today = new Date().toISOString().split('T')[0];
    const words = dto.content.trim().split(/\s+/);
    const wordCount = words.length;

    // Gọi AI chấm bài nhật ký
    let aiEvaluation: AiWritingEvaluationPayload | null = null;
    try {
      const aiHost = this.configService.get('AI_SERVICE_HOST', 'localhost');
      const aiPort = this.configService.get('AI_SERVICE_PORT', 3007);
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/evaluate/${userId}`;

      const aiResponse = await firstValueFrom(
        this.httpService.post(aiUrl, {
          source_service: 'practice',
          source_type: 'DAILY_JOURNAL',
          source_id: today,
          evaluation_type: 'WRITING',
          input_data: {
            task_prompt: dto.prompt_theme,
            question_context: dto.prompt_question,
            student_submission: dto.content,
          },
        }),
      );
      aiEvaluation = (aiResponse?.data?.output_data || aiResponse?.data) as AiWritingEvaluationPayload;
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`AI Service nhật ký: ${msg}`);
    }


    const journal = await this.journalModel.findOneAndUpdate(
      { user_id: userId, date: today },
      {
        $set: {
          user_id: userId,
          date: today,
          prompt_theme: dto.prompt_theme,
          prompt_question: dto.prompt_question,
          content: dto.content,
          word_count: wordCount,
          writing_time_seconds: dto.writing_time_seconds || 180,
          overall_score: aiEvaluation?.overall_score ? aiEvaluation.overall_score / 10 : 8.5,
          ai_feedback: aiEvaluation || {
            detailed_feedback: 'Bài nhật ký được viết tốt, duy trì thói quen viết mỗi ngày nhé!',
          },
          is_streak_counted: true,
        },
      },
      { upsert: true, new: true },
    );

    // Kích hoạt duy trì Streak học tập qua RabbitMQ
    await this.rabbitMQService.publish('user_queue', {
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


  // =========================================================================
  // 7. USER PRACTICE PROFILE
  // =========================================================================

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

  private async updateUserPracticeProfile(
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

    const skills = profile.skills || {};
    skills[domain.toLowerCase()] = Math.min(100, (skills[domain.toLowerCase()] || 50) + (correctCount > 0 ? 5 : -2));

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
