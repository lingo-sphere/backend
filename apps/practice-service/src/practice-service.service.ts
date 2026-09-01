/**
 * @file practice-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ practice-service
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { OutboxService, RabbitMQService, ValidateObjectId } from '@libs/common/src';
import { PracticeSet, PracticeSetModel } from '@apps/practice-service/src/schemas/practice-set.schema';
import { PracticeQuestion, PracticeQuestionModel } from '@apps/practice-service/src/schemas/practice-question.schema';
import { PracticeSession, PracticeSessionModel } from '@apps/practice-service/src/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptModel } from '@apps/practice-service/src/schemas/practice-attempt.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';
import { ListeningExercise, ListeningExerciseModel } from '@apps/practice-service/src/schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentModel } from '@apps/practice-service/src/schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationModel } from '@apps/practice-service/src/schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionModel } from '@apps/practice-service/src/schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptModel } from '@apps/practice-service/src/schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptModel } from '@apps/practice-service/src/schemas/listening-blank-attempt.schema';
import { SpeakingExercise, SpeakingExerciseModel } from '@apps/practice-service/src/schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptModel } from '@apps/practice-service/src/schemas/speaking-attempt.schema';
import { WritingExercise, WritingExerciseModel } from '@apps/practice-service/src/schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionModel } from '@apps/practice-service/src/schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationModel } from '@apps/practice-service/src/schemas/writing-ai-evaluation.schema';
import { UserPracticeProfile, UserPracticeProfileModel } from '@apps/practice-service/src/schemas/user-practice-profile.schema';
import { UserDailyJournal, UserDailyJournalModel } from '@apps/practice-service/src/schemas/user-daily-journal.schema';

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
    private readonly outboxService: OutboxService,
  ) {}

  getHello(): string {
    return 'Practice Service Running!';
  }

  async createPracticeSet(dto: CreatePracticeSetDto, creatorId?: string) {
    const { name, name_vi, description, description_vi, set_type, domain, toeic_skill, difficulty_level, cefr_level, tags } = dto;
    return this.setModel.create({
      name,
      name_vi,
      description,
      description_vi,
      set_type,
      domain,
      toeic_skill,
      difficulty_level,
      cefr_level,
      tags: tags,
      total_questions: 0,
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
      visibility: 'PUBLISHED',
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
    const { set_id, question_type, domain, question_text_en, question_text_vi, instruction_en, instruction_vi, media_id, media_type, question_data, difficulty_level, cefr_level, lexical_item_id, grammar_point_id, topic_id, ipa_symbol_id } = dto;
    const question = await this.questionModel.create({
      set_id,
      question_type,
      domain,
      question_text_en,
      question_text_vi,
      instruction_en,
      instruction_vi,
      media_id,
      media_type,
      question_data,
      difficulty_level,
      cefr_level,
      lexical_item_id,
      grammar_point_id,
      topic_id,
      ipa_symbol_id,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });

    if (set_id) {
      await this.setModel.findByIdAndUpdate(set_id, {
        $inc: { total_questions: 1 },
      });
    }

    return question;
  }

  @ValidateObjectId()
  async getQuestionsBySetId(setId: string) {
    return this.questionModel.find({ set_id: setId, status: 'PUBLISHED' }).exec();
  }

  async startPracticeSession(userId: string, dto: StartPracticeSessionDto) {
    const { session_type, domain, source, source_id } = dto;
    return this.sessionModel.create({
      user_id: userId,
      session_type,
      domain,
      source,
      source_id,
      started_at: new Date(),
      status: 'IN_PROGRESS',
    });
  }

  @ValidateObjectId()
  async submitPracticeSession(userId: string, sessionId: string, dto: SubmitPracticeSessionDto) {
    const { answers, duration_seconds } = dto;
    const session = await this.sessionModel.findById(sessionId);
    if (!session) throw new NotFoundException('Không tìm thấy phiên luyện tập');

    let correctCount = 0;
    const totalQuestions = answers.length;

    for (let i = 0; i < answers.length; i++) {
      const ans = answers[i];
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
        time_spent_seconds: ans.time_spent_seconds,
        hints_used: ans.hints_used,
        confidence_level: ans.confidence_level !== undefined ? ans.confidence_level : 0,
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
    const totalDurationSeconds = duration_seconds !== undefined ? duration_seconds : Math.round((endedAt.getTime() - session.started_at.getTime()) / 1000);

    const updatedSession = await this.sessionModel.findByIdAndUpdate(
      sessionId,
      {
        $set: {
          ended_at: endedAt,
          duration_seconds: totalDurationSeconds,
          total_questions: totalQuestions,
          correct_count: correctCount,
          score_percent: scorePercent,
          status: 'COMPLETED',
        },
      },
      { new: true },
    );

    await this.updateUserPracticeProfile(userId, session.domain, totalQuestions, correctCount, Math.round(totalDurationSeconds / 60));

    const xpEarned = correctCount * 10;
    await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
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

  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    const { content_type, content_id, deck_id, meaning_index } = dto;
    const existing = await this.srsModel.findOne({
      user_id: userId,
      content_type,
      content_id,
    });

    if (existing) return existing;

    return this.srsModel.create({
      user_id: userId,
      content_type,
      content_id,
      deck_id,
      meaning_index: meaning_index,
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
    const { srs_id, grade } = dto;
    const srsItem = await this.srsModel.findOne({ _id: srs_id, user_id: userId });
    if (!srsItem) throw new NotFoundException('Không tìm thấy mục ôn tập');

    let { interval_days, repetitions, ease_factor, lapses } = srsItem;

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
      srs_id,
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

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    const { title, title_vi, description, media_id, media_type, duration_seconds, transcript, toeic_part, difficulty_level, target_lexical_item_ids } = dto;
    return this.listeningModel.create({
      title,
      title_vi,
      description,
      media_id,
      media_type,
      duration_seconds,
      transcript,
      toeic_part,
      difficulty_level,
      target_lexical_item_ids: target_lexical_item_ids,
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
    const { exercise_id, segment_index, start_time, end_time, text_en, text_vi, speaker } = dto;
    return this.segmentModel.create({
      exercise_id,
      segment_index,
      start_time,
      end_time,
      text_en,
      text_vi,
      speaker: speaker,
    });
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    const { exercise_id, config_id, current_difficulty, answers } = dto;
    const exercise = await this.listeningModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    let correctCount = 0;
    const totalBlanks = answers.length;

    const attempt = await this.listeningAttemptModel.create({
      user_id: userId,
      exercise_id,
      config_id,
      current_difficulty: current_difficulty,
      total_questions: totalBlanks,
      total_correct: 0,
      total_incorrect: 0,
      score_percent: 0,
      answers,
      domain: 'LISTENING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    for (const ans of answers) {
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
        hints_used: ans.hints_used,
        time_spent_seconds: ans.time_spent,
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

    await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
      event: 'LISTENING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'LISTENING',
      xp_earned: correctCount * 15,
      score_percent: scorePercent,
    });

    return updatedAttempt;
  }

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, exercise_type, prompt_text_en, prompt_text_vi, prompt_media_id, reference_media_id, source_text, target_lexical_item_ids, expected_keywords, preparation_time_seconds, response_time_seconds } = dto;
    return this.speakingModel.create({
      title,
      title_vi,
      description,
      exercise_type,
      prompt_text_en,
      prompt_text_vi,
      prompt_media_id,
      reference_media_id,
      source_text,
      target_lexical_item_ids: target_lexical_item_ids,
      expected_keywords: expected_keywords,
      preparation_time_seconds: preparation_time_seconds,
      response_time_seconds: response_time_seconds,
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
    const { exercise_id, session_id, recording_media_id, recording_duration_seconds, transcription, pronunciation_score, fluency_score, overall_score } = dto;
    const exercise = await this.speakingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');

    const exactPronunciation = pronunciation_score !== undefined ? pronunciation_score : 0;
    const exactFluency = fluency_score !== undefined ? fluency_score : 0;
    const exactOverall = overall_score !== undefined ? overall_score : 0;

    const attempt = await this.speakingAttemptModel.create({
      user_id: userId,
      exercise_id,
      session_id,
      recording_media_id,
      recording_duration_seconds: recording_duration_seconds ? recording_duration_seconds : 0,
      transcription: transcription ? transcription : '',
      pronunciation_score: exactPronunciation,
      fluency_score: exactFluency,
      grammar_score: exactOverall,
      vocabulary_score: exactOverall,
      overall_score: exactOverall,
      domain: 'SPEAKING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'SPEAKING_COMPLETED', {
      event: 'SPEAKING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'SPEAKING',
      xp_earned: 50,
      overall_score: exactOverall,
      timestamp: new Date().toISOString(),
    });

    return attempt;
  }

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, exercise_type, writing_level, prompt_en, prompt_vi, instructions, reference_media_id, expected_answer, keywords, min_words, max_words } = dto;
    return this.writingModel.create({
      title,
      title_vi,
      description,
      exercise_type,
      writing_level,
      prompt_en,
      prompt_vi,
      instructions,
      reference_media_id,
      expected_answer,
      keywords: keywords,
      min_words: min_words,
      max_words: max_words,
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
    const { exercise_id, session_id, content, writing_time_seconds } = dto;
    const exercise = await this.writingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');

    const words = content.trim().split(/\s+/);
    const wordCount = words.length;

    let isCorrect = undefined;
    if (exercise.writing_level === 'BASIC' && exercise.expected_answer) {
      isCorrect = exercise.expected_answer.toLowerCase().trim() === content.toLowerCase().trim();
    }

    let aiEvaluation: AiWritingEvaluationPayload | null = null;

    try {
      const aiHost = this.configService.getOrThrow<string>('ai.host');
      const aiPort = this.configService.getOrThrow<number>('ai.port');
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/evaluate/${userId}`;

      const aiResponse = await firstValueFrom(
        this.httpService.post(aiUrl, {
          source_service: 'practice',
          source_type: 'WRITING_EXERCISE',
          source_id: exercise_id,
          evaluation_type: 'WRITING',
          input_data: {
            task_prompt: exercise.prompt_en ? exercise.prompt_en : exercise.title,
            student_submission: content,
            writing_level: exercise.writing_level,
            exercise_type: exercise.exercise_type,
          },
        }),
      );
      aiEvaluation = (aiResponse?.data?.output_data ? aiResponse.data.output_data : aiResponse?.data) as AiWritingEvaluationPayload;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`AI Service chưa phản hồi (${msg}).`);
    }

    const overallScore = aiEvaluation && aiEvaluation.overall_score !== undefined
      ? Number((aiEvaluation.overall_score / 10).toFixed(1))
      : 0;

    const submission = await this.writingSubmissionModel.create({
      user_id: userId,
      exercise_id,
      session_id,
      content,
      word_count: wordCount,
      overall_score: overallScore,
      task_achievement_score: aiEvaluation?.criteria_scores?.task_achievement ? aiEvaluation.criteria_scores.task_achievement / 10 : overallScore,
      coherence_score: aiEvaluation?.criteria_scores?.coherence_cohesion ? aiEvaluation.criteria_scores.coherence_cohesion / 10 : overallScore,
      lexical_resource_score: aiEvaluation?.criteria_scores?.lexical_resource ? aiEvaluation.criteria_scores.lexical_resource / 10 : overallScore,
      grammatical_accuracy_score: aiEvaluation?.criteria_scores?.grammatical_accuracy ? aiEvaluation.criteria_scores.grammatical_accuracy / 10 : overallScore,
      is_correct: isCorrect,
      correct_answer: exercise.expected_answer,
      writing_time_seconds: writing_time_seconds ? writing_time_seconds : 0,
      domain: 'WRITING',
      status: 'COMPLETED',
      submitted_at: new Date(),
    });

    if (aiEvaluation) {
      await this.writingEvaluationModel.create({
        submission_id: String(submission._id),
        user_id: userId,
        feedback: aiEvaluation.detailed_feedback ? aiEvaluation.detailed_feedback : '',
        strengths: aiEvaluation.strengths ? aiEvaluation.strengths : [],
        improvements: aiEvaluation.weaknesses ? aiEvaluation.weaknesses : [],
        grammar_errors: aiEvaluation.grammar_errors ? aiEvaluation.grammar_errors : [],
        vocabulary_suggestions: aiEvaluation.improved_version ? [aiEvaluation.improved_version] : [],
        raw_ai_response: aiEvaluation,
      });
    }

    await this.outboxService.createEvent('user_queue', 'WRITING_COMPLETED', {
      event: 'WRITING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'WRITING',
      xp_earned: 50,
      overall_score: overallScore,
    });

    return {
      submission,
      ai_evaluation: aiEvaluation,
    };
  }

  async getDailyJournalPrompt() {
    try {
      const aiHost = this.configService.getOrThrow<string>('ai.host');
      const aiPort = this.configService.getOrThrow<number>('ai.port');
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
    const { content, prompt_theme, prompt_question, writing_time_seconds } = dto;
    const today = new Date().toISOString().split('T')[0];
    const words = content.trim().split(/\s+/);
    const wordCount = words.length;

    let aiEvaluation: AiWritingEvaluationPayload | null = null;
    try {
      const aiHost = this.configService.getOrThrow<string>('ai.host');
      const aiPort = this.configService.getOrThrow<number>('ai.port');
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/evaluate/${userId}`;

      const aiResponse = await firstValueFrom(
        this.httpService.post(aiUrl, {
          source_service: 'practice',
          source_type: 'DAILY_JOURNAL',
          source_id: today,
          evaluation_type: 'WRITING',
          input_data: {
            task_prompt: prompt_theme,
            question_context: prompt_question,
            student_submission: content,
          },
        }),
      );
      aiEvaluation = (aiResponse?.data?.output_data ? aiResponse.data.output_data : aiResponse?.data) as AiWritingEvaluationPayload;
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
