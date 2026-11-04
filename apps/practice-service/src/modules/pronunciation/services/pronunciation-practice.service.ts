/**
 * @file pronunciation-practice.service.ts
 * @description Service quản lý bài tập phát âm/IPA
 */

import { Injectable, Logger, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { PronunciationExercise, PronunciationExerciseModel } from '../schemas/pronunciation-exercise.schema';
import { PronunciationAttempt, PronunciationAttemptModel } from '../schemas/pronunciation-attempt.schema';
import { CreatePronunciationExerciseDto, SubmitPronunciationAttemptDto } from '../dto/pronunciation.dto';
import { UserSpeakingProfileService } from '../../core/services/user-speaking-profile.service';
import { UserPracticeProfileService } from '../../core/services/user-practice-profile.service';

@Injectable()
export class PronunciationPracticeService {
  private readonly logger = new Logger(PronunciationPracticeService.name);

  constructor(
    @InjectModel(PronunciationExercise.name) private readonly exerciseModel: PronunciationExerciseModel,
    @InjectModel(PronunciationAttempt.name) private readonly attemptModel: PronunciationAttemptModel,
    private readonly outboxService: OutboxService,
    @Inject(forwardRef(() => UserSpeakingProfileService))
    private readonly speakingProfileService: UserSpeakingProfileService,
    @Inject(forwardRef(() => UserPracticeProfileService))
    private readonly practiceProfileService: UserPracticeProfileService,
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

    const exercise = await this.exerciseModel.findById(exercise_id).lean() as any;
    if (!exercise) throw new NotFoundException('Không tìm thấy bài tập phát âm');

    let isCorrect = false;
    let ipaAccuracy = 0;
    let stressAccuracy = 0;

    if (ai_evaluation) {
      isCorrect = ai_evaluation.overall_score >= 70;
      ipaAccuracy = this.calculateIpaAccuracy(user_transcription, exercise.target_ipa);
      stressAccuracy = exercise.stress_pattern ? this.calculateStressAccuracy(user_transcription, exercise.stress_pattern) : 0;
    } else if (user_selected_option !== undefined && user_selected_option !== null && String(user_selected_option).trim() !== '') {
      const cleanUser = String(user_selected_option).trim().toLowerCase();
      const cleanCorrect = String(exercise.correct_answer || '').trim().toLowerCase();
      const cleanTargetIpa = String(exercise.target_ipa || '').trim().toLowerCase();
      isCorrect = cleanUser === cleanCorrect || cleanUser === cleanTargetIpa;
    } else if (user_guess !== undefined && user_guess !== null && String(user_guess).trim() !== '') {
      const cleanGuess = String(user_guess).trim().toLowerCase();
      const cleanCorrect = String(exercise.correct_answer || '').trim().toLowerCase();
      const cleanTargetIpa = String(exercise.target_ipa || '').trim().toLowerCase();
      isCorrect = cleanGuess === cleanCorrect || cleanGuess === cleanTargetIpa;
    }

    // Xác định expected_phoneme và actual_phoneme
    let expectedPhoneme = exercise.target_phonemes?.[0] || '';
    let actualPhoneme = dto.actual_phoneme || '';

    if (!isCorrect && !actualPhoneme) {
      if (exercise.exercise_type === 'MINIMAL_PAIR_LISTEN' && exercise.minimal_pair) {
        const pair = exercise.minimal_pair;
        const userChoice = String(user_selected_option || user_guess || '').trim().toLowerCase();
        const isChoiceA = userChoice === String(pair.word_a || '').toLowerCase();
        const isChoiceB = userChoice === String(pair.word_b || '').toLowerCase();
        const isCorrectA = String(exercise.correct_answer || '').toLowerCase() === String(pair.word_a || '').toLowerCase();

        if (isCorrectA && isChoiceB) {
          if (exercise.target_phonemes?.length >= 2) {
            expectedPhoneme = exercise.target_phonemes[0];
            actualPhoneme = exercise.target_phonemes[1];
          }
        } else if (!isCorrectA && isChoiceA) {
          if (exercise.target_phonemes?.length >= 2) {
            expectedPhoneme = exercise.target_phonemes[1];
            actualPhoneme = exercise.target_phonemes[0];
          }
        }
      } else if (exercise.exercise_type === 'PHONEME_LISTEN' || exercise.exercise_type === 'WORD_TRANSCRIPTION') {
        const userChoice = String(user_selected_option || user_guess || '').trim();
        if (userChoice) {
          actualPhoneme = userChoice;
        }
      }
    }

    const replaysCount = Math.max(1, Number(dto.audio_replays_count) || 1);
    const timeSpent = Math.max(1, Number(dto.time_spent_seconds) || Number(dto.preparation_time_seconds) || 5);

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
      audio_replays_count: replaysCount,
      time_spent_seconds: timeSpent,
      actual_phoneme: actualPhoneme || undefined,
      preparation_time_seconds: preparation_time_seconds || 0, recording_time_seconds: recording_time_seconds || 0,
      classification_snapshot: {
        exercise_type: exercise.exercise_type, phonetics_knowledge_id: exercise.phonetics_knowledge_id,
        target_phonemes: exercise.target_phonemes || [], context_id: exercise.context_id, cefr_level: exercise.cefr_level,
      },
      status: 'COMPLETED', started_at: new Date(Date.now() - timeSpent * 1000), completed_at: new Date(),
    });

    await this.exerciseModel.findByIdAndUpdate(exercise_id, { $inc: { total_attempts: 1 } });

    // Ghi nhận lỗi âm vị nếu trả lời sai
    if (!isCorrect && expectedPhoneme && actualPhoneme && expectedPhoneme !== actualPhoneme) {
      try {
        await this.speakingProfileService.recordPhonemeError(userId, expectedPhoneme, actualPhoneme);
      } catch (errPhoneme) {
        this.logger.warn(`Lỗi ghi nhận chronic phoneme error: ${errPhoneme}`);
      }
    }

    // Cập nhật ngược lại Phoneme Mastery trong UserSpeakingProfile
    try {
      const targetPhonemes = exercise.target_phonemes || [];
      if (targetPhonemes.length > 0) {
        await this.speakingProfileService.recordIpaPracticeEvidence(
          userId,
          targetPhonemes,
          exercise.exercise_type,
          isCorrect,
          ai_evaluation?.overall_score || (isCorrect ? 100 : 0),
          exercise.target_words?.[0] || exercise.minimal_pair?.word_a,
          exercise.target_ipa || exercise.minimal_pair?.ipa_a,
        );
      }
    } catch (profErr) {
      this.logger.warn(`Lỗi cập nhật phoneme mastery sau bài tập IPA: ${profErr}`);
    }

    // Cập nhật thống kê Practice Profile & Daily Streak cho phân hệ Pronunciation
    try {
      const speakingProfile = await this.speakingProfileService.getOrCreateProfile(userId);
      const phonemeSkills = speakingProfile.phoneme_skills || {};
      const phonemesPracticed = Object.keys(phonemeSkills).length;
      const phonemesMastered = Object.values(phonemeSkills).filter((s) => s.status === 'MASTERED').length;

      await this.practiceProfileService.updatePronunciationStats(userId, {
        attempts: 1,
        correct: isCorrect ? 1 : 0,
        timeSpentSeconds: timeSpent,
        phonemesPracticed,
        phonemesMastered,
      });
    } catch (pracErr) {
      this.logger.warn(`Lỗi cập nhật practice profile cho pronunciation: ${pracErr}`);
    }

    await this.outboxService.createEvent('user_queue', 'PRONUNCIATION_COMPLETED', {
      event: 'PRONUNCIATION_COMPLETED',
      event_id: `PRONUNCIATION_COMPLETED:${userId}:${attempt._id}`,
      user_id: userId,
      exercise_id,
      session_id,
      domain: 'PRONUNCIATION',
      xp_earned: Math.round((ai_evaluation?.overall_score || (isCorrect ? 100 : 0)) / 10),
      overall_score: ai_evaluation?.overall_score || (isCorrect ? 100 : 0),
      duration_seconds: timeSpent,
    });

    return attempt;
  }

  /**
   * Sinh bài luyện tập tương tác (Targeted hoặc Random Adaptive)
   */
  async generatePracticeSession(userId: string, options?: { phoneme?: string; mode?: string; size?: number }) {
    const size = Math.min(20, Math.max(3, Number(options?.size) || 10));
    const targetPhoneme = options?.phoneme?.trim();

    // Helper xáo trộn ngẫu nhiên và lấy N phần tử (Fisher-Yates)
    const pickRandom = <T>(items: T[], count: number): T[] => {
      if (!items || items.length === 0) return [];
      if (items.length <= count) {
        return [...items].sort(() => Math.random() - 0.5);
      }
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, count);
    };

    // Lấy danh sách ID các bài tập người dùng vừa làm gần đây (cooldown) để tránh lặp lại
    let recentIds = new Set<string>();
    try {
      const recentAttempts = await this.attemptModel
        .find({ user_id: userId, status: 'COMPLETED' })
        .sort({ completed_at: -1, created_at: -1 })
        .limit(60)
        .select('exercise_id')
        .lean()
        .exec();

      recentIds = new Set(
        recentAttempts
          .map((a) => (a.exercise_id ? String(a.exercise_id) : ''))
          .filter(Boolean),
      );
    } catch (attErr) {
      this.logger.warn(`Lỗi lấy lịch sử bài đã làm gần đây: ${attErr}`);
    }

    // 1. Chế độ luyện tập tập trung cho 1 âm (Targeted Practice)
    if (targetPhoneme) {
      const cleanPhoneme = targetPhoneme.replace(/^\/+|\/+$/g, '').trim();
      const escapedPhoneme = cleanPhoneme
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/[:ː]/g, '[:ː]');

      // Khớp chính xác âm vị trong target_phonemes, ví dụ /p/ không được lẫn vào /ʃiːp/
      const exactPhonemeRegex = new RegExp(`^\\/?${escapedPhoneme}\\/?$`, 'i');
      const contrastRegex = new RegExp(`\\/?${escapedPhoneme}\\/?`, 'i');

      const candidates = await this.exerciseModel
        .find({
          status: 'PUBLISHED',
          $or: [
            { target_phonemes: { $regex: exactPhonemeRegex } },
            { 'minimal_pair.phoneme_contrast': { $regex: contrastRegex } },
            { title: { $regex: `/${escapedPhoneme}/`, $options: 'i' } },
            { prompt_text: { $regex: `/${escapedPhoneme}/`, $options: 'i' } },
          ],
        })
        .lean()
        .exec();

      if (!candidates || candidates.length === 0) {
        return [];
      }

      // Phân loại: Chưa làm gần đây vs Đã làm gần đây
      const unpracticed = candidates.filter((c) => !recentIds.has(String(c._id)));
      const practiced = candidates.filter((c) => recentIds.has(String(c._id)));

      let selected: any[] = [];
      if (unpracticed.length >= size) {
        selected = pickRandom(unpracticed, size);
      } else {
        selected = [...unpracticed, ...pickRandom(practiced, size - unpracticed.length)];
      }

      if (selected.length === 0) {
        selected = candidates;
      }

      return pickRandom(selected, selected.length);
    }

    // 2. Chế độ Random / Free Practice thích ứng (Learning-Aware Adaptive Sampling)
    try {
      const profile = await this.speakingProfileService.getOrCreateProfile(userId);
      const phonemeSkills = profile.phoneme_skills || {};

      // Lấy danh sách âm yếu (CRITICAL, WEAK, DEVELOPING hoặc điểm dưới 65)
      const weakPhonemes = Object.keys(phonemeSkills).filter(
        (p) => ['CRITICAL', 'WEAK', 'DEVELOPING'].includes(phonemeSkills[p]?.status) || (phonemeSkills[p]?.mastery_score < 65),
      );

      // Âm vừa có lỗi Speaking gần đây
      const chronicErrors = (profile.chronic_weaknesses?.top_phoneme_errors || []).map((e) => e.expected_phoneme);

      const targetPhonemePool = Array.from(new Set([...chronicErrors, ...weakPhonemes])).filter(Boolean);

      let weakCandidates: any[] = [];
      if (targetPhonemePool.length > 0) {
        const cleanPool = targetPhonemePool.map((p) => p.replace(/^\/+|\/+$/g, ''));
        weakCandidates = await this.exerciseModel
          .find({
            status: 'PUBLISHED',
            $or: [
              { target_phonemes: { $in: cleanPool } },
              { target_phonemes: { $in: targetPhonemePool } },
            ],
          })
          .lean()
          .exec();
      }

      const targetedCount = Math.min(Math.ceil(size * 0.7), weakCandidates.length);
      let selectedWeak: any[] = [];
      if (weakCandidates.length > 0 && targetedCount > 0) {
        const unpracticedWeak = weakCandidates.filter((c) => !recentIds.has(String(c._id)));
        const practicedWeak = weakCandidates.filter((c) => recentIds.has(String(c._id)));

        if (unpracticedWeak.length >= targetedCount) {
          selectedWeak = pickRandom(unpracticedWeak, targetedCount);
        } else {
          selectedWeak = [...unpracticedWeak, ...pickRandom(practicedWeak, targetedCount - unpracticedWeak.length)];
        }
      }

      const neededMore = size - selectedWeak.length;
      const selectedWeakIds = new Set(selectedWeak.map((e) => String(e._id)));

      let generalCandidates = await this.exerciseModel
        .find({
          status: 'PUBLISHED',
          _id: { $nin: Array.from(selectedWeakIds) },
        })
        .lean()
        .exec();

      const unpracticedGeneral = generalCandidates.filter((c) => !recentIds.has(String(c._id)));
      const practicedGeneral = generalCandidates.filter((c) => recentIds.has(String(c._id)));

      let selectedGeneral: any[] = [];
      if (unpracticedGeneral.length >= neededMore) {
        selectedGeneral = pickRandom(unpracticedGeneral, neededMore);
      } else {
        selectedGeneral = [...unpracticedGeneral, ...pickRandom(practicedGeneral, neededMore - unpracticedGeneral.length)];
      }

      const combined = [...selectedWeak, ...selectedGeneral];
      return pickRandom(combined, combined.length);
    } catch (err) {
      this.logger.warn(`Lỗi tạo session adaptive: ${err}`);
      const fallbackList = await this.exerciseModel.find({ status: 'PUBLISHED' }).lean().exec();
      return pickRandom(fallbackList, size);
    }
  }

  /**
   * Lấy dữ liệu Mastery 44 âm cho Bảng IPA
   */
  async getPhonemeMastery(userId: string) {
    return this.speakingProfileService.getPhonemeMasteryList(userId);
  }

  /**
   * Lấy Top 3 khuyến nghị luyện âm yếu cho user
   */
  async getRecommendations(userId: string) {
    const profile = await this.speakingProfileService.getOrCreateProfile(userId);
    const skills = profile.phoneme_skills || {};
    const chronic = profile.chronic_weaknesses?.top_phoneme_errors || [];

    const phonemeScores = Object.values(skills).map((item) => {
      const isChronic = chronic.some((c) => c.expected_phoneme.includes(item.phoneme.replace(/\//g, '')));
      const priority = (100 - item.mastery_score) * 0.4 + (isChronic ? 40 : 0) + (item.speaking_error_count * 5);
      return { item, priority };
    }).sort((a, b) => b.priority - a.priority);

    const topItems = phonemeScores.slice(0, 3).map((p) => p.item);
    return {
      recommendations: topItems,
      chronic_errors: chronic.slice(0, 3),
    };
  }

  /**
   * Lấy dữ liệu phân tích chi tiết cho Tab Ngữ âm:
   * 1. Điểm yếu ngữ âm & Cặp âm hay nhầm lẫn
   * 2. Hành vi & Tốc độ thực hành (Số lần nghe lại, thời gian làm bài, độ chính xác lần đầu)
   * 3. Lịch sử làm bài phát âm gần đây
   */
  async getPhonemeAnalytics(userId: string) {
    const [profile, recentAttempts] = await Promise.all([
      this.speakingProfileService.getOrCreateProfile(userId),
      this.attemptModel
        .find({ user_id: userId, status: 'COMPLETED' })
        .sort({ completed_at: -1, created_at: -1 })
        .limit(20)
        .populate('exercise_id')
        .lean()
        .exec(),
    ]);

    const allRecentAttempts = await this.attemptModel
      .find({ user_id: userId, status: 'COMPLETED' })
      .sort({ completed_at: -1 })
      .limit(100)
      .lean()
      .exec();

    // 1. Phân tích Hành vi & Tốc độ thực hành
    const totalAttempts = allRecentAttempts.length;
    let totalReplays = 0;
    let totalTimeSpent = 0;
    let firstListenCorrect = 0;
    const phonemeReplaysMap = new Map<string, { totalReplays: number; count: number }>();

    for (const att of allRecentAttempts) {
      const replays = Math.max(1, Number(att.audio_replays_count) || 1);
      const timeSpent = Math.max(1, Number(att.time_spent_seconds) || Number(att.preparation_time_seconds) || 5);
      const isCorrect = (att.overall_score || 0) >= 70 || att.is_minimal_pair_correct === true || att.is_transcription_correct === true;

      totalReplays += replays;
      totalTimeSpent += timeSpent;

      if (replays === 1 && isCorrect) {
        firstListenCorrect++;
      }

      const phonemes = att.classification_snapshot?.target_phonemes || [];
      for (const p of phonemes) {
        const clean = p.trim();
        if (!phonemeReplaysMap.has(clean)) {
          phonemeReplaysMap.set(clean, { totalReplays: 0, count: 0 });
        }
        const item = phonemeReplaysMap.get(clean)!;
        item.totalReplays += replays;
        item.count += 1;
      }
    }

    const avgReplays = totalAttempts > 0 ? Number((totalReplays / totalAttempts).toFixed(1)) : 1.0;
    const avgTimeSpent = totalAttempts > 0 ? Math.round(totalTimeSpent / totalAttempts) : 0;
    const firstListenAccuracy = totalAttempts > 0 ? Math.round((firstListenCorrect / totalAttempts) * 100) : 0;

    const topReplayedPhonemes = Array.from(phonemeReplaysMap.entries())
      .map(([phoneme, data]) => ({
        phoneme,
        avg_replays: Number((data.totalReplays / data.count).toFixed(1)),
        attempts: data.count,
      }))
      .filter((i) => i.attempts >= 1)
      .sort((a, b) => b.avg_replays - a.avg_replays)
      .slice(0, 5);

    // 2. Điểm yếu ngữ âm (Chronic Weaknesses & Confusion Pairs)
    const chronicFromProfile = profile.chronic_weaknesses?.top_phoneme_errors || [];
    const confusionMap = new Map<string, { expected: string; actual: string; frequency: number; last_occurred_at: Date }>();

    for (const c of chronicFromProfile) {
      confusionMap.set(`${c.expected_phoneme}->${c.actual_phoneme}`, {
        expected: c.expected_phoneme,
        actual: c.actual_phoneme,
        frequency: c.frequency,
        last_occurred_at: c.last_occurred_at || new Date(),
      });
    }

    for (const att of allRecentAttempts) {
      const isCorrect = (att.overall_score || 0) >= 70 || att.is_minimal_pair_correct === true || att.is_transcription_correct === true;
      if (!isCorrect && att.actual_phoneme) {
        const expected = att.classification_snapshot?.target_phonemes?.[0] || '';
        const actual = att.actual_phoneme;
        if (expected && actual && expected !== actual) {
          const key = `${expected}->${actual}`;
          if (confusionMap.has(key)) {
            const item = confusionMap.get(key)!;
            item.frequency += 1;
          } else {
            confusionMap.set(key, {
              expected,
              actual,
              frequency: 1,
              last_occurred_at: att.completed_at || new Date(),
            });
          }
        }
      }
    }

    const chronicPhonemes = Array.from(confusionMap.values())
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 6);

    // 3. Lịch sử bài tập gần đây
    const recentHistory = recentAttempts.map((att: any) => {
      const ex = att.exercise_id || {};
      const isCorrect = (att.overall_score || 0) >= 70 || att.is_minimal_pair_correct === true || att.is_transcription_correct === true;
      return {
        _id: String(att._id),
        exercise_id: String(ex._id || att.exercise_id),
        title: ex.title_vi || ex.title || 'Bài tập ngữ âm',
        exercise_type: att.classification_snapshot?.exercise_type || ex.exercise_type || 'PHONEME_LISTEN',
        target_phonemes: att.classification_snapshot?.target_phonemes || ex.target_phonemes || [],
        target_words: ex.target_words || (ex.minimal_pair ? [ex.minimal_pair.word_a, ex.minimal_pair.word_b] : []),
        target_ipa: ex.target_ipa || att.target_ipa || '',
        user_answer: att.user_selected_option || att.user_guess || att.user_transcription || '',
        correct_answer: ex.correct_answer || '',
        actual_phoneme: att.actual_phoneme,
        is_correct: isCorrect,
        score: att.overall_score || 0,
        audio_replays_count: Math.max(1, Number(att.audio_replays_count) || 1),
        time_spent_seconds: Math.max(1, Number(att.time_spent_seconds) || Number(att.preparation_time_seconds) || 5),
        completed_at: att.completed_at || att.created_at,
      };
    });

    return {
      chronic_phonemes: chronicPhonemes,
      behavior_stats: {
        total_attempts: totalAttempts,
        avg_replays_per_question: avgReplays,
        avg_time_spent_seconds: avgTimeSpent,
        first_listen_accuracy: firstListenAccuracy,
        top_replayed_phonemes: topReplayedPhonemes,
      },
      recent_history: recentHistory,
    };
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
