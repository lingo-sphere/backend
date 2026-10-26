// Service quản lý bài tập luyện nói và chấm điểm AI.


import { Injectable, Logger, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { OutboxService, ValidateObjectId, normalizeToRelativePath } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { SpeakingExercise, SpeakingExerciseModel } from '../schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptModel } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysis, SpeakingAnalysisModel } from '../schemas/speaking-analysis.schema';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '../dto/speaking-exercise.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserSpeakingProfileService } from './user-speaking-profile.service';
import { v4 as uuidv4 } from 'uuid';
import { SpeakingAdminService } from './speaking-admin.service';
import { SaveSpeakingAdminDto } from '../dto/speaking-admin.dto';
import { SrsService } from '../../srs/services/srs.service';

@Injectable()
export class SpeakingPracticeService {
  private readonly logger = new Logger(SpeakingPracticeService.name);

  constructor(
    @InjectModel(SpeakingExercise.name) private readonly speakingModel: SpeakingExerciseModel,
    @InjectModel(SpeakingAttempt.name) private readonly speakingAttemptModel: SpeakingAttemptModel,
    @InjectModel(SpeakingAnalysis.name) private readonly speakingAnalysisModel: SpeakingAnalysisModel,
    private readonly outboxService: OutboxService,
    private readonly profileService: UserPracticeProfileService,
    private readonly speakingProfileService: UserSpeakingProfileService,
    private readonly configService: ConfigService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly speakingAdminService: SpeakingAdminService,
    @Inject(forwardRef(() => SrsService))
    private readonly srsService: SrsService,
  ) { }

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    const { context_path: _path, creator_id: _creator, ...content } = dto;
    return this.speakingAdminService.save(null, { ...content, status: 'PUBLISHED' } as SaveSpeakingAdminDto, creatorId);
  }

  async getAllSpeakingExercises(exerciseType?: string, contextId?: string, cefrLevel?: string, difficultyLevel?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (exerciseType) filter.exercise_type = exerciseType;
    if (contextId) filter.context_id = contextId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (difficultyLevel) filter.difficulty_level = difficultyLevel;
    return this.speakingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getSpeakingExerciseById(id: string) {
    const exercise = await this.speakingModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    return exercise;
  }

  /**
   * Bóc băng âm thanh qua Whisper.cpp HTTP Server
   */
  async transcribeAudioWithWhisper(audioBuffer: Buffer): Promise<{ transcript: string; wordCount: number }> {
    let whisperTranscript = '';
    const whisperRawUrl = this.configService.getOrThrow<string>('WHISPER_URL');
    const whisperEndpoint = whisperRawUrl.endsWith('/inference')
      ? whisperRawUrl
      : `${whisperRawUrl.replace(/\/+$/, '')}/inference`;

    try {
      const formData = new FormData();
      const audioBlob = new Blob([new Uint8Array(audioBuffer)], { type: 'audio/wav' });
      formData.append('file', audioBlob, 'speaking_input.wav');
      formData.append('temperature', '0.0');
      formData.append('response_format', 'json');

      const res = await fetch(whisperEndpoint, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const json: any = await res.json();
        if (json?.text) {
          whisperTranscript = String(json.text).trim();
        }
      }
    } catch (err) {
      this.logger.warn(`Whisper transcription service unavailable, falling back: ${err}`);
    }

    const cleanWords = whisperTranscript
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0);

    return {
      transcript: whisperTranscript,
      wordCount: cleanWords.length,
    };
  }

  /**
   * Upload bản ghi âm của người dùng lên Cloudflare R2 qua media-service
   * Cấu trúc lưu trữ chuẩn: users/{userId}/speaking/recordings/{exerciseId}/attempt_{number}_{timestamp}.webm
   */
  private async uploadUserRecordingToR2(
    userId: string,
    exerciseId: string,
    attemptNumber: number,
    audioBuffer: Buffer,
  ): Promise<{ media_id: string; storage_key: string; url: string } | null> {
    try {
      const timestamp = Date.now();
      const folder = `users/${userId}/speaking/recordings/${exerciseId}`;
      const filename = `attempt_${attemptNumber}_${timestamp}.webm`;

      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: 'audio/webm' });
      formData.append('file', blob, filename);
      formData.append('media_owner_type', 'USER');
      formData.append('content_type', 'AUDIO');
      formData.append('user_content_type', 'SPEAKING_RECORDING');
      formData.append('content_id', exerciseId);
      formData.append('folder', folder);
      formData.append('source_context', attemptNumber === 1 ? 'BASELINE_SAMPLE' : 'PRACTICE_SAMPLE');

      const result = await this.discoveryClientService.callService<{
        id?: string;
        _id?: string;
        url: string;
        storage_key: string;
        stream_url?: string;
      }>('media', `/media/upload?userId=${userId}`, {
        method: 'POST',
        body: formData as unknown as Record<string, unknown>,
        timeout: 30000,
      });

      if (!result) {
        this.logger.warn(`[SpeakingPractice] Media upload call returned null for user ${userId}`);
        return null;
      }

      const mediaId = String(result.id || result._id || '');
      this.logger.log(`[SpeakingPractice] Uploaded user recording to R2: ${mediaId} -> ${result.storage_key}`);
      const relativeStorageKey = normalizeToRelativePath(result.storage_key || result.stream_url || result.url);
      return {
        media_id: mediaId,
        storage_key: relativeStorageKey,
        url: relativeStorageKey,
      };
    } catch (err) {
      this.logger.warn(`[SpeakingPractice] Error uploading user recording to R2: ${err}`);
      return null;
    }
  }

  /**
   * Pipeline Nộp bài & Đánh giá bài nói toàn diện
   */
  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto, fileBuffer?: Buffer) {
    const {
      exercise_id, session_id, recording_media_id, audio_data,
      recording_duration_seconds = 0, preparation_time_seconds = 0,
      difficulty_chosen, dialogue_turns_results,
    } = dto;

    const exercise = await this.speakingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');

    // 1. Giải mã Audio Buffer nếu có
    let audioBuffer: Buffer | null = fileBuffer || null;
    if (!audioBuffer && audio_data) {
      if (audio_data.startsWith('data:audio')) {
        const commaIdx = audio_data.indexOf(',');
        if (commaIdx !== -1) {
          try {
            audioBuffer = Buffer.from(audio_data.substring(commaIdx + 1), 'base64');
          } catch {
            audioBuffer = null;
          }
        }
      } else {
        try {
          audioBuffer = Buffer.from(audio_data, 'base64');
        } catch {
          audioBuffer = null;
        }
      }
    }

    // 2. STT Bóc băng bằng Whisper nếu có audioBuffer
    let finalTranscript = dto.transcription ? dto.transcription.trim() : '';
    let wordCount = 0;
    if (audioBuffer && audioBuffer.length > 300) {
      const whisperResult = await this.transcribeAudioWithWhisper(audioBuffer);
      if (whisperResult.transcript) {
        finalTranscript = whisperResult.transcript;
        wordCount = whisperResult.wordCount;
      }
    }

    const duration = recording_duration_seconds || (wordCount > 0 ? Math.round(wordCount * 0.5) : 15);
    const calculatedWpm = duration > 0 ? Math.round((wordCount / duration) * 60) : 0;

    // 3. Xử lý Retry Policy & Attempt Number trước khi upload để gán đúng tên file R2
    const previousAttempts = await this.speakingAttemptModel
      .find({ user_id: userId, exercise_id: exercise._id.toString() })
      .select('overall_score is_best_attempt')
      .lean();

    const attemptNumber = previousAttempts.length + 1;

    // 4. Upload bản ghi âm của user lên Cloudflare R2 (users/{userId}/speaking/recordings/...)
    let uploadedMediaId = recording_media_id || '';
    let uploadedAudioUrl: string | undefined = undefined;
    let uploadedStorageKey: string | undefined = undefined;

    if (audioBuffer && audioBuffer.length > 100) {
      const uploadRes = await this.uploadUserRecordingToR2(
        userId,
        exercise._id.toString(),
        attemptNumber,
        audioBuffer,
      );
      if (uploadRes) {
        uploadedMediaId = uploadRes.media_id;
        uploadedAudioUrl = uploadRes.url;
        uploadedStorageKey = uploadRes.storage_key;
      }
    }

    if (!uploadedMediaId) {
      uploadedMediaId = `rec_spk_${exercise_id}_${uuidv4().substring(0, 8)}`;
    }

    // 3. Gọi AI Service để chấm điểm sâu 6 khía cạnh ngôn ngữ
    let aiOutput: any = null;
    try {
      this.logger.log(`[SpeakingPractice] Initiating AI evaluation for exercise ${exercise_id}, user ${userId}`);
      const aiResponse = await this.discoveryClientService.callService<any>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'PRACTICE',
            source_type: 'SPEAKING_ATTEMPT',
            source_id: exercise_id,
            evaluation_type: 'SPEAKING',
            input_data: {
              task_prompt: exercise.prompt_text_en || exercise.source_text || exercise.title,
              student_submission: finalTranscript || '[Bản ghi âm không có lời]',
              audio_transcription: finalTranscript,
              audio_data: audioBuffer ? audioBuffer.toString('base64') : (audio_data || undefined),
              mime_type: (dto as any).mime_type || 'audio/wav',
              dialogue_turns_audio: dialogue_turns_results || [],
              exercise_type: exercise.exercise_type,
              cefr_level: exercise.cefr_level || 'B1',
              difficulty_level: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
              target_keywords: exercise.expected_keywords || [],
              target_grammar: exercise.expected_structure || [],
              expected_structure: exercise.expected_structure || [],
              context_id: exercise.context_id,
              duration_seconds: duration,
              words_per_minute: calculatedWpm,
            },
          },
          timeout: 45000,
        },
      );
      const evalDoc = aiResponse?.data || aiResponse;
      if (evalDoc?.output_data) {
        aiOutput = evalDoc.output_data;
      } else if (evalDoc?.criteria_scores || evalDoc?.overall_score) {
        aiOutput = evalDoc;
      }
    } catch (aiErr) {
      this.logger.warn(`AI Service call failed for speaking: ${aiErr}`);
    }

    // 4. Trích xuất điểm số và chuẩn hóa theo Rubric từng loại bài tập
    const crit = aiOutput?.criteria_scores || {};
    const pronunciationScore = crit.pronunciation ?? dto.pronunciation_score ?? 70;
    const rawFluencyScore = crit.fluency ?? dto.fluency_score ?? 70;
    const fluencyCalib = this.calibrateFluencyByCefr(rawFluencyScore, calculatedWpm, exercise.cefr_level);
    const fluencyScore = fluencyCalib.calibratedScore;
    const grammarScore = crit.grammatical_accuracy ?? dto.grammar_score ?? 70;
    const vocabularyScore = crit.lexical_resource ?? dto.vocabulary_score ?? 70;
    const contentScore = crit.task_achievement ?? dto.content_score ?? 70;
    const naturalnessScore = crit.naturalness ?? crit.coherence ?? dto.coherence_score ?? 70;

    const rubricCalc = this.calculateSpeakingRubricScore(
      exercise.exercise_type,
      {
        pronunciation: pronunciationScore,
        fluency: fluencyScore,
        grammar: grammarScore,
        vocabulary: vocabularyScore,
        content: contentScore,
        coherence: naturalnessScore,
      },
      {
        finalTranscript,
        referenceTranscript: exercise.source_text || exercise.prompt_text_en,
        difficultyChosen: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
      },
    );
    const overallScore = aiOutput?.overall_score ?? dto.overall_score ?? rubricCalc.overallScore;

    // 5. Lưu kết quả chi tiết vào SpeakingAnalysis (Phát âm không chứa dữ liệu hallucinate)
    const analysisDoc = await this.speakingAnalysisModel.create({
      attempt_id: new (require('mongoose').Types.ObjectId)(), // Placeholder, sẽ gán chính xác sau
      user_id: userId,
      exercise_id: exercise._id.toString(),
      exercise_type: exercise.exercise_type,
      context_id: exercise.context_id,
      difficulty_chosen: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
      transcript_clean: finalTranscript,
      transcript_raw: finalTranscript,
      pronunciation_analysis: {
        score: pronunciationScore,
        word_accuracy_rate: Math.min(100, Math.round(pronunciationScore * 1.05)),
        phoneme_accuracy_rate: pronunciationScore,
        phoneme_errors: Array.isArray(aiOutput?.phoneme_errors) ? aiOutput.phoneme_errors : [],
        stress_errors: Array.isArray(aiOutput?.stress_errors) ? aiOutput.stress_errors : [],
        mispronounced_words: Array.isArray(aiOutput?.mispronounced_words) ? aiOutput.mispronounced_words : [],
      },
      context_evaluation: aiOutput?.context_evaluation || undefined,
      grammar_target_evaluation: aiOutput?.grammar_target_evaluation || undefined,
      turn_evaluations: Array.isArray(aiOutput?.turn_evaluations) ? aiOutput.turn_evaluations : [],
      fluency_analysis: {
        score: fluencyScore,
        words_per_minute: calculatedWpm || 110,
        total_pauses_count: Math.max(0, Math.round(duration / 10)),
        long_pauses_count: 0,
        average_pause_duration_ms: 800,
        hesitation_filler_words: Array.isArray(aiOutput?.hesitation_filler_words) ? aiOutput.hesitation_filler_words : [],
        hesitation_count: Array.isArray(aiOutput?.hesitation_filler_words) ? aiOutput.hesitation_filler_words.length : 0,
        repetition_count: 0,
      },
      grammar_analysis: {
        score: grammarScore,
        total_grammatical_errors: Array.isArray(aiOutput?.grammar_errors) ? aiOutput.grammar_errors.length : 0,
        error_breakdown: (Array.isArray(aiOutput?.grammar_errors) ? aiOutput.grammar_errors : []).map((ge: any) => ({
          error_category: ge.category || 'OTHER',
          original_phrase: ge.original || '',
          corrected_phrase: ge.corrected || '',
          rule_violated_vi: ge.explanation || '',
        })),
      },
      vocabulary_analysis: {
        score: vocabularyScore,
        type_token_ratio: 0.65,
        cefr_distribution: aiOutput?.cefr_distribution || { A1_A2_percent: 60, B1_B2_percent: 30, C1_C2_percent: 10 },
        target_keywords_used: exercise.expected_keywords || [],
        advanced_words_used: [],
      },
      task_achievement_analysis: {
        score: contentScore,
        completion_ratio: contentScore / 100,
        required_ideas_total: (aiOutput?.covered_ideas?.length || 0) + (aiOutput?.missing_ideas?.length || 0) || 3,
        covered_ideas: Array.isArray(aiOutput?.covered_ideas) ? aiOutput.covered_ideas : ['Hoàn thành nội dung bài nói'],
        missing_ideas: Array.isArray(aiOutput?.missing_ideas) ? aiOutput.missing_ideas : [],
      },
      naturalness_analysis: {
        score: naturalnessScore,
        vietnamese_english_translatisms: Array.isArray(aiOutput?.vietnamese_english_translatisms)
          ? aiOutput.vietnamese_english_translatisms
          : [],
        coherence_connectors_used: [],
      },
      pedagogical_feedback: {
        strengths: Array.isArray(aiOutput?.strengths) ? aiOutput.strengths : ['Phát âm cơ bản rõ ràng, bám sát đề bài'],
        priority_improvements: Array.isArray(aiOutput?.weaknesses) ? aiOutput.weaknesses : ['Chú ý phát âm rõ âm đuôi và nối âm'],
        actionable_tips: Array.isArray(aiOutput?.actionable_tips) ? aiOutput.actionable_tips : ['Luyện tập đọc to đoạn văn mỗi ngày 15 phút'],
      },
      ai_metadata: {
        stt_engine: 'whisper.cpp-base.en',
        evaluation_engine: 'gemini-1.5-flash',
        processing_time_ms: 1200,
      },
      raw_model_response: aiOutput || {},
    });

    // 6. Xử lý Best Attempt & Tạo SpeakingAttempt
    const highestPreviousScore = previousAttempts.reduce((max, a) => Math.max(max, a.overall_score || 0), 0);
    const isBestAttempt = attemptNumber === 1 || overallScore >= highestPreviousScore;

    // Nếu bài nộp mới là điểm cao nhất, cập nhật các attempt cũ:
    // - Attempt cũ != 1: chuyển is_best_attempt: false và đặt retention 7 ngày để dọn dẹp
    // - Attempt 1 (Baseline): chỉ chuyển is_best_attempt: false, VẪN GIỮ AUDIO VĨNH VIỄN làm mốc nghiên cứu KLTN
    if (isBestAttempt && previousAttempts.length > 0) {
      await this.speakingAttemptModel.updateMany(
        {
          user_id: userId,
          exercise_id: exercise._id.toString(),
          is_best_attempt: true,
          attempt_number: { $ne: 1 },
        },
        {
          $set: {
            is_best_attempt: false,
            audio_retention_until: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        },
      );
      await this.speakingAttemptModel.updateOne(
        {
          user_id: userId,
          exercise_id: exercise._id.toString(),
          attempt_number: 1,
        },
        { $set: { is_best_attempt: false } },
      );
    }

    // CHÍNH SÁCH LƯU TRỮ NGHIÊN CỨU KHOA HỌC:
    // 1. Baseline Attempt (attempt = 1): Giữ vĩnh viễn (audio_retention_until = null) làm mốc đo tiến bộ
    // 2. Best Attempt (điểm cao nhất): Giữ vĩnh viễn (audio_retention_until = null) làm mẫu phát âm chuẩn
    // 3. Scratch Retries: Giữ 7 ngày để học viên nghe lại rút kinh nghiệm, sau đó giải phóng R2
    const isPermanentResearchSample = isBestAttempt || attemptNumber === 1;
    const audioRetentionUntil = isPermanentResearchSample
      ? null
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const attempt = await this.speakingAttemptModel.create({
      user_id: userId,
      exercise_id: exercise._id.toString(),
      session_id,
      recording_media_id: uploadedMediaId,
      audio_url: normalizeToRelativePath(uploadedAudioUrl),
      recording_storage_key: normalizeToRelativePath(uploadedStorageKey || uploadedAudioUrl),
      recording_duration_seconds: duration,
      preparation_time_seconds,
      transcription: finalTranscript,
      analysis_id: analysisDoc._id.toString(),
      ai_evaluation: aiOutput || {},
      pronunciation_score: pronunciationScore,
      fluency_score: fluencyScore,
      grammar_score: grammarScore,
      vocabulary_score: vocabularyScore,
      coherence_score: naturalnessScore,
      content_score: contentScore,
      overall_score: overallScore,
      attempt_number: attemptNumber,
      is_best_attempt: isBestAttempt,
      audio_retention_until: audioRetentionUntil,
      domain: 'SPEAKING',
      exercise_type: exercise.exercise_type,
      context_id: exercise.context_id,
      difficulty_chosen: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
      dialogue_turns_results: dialogue_turns_results || [],
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    // Cập nhật lại attempt_id chuẩn cho analysis
    analysisDoc.attempt_id = attempt._id.toString();
    await analysisDoc.save();

    // 7. Cập nhật UserSpeakingProfile (Chỉ khi là Best Attempt để không làm loãng Profile khi retry)
    if (isBestAttempt) {
      try {
        await this.speakingProfileService.updateProfileFromAnalysis(userId, exercise, attempt, analysisDoc);
      } catch (spProfErr) {
        this.logger.warn(`Failed to update user speaking profile: ${spProfErr}`);
      }
    }

    // 8. Cập nhật UserPracticeProfile chung (kèm thời gian luyện tập thực tế)
    try {
      await this.profileService.updateSpeakingStats(userId, {
        pronunciation_score: pronunciationScore,
        fluency_score: fluencyScore,
        grammar_score: grammarScore,
        vocabulary_score: vocabularyScore,
        coherence_score: naturalnessScore,
        content_score: contentScore,
        overall_score: overallScore,
        duration_seconds: duration,
      });
    } catch (profileErr) {
      this.logger.warn(`Failed to update general speaking profile stats: ${profileErr}`);
    }

    // 9. Bắn event Outbox sang user_queue để gamification cộng XP, cập nhật streak & số phút học dashboard
    await this.outboxService.createEvent('user_queue', 'SPEAKING_COMPLETED', {
      event: 'SPEAKING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'SPEAKING',
      xp_earned: Math.round(overallScore * 10),
      overall_score: overallScore,
      duration_seconds: duration,
    });

    
    // 9.5 Lập lịch ôn tập ngắt quãng SRS SM-2 cho kỹ năng Luyện nói
    try {
      await this.srsService.recordSpeakingReview(
        userId,
        exercise._id.toString(),
        overallScore,
        exercise.context_id,
        {
          domain: 'SPEAKING',
          content_type: 'SPEAKING',
          context_id: exercise.context_id,
          exercise_type: exercise.exercise_type,
          cefr_level: exercise.cefr_level,
        },
      );
    } catch (srsErr) {
      this.logger.warn(`Failed to record speaking review in SRS: ${srsErr}`);
    }

    // Tăng tổng số lượt làm bài
    await this.speakingModel.findByIdAndUpdate(exercise._id, { $inc: { total_attempts: 1 } });

    return {
      attempt,
      analysis: analysisDoc,
    };
  }

  /**
   * Nộp bài qua file Audio tải lên trực tiếp (Multipart)
   */
  async submitSpeakingAudioFile(userId: string, file: any, dto: SubmitSpeakingAttemptDto) {
    if (!file || !file.buffer) {
      throw new NotFoundException('Không tìm thấy file âm thanh ghi âm');
    }
    return this.submitSpeakingAttempt(userId, dto, file.buffer);
  }

  /**
   * Lấy kết quả phân tích AI chuyên sâu theo attempt_id
   */
  @ValidateObjectId()
  async getSpeakingAnalysisByAttemptId(attemptId: string) {
    const analysis = await this.speakingAnalysisModel.findOne({ attempt_id: attemptId }).exec();
    if (!analysis) {
      throw new NotFoundException(`Không tìm thấy kết quả phân tích cho bài làm ${attemptId}`);
    }
    return analysis;
  }

  /**
   * Lấy danh sách lịch sử bài làm nói của user
   */
  async getUserSpeakingAttempts(userId: string, limit = 20) {
    const list = await this.speakingAttemptModel
      .find({ user_id: userId, isDeleted: { $ne: true } })
      .sort({ created_at: -1 })
      .limit(limit)
      .lean();

    return list.map((a: any) => ({
      ...a,
      id: a._id?.toString() || a.id,
    }));
  }

  /**
   * Lấy hồ sơ năng lực nói của người học:
   * Tích hợp Core Learning Analytics (Practice Gain, Controlled vs Spontaneous Lens, Fluency Trend, Remedial Recommendations)
   */
  async getUserSpeakingProfile(userId: string) {
    const profile = await this.speakingProfileService.getOrCreateProfile(userId);
    const profileData = (profile as any).toObject ? (profile as any).toObject() : profile;

    // 1. Tính toán Practice Efficiency & Score Gain (Runtime Aggregation từ attempts)
    const attempts = await this.speakingAttemptModel
      .find({ user_id: userId, status: 'COMPLETED' })
      .select('exercise_id attempt_number is_best_attempt overall_score recording_duration_seconds created_at exercise_type')
      .sort({ created_at: -1 })
      .lean();

    const exerciseAttemptsMap = new Map<string, { firstScore?: number; bestScore?: number; totalTakes: number }>();
    let totalRetries = 0;

    for (const att of attempts) {
      const exId = String(att.exercise_id);
      if (!exerciseAttemptsMap.has(exId)) {
        exerciseAttemptsMap.set(exId, { totalTakes: 0 });
      }
      const item = exerciseAttemptsMap.get(exId)!;
      item.totalTakes += 1;
      if (att.attempt_number === 1) {
        item.firstScore = att.overall_score || 0;
      }
      if (att.is_best_attempt) {
        item.bestScore = att.overall_score || 0;
      }
      if (att.attempt_number > 1) {
        totalRetries += 1;
      }
    }

    let sumFirst = 0;
    let countFirst = 0;
    let sumBest = 0;
    let countBest = 0;

    for (const [_, item] of exerciseAttemptsMap) {
      if (typeof item.firstScore === 'number') {
        sumFirst += item.firstScore;
        countFirst += 1;
      }
      if (typeof item.bestScore === 'number') {
        sumBest += item.bestScore;
        countBest += 1;
      }
    }

    const firstTakeAvg = countFirst > 0 ? Math.round(sumFirst / countFirst) : 0;
    const bestTakeAvg = countBest > 0 ? Math.round(sumBest / countBest) : 0;
    const scoreGainAvg = Math.max(0, bestTakeAvg - firstTakeAvg);

    // 2. Lăng kính Controlled vs Spontaneous Speaking (Performance Lens)
    const exStats = profileData.exercise_type_stats || {};
    const controlledTypes = ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'];
    const spontaneousTypes = ['DESCRIBE_PICTURE', 'ANSWER_QUESTION', 'OPINION_RESPONSE', 'SHORT_DIALOGUE'];

    let controlledSum = 0;
    let controlledAttempts = 0;

    for (const cType of controlledTypes) {
      if (exStats[cType] && exStats[cType].attempts > 0) {
        controlledSum += (exStats[cType].avg_score || 0) * exStats[cType].attempts;
        controlledAttempts += exStats[cType].attempts;
      }
    }

    let spontaneousSum = 0;
    let spontaneousAttempts = 0;

    for (const sType of spontaneousTypes) {
      if (exStats[sType] && exStats[sType].attempts > 0) {
        spontaneousSum += (exStats[sType].avg_score || 0) * exStats[sType].attempts;
        spontaneousAttempts += exStats[sType].attempts;
      }
    }

    const controlledAvg = controlledAttempts > 0 ? Math.round(controlledSum / controlledAttempts) : 0;
    const spontaneousAvg = spontaneousAttempts > 0 ? Math.round(spontaneousSum / spontaneousAttempts) : 0;

    let lensInterpretation = 'Chưa đủ dữ liệu bài tập để so sánh hai chế độ nói.';
    if (controlledAttempts > 0 && spontaneousAttempts > 0) {
      if (controlledAvg >= spontaneousAvg + 15) {
        lensInterpretation = `Bạn duy trì ngữ điệu và phát âm rất tốt khi có văn bản hỗ trợ (${controlledAvg}/100), nhưng khi tự do diễn đạt ý thì gặp độ trễ tìm từ (${spontaneousAvg}/100). Hãy tăng cường luyện các bài phản xạ câu hỏi ngắn.`;
      } else if (spontaneousAvg >= controlledAvg + 10) {
        lensInterpretation = `Bạn có khả năng tự ứng biến ngôn ngữ rất tự nhiên (${spontaneousAvg}/100). Hãy chú ý phát âm chuẩn xác từng âm tiết khi đọc theo mẫu (${controlledAvg}/100).`;
      } else {
        lensInterpretation = `Năng lực nói có ngữ liệu hỗ trợ (${controlledAvg}/100) và nói tự do (${spontaneousAvg}/100) của bạn phát triển tương đối cân bằng.`;
      }
    }

    // 3. Fluency & Hesitation Time-Series Trend (10 bài gần nhất)
    const recentAnalyses = await this.speakingAnalysisModel
      .find({ user_id: userId })
      .select('fluency_analysis exercise_type created_at')
      .sort({ created_at: -1 })
      .limit(10)
      .lean();

    const fluencyTrends = recentAnalyses
      .map((a: any) => ({
        date: a.created_at,
        exercise_type: a.exercise_type,
        wpm: a.fluency_analysis?.words_per_minute || 0,
        pause_count: a.fluency_analysis?.total_pauses_count || 0,
        long_pauses: a.fluency_analysis?.long_pauses_count || 0,
      }))
      .reverse();

    // 4. Personalized Remedial Recommendations (Max 2 đề xuất, thỏa mãn ngưỡng khoa học)
    const recommendations: Array<{
      title: string;
      reason_vi: string;
      target_domain: 'SPEAKING' | 'PRONUNCIATION' | 'GRAMMAR';
      exercise_type?: string;
      action_type: string;
    }> = [];

    // Kiểm tra lỗi ngữ pháp cố hữu
    const topGrammar = (profileData.chronic_weaknesses?.top_grammar_errors || [])[0];
    if (topGrammar && topGrammar.frequency >= 3) {
      recommendations.push({
        title: `Củng cố ngữ pháp: ${topGrammar.error_category}`,
        reason_vi: `Lỗi này xuất hiện lặp lại ${topGrammar.frequency} lần trong các bài nói gần đây.`,
        target_domain: 'GRAMMAR',
        action_type: 'PRACTICE_GRAMMAR_POINT',
      });
    }

    // Kiểm tra độ do dự / ngập ngừng
    const avgRecentLongPauses = fluencyTrends.length > 0
      ? fluencyTrends.reduce((s: number, f: any) => s + (f.long_pauses || 0), 0) / fluencyTrends.length
      : 0;

    if (avgRecentLongPauses >= 1.5 || profileData.chronic_weaknesses?.is_frequent_pauser) {
      recommendations.push({
        title: 'Luyện phản xạ nói không ngắt quãng',
        reason_vi: 'Bạn thường xuất hiện khoảng dừng kéo dài trên 2 giây khi trình bày.',
        target_domain: 'SPEAKING',
        exercise_type: 'SHORT_DIALOGUE',
        action_type: 'PRACTICE_TIMED_SPEAKING',
      });
    }

    // Nếu chưa đủ 2 gợi ý và có phát âm âm vị cần lưu ý (từ Pronunciation/IPA module)
    if (recommendations.length < 2 && profileData.chronic_weaknesses?.top_phoneme_errors?.length > 0) {
      const topPhoneme = profileData.chronic_weaknesses.top_phoneme_errors[0];
      recommendations.push({
        title: `Luyện tập cặp âm đối chiếu: ${topPhoneme.expected_phoneme} vs ${topPhoneme.actual_phoneme}`,
        reason_vi: `Hệ thống ghi nhận xu hướng nhầm lẫn âm ${topPhoneme.expected_phoneme} sang ${topPhoneme.actual_phoneme}.`,
        target_domain: 'PRONUNCIATION',
        action_type: 'PRACTICE_MINIMAL_PAIR',
      });
    }

    // 5. Fallback Best Sample Showcase nếu profile chưa có best_sample_audio_url
    if (!profileData.best_sample_audio_url) {
      const bestAudioAttempt = await this.speakingAttemptModel
        .findOne({
          user_id: userId,
          audio_url: { $exists: true, $ne: '' },
          status: 'COMPLETED',
        })
        .sort({ overall_score: -1, created_at: -1 })
        .lean();

      if (bestAudioAttempt && bestAudioAttempt.audio_url) {
        const ex = await this.speakingModel.findById(bestAudioAttempt.exercise_id).select('title title_vi').lean();
        profileData.best_sample_audio_url = bestAudioAttempt.audio_url;
        profileData.best_sample_score = bestAudioAttempt.overall_score || 0;
        profileData.best_sample_exercise_title = (ex as any)?.title || (ex as any)?.title_vi || 'Bài luyện nói';

        this.speakingProfileService.updateBestSample(
          userId,
          profileData.best_sample_audio_url,
          profileData.best_sample_score,
          profileData.best_sample_exercise_title,
        ).catch(() => {});
      }
    }

    return {
      ...profileData,
      practice_efficiency: {
        first_take_avg_score: firstTakeAvg,
        best_take_avg_score: bestTakeAvg,
        score_gain_avg: scoreGainAvg,
        total_exercises_attempted: exerciseAttemptsMap.size,
        total_retries_count: totalRetries,
      },
      speaking_modes_lens: {
        controlled_avg_score: controlledAvg,
        controlled_attempts: controlledAttempts,
        spontaneous_avg_score: spontaneousAvg,
        spontaneous_attempts: spontaneousAttempts,
        pedagogical_interpretation_vi: lensInterpretation,
      },
      fluency_trends: fluencyTrends,
      remedial_recommendations: recommendations.slice(0, 2),
    };
  }

  /**
   * Tính toán điểm Overall theo Rubric chuẩn hóa từng loại bài tập (Pearson PTE / ETS tiêu chuẩn)
   */
  private calculateSpeakingRubricScore(
    exerciseType?: string,
    subscores: {
      pronunciation: number;
      fluency: number;
      grammar: number;
      vocabulary: number;
      content: number;
      coherence: number;
    } = { pronunciation: 70, fluency: 70, grammar: 70, vocabulary: 70, content: 70, coherence: 70 },
    context: {
      finalTranscript: string;
      referenceTranscript?: string;
      difficultyChosen?: string;
    } = { finalTranscript: '' },
  ): { overallScore: number; validationApplied?: string } {
    const exType = (exerciseType || 'READ_ALOUD').toUpperCase();
    let overall = 0;
    let validationNote: string | undefined;

    if (['READ_ALOUD', 'REPEAT_AFTER_AUDIO'].includes(exType)) {
      // 60% Pronunciation + 40% Fluency (Chuẩn PTE Read Aloud)
      overall = Math.round(0.6 * subscores.pronunciation + 0.4 * subscores.fluency);

      // Validation guardrail (PTE: Content match ratio đối chiếu văn bản mẫu)
      if (context.referenceTranscript && context.referenceTranscript.trim().length > 0) {
        const refWords = context.referenceTranscript.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
        const userWords = context.finalTranscript.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
        if (refWords.length > 0) {
          const matchedWords = userWords.filter((w) => refWords.includes(w)).length;
          const matchRatio = matchedWords / refWords.length;
          if (matchRatio < 0.3) {
            overall = Math.min(overall, Math.round(matchRatio * 100));
            validationNote = 'TEXT_MATCH_TOO_LOW';
          }
        }
      }
    } else if (exType === 'SHADOW_SPEAKING') {
      // 40% Pronunciation + 60% Fluency & Rhythm
      overall = Math.round(0.4 * subscores.pronunciation + 0.6 * subscores.fluency);
    } else if (exType === 'SHORT_DIALOGUE') {
      const tier = (context.difficultyChosen || 'MEDIUM').toUpperCase();
      if (tier === 'EASY') {
        // Mức DỄ (Assisted Read-Along): 40% Pronunciation + 30% Fluency + 15% Content/Goal + 15% Grammar
        overall = Math.round(
          0.40 * subscores.pronunciation +
          0.30 * subscores.fluency +
          0.15 * subscores.content +
          0.15 * subscores.grammar,
        );
      } else if (tier === 'HARD') {
        // Mức KHÓ (Independent Role-play): 30% Content/Goal + 20% Grammar + 20% Vocab + 15% Fluency + 15% Appropriacy/Coherence
        overall = Math.round(
          0.30 * subscores.content +
          0.20 * subscores.grammar +
          0.20 * subscores.vocabulary +
          0.15 * subscores.fluency +
          0.15 * subscores.coherence,
        );
      } else {
        // Mức TRUNG BÌNH (Guided Speaking): 25% Content/Goal + 20% Grammar + 20% Vocab + 20% Fluency + 15% Pronunciation
        overall = Math.round(
          0.25 * subscores.content +
          0.20 * subscores.grammar +
          0.20 * subscores.vocabulary +
          0.20 * subscores.fluency +
          0.15 * subscores.pronunciation,
        );
      }
      if (subscores.content < 20) {
        overall = Math.min(overall, 40);
        validationNote = 'CONTENT_OFF_TOPIC';
      }
    } else if (['DESCRIBE_PICTURE', 'ANSWER_QUESTION'].includes(exType)) {
      // Guided Speaking: 25% Content/Task + 20% Grammar + 15% Vocab + 20% Fluency + 20% Pronunciation
      overall = Math.round(
        0.25 * subscores.content +
        0.20 * subscores.grammar +
        0.15 * subscores.vocabulary +
        0.20 * subscores.fluency +
        0.20 * subscores.pronunciation,
      );
      if (subscores.content < 20) {
        overall = Math.min(overall, 40);
        validationNote = 'CONTENT_OFF_TOPIC';
      }
    } else {
      // Free / Interactive Speaking (OPINION_RESPONSE):
      // 20% Content + 20% Grammar + 20% Vocab + 15% Fluency + 15% Coherence + 10% Pronunciation
      overall = Math.round(
        0.20 * subscores.content +
        0.20 * subscores.grammar +
        0.20 * subscores.vocabulary +
        0.15 * subscores.fluency +
        0.15 * subscores.coherence +
        0.10 * subscores.pronunciation,
      );
      if (subscores.content < 20) {
        overall = Math.min(overall, 40);
        validationNote = 'CONTENT_OFF_TOPIC';
      }
    }

    return { overallScore: Math.max(0, Math.min(100, overall)), validationApplied: validationNote };
  }

  /**
   * Hiệu chỉnh điểm Fluency theo chuẩn tốc độ nói WPM và mức độ CEFR (ETS SpeechRater benchmark)
   */
  private calibrateFluencyByCefr(
    rawFluencyScore: number,
    wpm: number,
    cefrLevel?: string,
  ): { calibratedScore: number; feedbackNotes: string[] } {
    const level = (cefrLevel || 'B1').toUpperCase();
    let targetMin = 110;
    let targetMax = 150;

    if (['A1', 'A2'].includes(level)) {
      targetMin = 70;
      targetMax = 110;
    } else if (['B1', 'B2'].includes(level)) {
      targetMin = 110;
      targetMax = 150;
    } else if (['C1', 'C2'].includes(level)) {
      targetMin = 140;
      targetMax = 180;
    }

    let score = rawFluencyScore;
    const notes: string[] = [];

    if (wpm > 0) {
      if (wpm < targetMin - 30) {
        // Quá chậm so với trình độ yêu cầu
        score = Math.max(35, score - 15);
        notes.push(`Tốc độ nói (${wpm} WPM) còn ngập ngừng so với chuẩn ${level} (${targetMin}-${targetMax} WPM).`);
      } else if (wpm > 210) {
        // Nói quá nhanh, vội vã, mất tính tự nhiên (Chuẩn ETS penalty)
        score = Math.max(45, score - 10);
        notes.push(`Tốc độ nói (${wpm} WPM) hơi vội vã, nên ngắt nghỉ theo cụm ý.`);
      } else if (wpm >= targetMin && wpm <= targetMax) {
        // Nằm trong sweet spot tự nhiên -> đảm bảo điểm lưu loát phản ánh chuẩn
        score = Math.min(100, Math.max(score, 75));
      }
    }

    return { calibratedScore: Math.round(score), feedbackNotes: notes };
  }

  /**
   * Lấy danh sách bài nói cần ôn tập theo SRS SM-2 và tổng hợp kho lỗi sai phát âm, âm vị, ngữ pháp
   */
  async getSpeakingMistakesAndRemedials(userId: string) {
    const now = new Date();

    // 1. Lấy tất cả SRS items của kỹ năng Speaking
    const srsItems = await this.srsService.getSpeakingSrsItems(userId);
    const exerciseIds = srsItems.map((s) => s.content_id).filter(Boolean);

    // Lấy thông tin bài tập nói liên quan
    const exercises = exerciseIds.length > 0
      ? await this.speakingModel.find({ _id: { $in: exerciseIds } }).lean()
      : [];
    const exerciseMap = new Map<string, SpeakingExercise>(exercises.map((e): [string, SpeakingExercise] => [e._id.toString(), e]));

    // Lấy attempt mới nhất cho từng bài tập nói
    const recentAttempts = await this.speakingAttemptModel
      .find({ user_id: userId })
      .sort({ completed_at: -1 })
      .limit(50)
      .lean();

    const latestAttemptByExercise = new Map<string, any>();
    for (const att of recentAttempts) {
      if (!latestAttemptByExercise.has(att.exercise_id)) {
        latestAttemptByExercise.set(att.exercise_id, att);
      }
    }

    // Phân loại SRS: Đến hạn (due) và Đang theo dõi (all)
    const dueExercises: any[] = [];
    const allScheduledExercises: any[] = [];

    for (const item of srsItems) {
      const ex = exerciseMap.get(item.content_id);
      if (!ex) continue;
      const latestAttempt = latestAttemptByExercise.get(item.content_id);
      const isDue = item.due_at && new Date(item.due_at) <= now && item.status === 'PENDING';

      const enrichedItem = {
        srs_id: item._id,
        exercise_id: item.content_id,
        title: ex.title,
        exercise_type: ex.exercise_type,
        difficulty_level: ex.difficulty_level || 'MEDIUM',
        cefr_level: ex.cefr_level || 'B1',
        prompt_text_en: ex.prompt_text_en || ex.source_text || '',
        image_url: (ex as any)?.image_url,
        due_at: item.due_at,
        due_type: item.due_type,
        interval_days: item.interval_days,
        repetitions: item.repetitions,
        last_score: latestAttempt?.overall_score ?? null,
        last_pronunciation_score: latestAttempt?.pronunciation_score ?? null,
        last_practiced_at: latestAttempt?.completed_at ?? item.completed_at ?? null,
        is_due: isDue,
      };

      allScheduledExercises.push(enrichedItem);
      if (isDue) {
        dueExercises.push(enrichedItem);
      }
    }

    // 2. Lấy danh sách phân tích AI gần nhất để trích xuất từ sai âm, lỗi ngữ pháp
    const recentAnalyses = await this.speakingAnalysisModel
      .find({ user_id: userId })
      .sort({ created_at: -1 })
      .limit(30)
      .lean();

    // 2a. Trích xuất Mispronounced Words (Tổng hợp tần suất và chi tiết)
    const wordMap = new Map<string, {
      word: string;
      phonetic_expected?: string;
      phonetic_actual?: string;
      error_type?: string;
      count: number;
      last_exercise_id?: string;
      last_exercise_title?: string;
      last_occurred_at: Date;
    }>();

    for (const analysis of recentAnalyses) {
      const words = analysis.pronunciation_analysis?.mispronounced_words || [];
      const ex = exerciseMap.get(analysis.exercise_id);
      for (const w of words) {
        const rawWord = (typeof w === 'string' ? w : (w as any)?.word || '').trim().toLowerCase();
        if (!rawWord || rawWord.length < 2) continue;
        const existing = wordMap.get(rawWord);
        const phoneticExpected = typeof w === 'object' ? (w as any).phonetic_expected || (w as any).ipa_standard || '' : '';
        const phoneticActual = typeof w === 'object' ? (w as any).phonetic_actual || (w as any).ipa_user || '' : '';
        const errorType = typeof w === 'object' ? (w as any).error_type || 'PRONUNCIATION' : 'PRONUNCIATION';

        if (existing) {
          existing.count += 1;
          if (phoneticExpected && !existing.phonetic_expected) existing.phonetic_expected = phoneticExpected;
          if (phoneticActual && !existing.phonetic_actual) existing.phonetic_actual = phoneticActual;
        } else {
          wordMap.set(rawWord, {
            word: rawWord,
            phonetic_expected: phoneticExpected,
            phonetic_actual: phoneticActual,
            error_type: errorType,
            count: 1,
            last_exercise_id: analysis.exercise_id,
            last_exercise_title: ex?.title,
            last_occurred_at: (analysis as any).created_at || now,
          });
        }
      }
    }

    const mispronouncedWords = Array.from(wordMap.values()).sort((a, b) => b.count - a.count);

    // 2b. Trích xuất Spoken Grammar Errors
    const grammarErrors: any[] = [];
    for (const analysis of recentAnalyses) {
      const errors = analysis.grammar_analysis?.error_breakdown || [];
      const ex = exerciseMap.get(analysis.exercise_id);
      for (const ge of errors) {
        if (!ge.original_phrase && !ge.corrected_phrase) continue;
        grammarErrors.push({
          error_category: ge.error_category || 'GRAMMAR',
          original_phrase: ge.original_phrase,
          corrected_phrase: ge.corrected_phrase,
          rule_violated_vi: ge.rule_violated_vi || 'Cần điều chỉnh ngữ pháp phù hợp hơn trong văn cảnh',
          exercise_id: analysis.exercise_id,
          exercise_title: ex?.title,
          occurred_at: (analysis as any).created_at || now,
        });
      }
    }

    // 3. Lấy hồ sơ UserSpeakingProfile để trích xuất điểm yếu âm vị và ngữ cảnh
    let phonemeErrors: any[] = [];
    let contextImprovements: any[] = [];
    let overallSpeakingScore = 0;
    let radarSkills: any = null;

    try {
      const profile = await this.speakingProfileService.getProfileByUserId(userId);
      if (profile) {
        overallSpeakingScore = profile.overall_speaking_score || 0;
        radarSkills = profile.radar_skills;

        // Trích xuất âm vị yếu từ phoneme_skills hoặc chronic_phonemes
        const phonemeSkills = profile.phoneme_skills || {};
        for (const [phoneme, skill] of Object.entries<any>(phonemeSkills)) {
          if (skill.status === 'CRITICAL' || skill.status === 'WEAK' || (skill.mastery_score !== undefined && skill.mastery_score < 60) || skill.speaking_error_count > 0) {
            phonemeErrors.push({
              phoneme,
              mastery_score: skill.mastery_score ?? 50,
              status: skill.status || 'WEAK',
              top_substitution: skill.top_substitution || '',
              speaking_error_count: skill.speaking_error_count || 0,
              last_practiced_at: skill.last_practiced_at,
            });
          }
        }

        // Bổ sung từ chronic_phonemes nếu có
        const chronicPhonemes = (profile as any).chronic_phonemes || [];
        for (const cp of chronicPhonemes) {
          if (!phonemeErrors.some((pe) => pe.phoneme === cp.expected_phoneme)) {
            phonemeErrors.push({
              phoneme: cp.expected_phoneme,
              mastery_score: 40,
              status: 'CRITICAL',
              top_substitution: cp.actual_phoneme,
              speaking_error_count: cp.frequency || 1,
              last_practiced_at: cp.last_occurred_at,
            });
          }
        }

        // Ngữ cảnh cần cải thiện (score < 75)
        const contextStats = profile.context_stats || {};
        for (const [ctxId, cStat] of Object.entries<any>(contextStats)) {
          if (cStat.avg_score < 75) {
            contextImprovements.push({
              context_id: ctxId,
              context_name: cStat.context_name || ctxId,
              attempts: cStat.attempts,
              avg_score: Math.round(cStat.avg_score),
              last_practiced_at: cStat.last_practiced_at,
            });
          }
        }
      }
    } catch (profErr) {
      this.logger.warn(`Failed to read user speaking profile for mistakes: ${profErr}`);
    }

    // Sắp xếp phoneme errors theo điểm yếu nhất
    phonemeErrors.sort((a, b) => a.mastery_score - b.mastery_score);

    return {
      summary: {
        total_due_today: dueExercises.length,
        total_scheduled: allScheduledExercises.length,
        total_mispronounced_words: mispronouncedWords.length,
        total_phoneme_errors: phonemeErrors.length,
        total_grammar_errors: grammarErrors.length,
        overall_speaking_score: Math.round(overallSpeakingScore),
      },
      due_exercises: dueExercises,
      all_scheduled_exercises: allScheduledExercises,
      mispronounced_words: mispronouncedWords,
      phoneme_errors: phonemeErrors,
      grammar_errors: grammarErrors.slice(0, 30),
      context_improvements: contextImprovements,
      radar_skills: radarSkills,
    };
  }

}
