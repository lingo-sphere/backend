/**
 * @file pronunciation-practice.service.ts
 * @description Service quản lý bài tập phát âm/IPA
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { PronunciationExercise, PronunciationExerciseModel, PronunciationExercisePlain } from '../schemas/pronunciation-exercise.schema';
import { PronunciationAttempt, PronunciationAttemptModel } from '../schemas/pronunciation-attempt.schema';
import { CreatePronunciationExerciseDto, SubmitPronunciationAttemptDto } from '../dto/pronunciation.dto';

@Injectable()
export class PronunciationPracticeService {
  constructor(
    @InjectModel(PronunciationExercise.name) private readonly exerciseModel: PronunciationExerciseModel,
    @InjectModel(PronunciationAttempt.name) private readonly attemptModel: PronunciationAttemptModel,
    private readonly outboxService: OutboxService,
  ) {}

  async createExercise(dto: CreatePronunciationExerciseDto, creatorId?: string) {
    const { title, title_vi, exercise_type, prompt_text, prompt_text_vi, instruction, instruction_vi,
      target_phonemes, target_words, target_ipa, target_ipa_uk, stress_pattern, word_with_stress,
      audio_id, audio_type, options, correct_answer, minimal_pair, lexical_item_id, phonetics_knowledge_id,
      context_id, context_path, difficulty_level, cefr_level, rubric, target_sentence, target_sentence_vi } = dto;

    return this.exerciseModel.create({
      title, title_vi, domain: 'PRONUNCIATION', exercise_type, prompt_text, prompt_text_vi,
      instruction, instruction_vi, target_phonemes: target_phonemes || [], target_words: target_words || [],
      target_ipa, target_ipa_uk, stress_pattern, word_with_stress, audio_id, audio_type,
      options: options || [], correct_answer, minimal_pair, lexical_item_id, phonetics_knowledge_id,
      context_id, context_path: context_path || [], difficulty_level: difficulty_level || 'MEDIUM',
      cefr_level: cefr_level || 'B1',
      rubric: rubric || { pronunciation_score: 25, rhythm_score: 25, intonation_score: 25, clarity_score: 25 },
      target_sentence, target_sentence_vi, creator_id: creatorId, status: 'PUBLISHED',
    });
  }

  async getAllExercises(options?: {
    exercise_type?: string; phonetics_knowledge_id?: string; context_id?: string;
    cefr_level?: string; difficulty_level?: string; lexical_item_id?: string; limit?: number; page?: number;
  }) {
    const { exercise_type, phonetics_knowledge_id, context_id, cefr_level, difficulty_level, lexical_item_id, limit = 20, page = 1 } = options || {};
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (exercise_type) filter.exercise_type = exercise_type;
    if (phonetics_knowledge_id) filter.phonetics_knowledge_id = phonetics_knowledge_id;
    if (context_id) filter.context_id = context_id;
    if (cefr_level) filter.cefr_level = cefr_level;
    if (difficulty_level) filter.difficulty_level = difficulty_level;
    if (lexical_item_id) filter.lexical_item_id = lexical_item_id;

    const skip = (page - 1) * limit;
    const [exercises, total] = await Promise.all([
      this.exerciseModel.find(filter).skip(skip).limit(limit).sort({ created_at: -1 }).exec(),
      this.exerciseModel.countDocuments(filter).exec(),
    ]);

    return { exercises, pagination: { total, page, limit, total_pages: Math.ceil(total / limit) } };
  }

  @ValidateObjectId()
  async getExerciseById(id: string) {
    const exercise = await this.exerciseModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài tập phát âm ${id}`);
    return exercise;
  }

  async getExercisesByLexicalItem(lexicalItemId: string) {
    return this.exerciseModel.find({ lexical_item_id: lexicalItemId, status: 'PUBLISHED' }).exec();
  }

  async getMinimalPairExercises(phoneticsKnowledgeId?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED', exercise_type: 'MINIMAL_PAIR_LISTEN' };
    if (phoneticsKnowledgeId) filter.phonetics_knowledge_id = phoneticsKnowledgeId;
    return this.exerciseModel.find(filter).exec();
  }

  async submitAttempt(userId: string, dto: SubmitPronunciationAttemptDto) {
    const { exercise_id, session_id, recording_media_id, recording_duration_seconds, user_transcription,
      transcription_confidence, ai_evaluation, user_guess, user_selected_option, preparation_time_seconds, recording_time_seconds } = dto;

    const exercise = await this.exerciseModel.findById(exercise_id).lean() as PronunciationExercisePlain | null;
    if (!exercise) throw new NotFoundException('Không tìm thấy bài tập phát âm');

    let isCorrect = false;
    let ipaAccuracy = 0;
    let stressAccuracy = 0;

    if (ai_evaluation) {
      isCorrect = ai_evaluation.overall_score >= 70;
      ipaAccuracy = this.calculateIpaAccuracy(user_transcription, exercise.target_ipa);
      stressAccuracy = exercise.stress_pattern ? this.calculateStressAccuracy(user_transcription, exercise.stress_pattern) : 0;
    } else if (exercise.exercise_type === 'MINIMAL_PAIR_LISTEN' && user_selected_option) {
      isCorrect = user_selected_option === exercise.correct_answer;
    } else if (exercise.exercise_type === 'WORD_TRANSCRIPTION' && user_guess) {
      isCorrect = user_guess.toLowerCase().trim() === exercise.target_ipa?.toLowerCase().trim();
    }

    const attempt = await this.attemptModel.create({
      user_id: userId, exercise_id, session_id, domain: 'PRONUNCIATION',
      recording_media_id, recording_duration_seconds: recording_duration_seconds || 0,
      user_transcription, transcription_confidence, ai_evaluation,
      pronunciation_score: ai_evaluation?.pronunciation_score || 0,
      rhythm_score: ai_evaluation?.rhythm_score || 0,
      intonation_score: ai_evaluation?.intonation_score || 0,
      clarity_score: ai_evaluation?.clarity_score || 0,
      overall_score: ai_evaluation?.overall_score || (isCorrect ? 100 : 0),
      target_ipa: exercise.target_ipa, ipa_accuracy_percentage: ipaAccuracy,
      target_stress: exercise.stress_pattern, stress_accuracy_percentage: stressAccuracy,
      user_guess, is_transcription_correct: user_guess ? isCorrect : undefined,
      user_selected_option, is_minimal_pair_correct: user_selected_option ? isCorrect : undefined,
      preparation_time_seconds: preparation_time_seconds || 0, recording_time_seconds: recording_time_seconds || 0,
      classification_snapshot: {
        exercise_type: exercise.exercise_type, phonetics_knowledge_id: exercise.phonetics_knowledge_id,
        target_phonemes: exercise.target_phonemes || [], context_id: exercise.context_id, cefr_level: exercise.cefr_level,
      },
      status: 'COMPLETED', started_at: new Date(Date.now() - (preparation_time_seconds || 0) * 1000), completed_at: new Date(),
    });

    await this.exerciseModel.findByIdAndUpdate(exercise_id, { $inc: { total_attempts: 1 } });

    await this.outboxService.createEvent('user_queue', 'PRONUNCIATION_COMPLETED', {
      event: 'PRONUNCIATION_COMPLETED', user_id: userId, exercise_id, domain: 'PRONUNCIATION',
      xp_earned: Math.round((ai_evaluation?.overall_score || (isCorrect ? 100 : 0)) / 10),
      overall_score: ai_evaluation?.overall_score || (isCorrect ? 100 : 0),
    });

    return attempt;
  }

  async getAttemptHistory(userId: string, options?: { exercise_id?: string; exercise_type?: string; limit?: number }) {
    const { exercise_id, limit = 20 } = options || {};
    const matchStage: Record<string, any> = { user_id: userId, status: 'COMPLETED' };
    if (exercise_id) matchStage.exercise_id = exercise_id;

    return this.attemptModel.aggregate([
      { $match: matchStage }, { $sort: { completed_at: -1 } }, { $limit: limit },
      { $lookup: { from: 'pronunciation_exercises', localField: 'exercise_id', foreignField: '_id', as: 'exercise' } },
      { $unwind: { path: '$exercise', preserveNullAndEmptyArrays: true } },
    ]);
  }

  async getBestAttempt(userId: string, exerciseId: string) {
    return this.attemptModel.findOne({ user_id: userId, exercise_id: exerciseId, status: 'COMPLETED' })
      .sort({ overall_score: -1 }).exec();
  }

  private calculateIpaAccuracy(userTranscription: string | undefined, targetIpa: string | undefined): number {
    if (!userTranscription || !targetIpa) return 0;
    const user = userTranscription.toLowerCase().replace(/\s+/g, '');
    const target = targetIpa.toLowerCase().replace(/\s+/g, '');
    if (user === target) return 100;
    const maxLength = Math.max(user.length, target.length);
    if (maxLength === 0) return 100;
    return Math.round((1 - this.levenshteinDistance(user, target) / maxLength) * 100);
  }

  private calculateStressAccuracy(userTranscription: string | undefined, targetStress: string): number {
    if (!userTranscription) return 0;
    const userStress = userTranscription.replace(/[^ˈˌ]/g, '');
    const targetStressMarkers = targetStress.replace(/[^ˈˌ]/g, '');
    if (userStress === targetStressMarkers) return 100;
    const maxLength = Math.max(userStress.length, targetStressMarkers.length);
    if (maxLength === 0) return 100;
    return Math.round((1 - this.levenshteinDistance(userStress, targetStressMarkers) / maxLength) * 100);
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
        }
      }
    }
    return matrix[b.length][a.length];
  }
}
