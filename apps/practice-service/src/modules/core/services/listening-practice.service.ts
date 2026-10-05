/**
 * @file listening-practice.service.ts
 * @description Service quản lý bài tập luyện nghe
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { ListeningExercise, ListeningExerciseModel } from '../schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentModel } from '../schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationModel } from '../schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionModel } from '../schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptModel } from '../schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptModel } from '../schemas/listening-blank-attempt.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '../dto/listening-exercise.dto';
import { CreateListeningPart1Dto, ListeningPart1ResponseDto } from '../dto/listening-part1.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';

// Multer File interface
interface MulterFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

@Injectable()
export class ListeningPracticeService {
  private readonly logger = new Logger(ListeningPracticeService.name);

  constructor(
    @InjectModel(ListeningExercise.name) private readonly listeningModel: ListeningExerciseModel,
    @InjectModel(TranscriptSegment.name) private readonly segmentModel: TranscriptSegmentModel,
    @InjectModel(BlankConfiguration.name) private readonly blankConfigModel: BlankConfigurationModel,
    @InjectModel(BlankDefinition.name) private readonly blankDefinitionModel: BlankDefinitionModel,
    @InjectModel(ListeningAttempt.name) private readonly attemptModel: ListeningAttemptModel,
    @InjectModel(ListeningBlankAttempt.name) private readonly blankAttemptModel: ListeningBlankAttemptModel,
    @InjectModel(PracticeItem.name) private readonly practiceItemModel: PracticeItemModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly profileService: UserPracticeProfileService,
  ) {}

  // ============================================================================
  // EXISTING METHODS
  // ============================================================================

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    const { title, title_vi, description, description_vi, exercise_type, context_id, context_path,
      audio_url, audio_type, transcript_text, cefr_level, difficulty_level, target_phonemes,
      total_duration_seconds, instructions, rubric, tags, status } = dto;

    return this.listeningModel.create({
      title, title_vi, description, description_vi, exercise_type, context_id,
      context_path: context_path || [], audio_url, audio_type, transcript_text,
      cefr_level: cefr_level || 'B1', difficulty_level: difficulty_level || 'MEDIUM',
      target_phonemes: target_phonemes || [], total_duration_seconds: total_duration_seconds || 0,
      instructions: instructions || [], rubric: rubric || {}, tags: tags || [],
      creator_id: creatorId, status: status || 'PUBLISHED',
    });
  }

  async getAllListeningExercises(difficulty?: string, contextId?: string, page: number = 1, limit: number = 10) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (difficulty) filter.difficulty_level = difficulty;
    if (contextId) filter.context_id = contextId;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.listeningModel.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).exec(),
      this.listeningModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getAllListeningPracticeItems(difficulty?: string, contextIds?: string[], cefrLevel?: string, page: number = 1, limit: number = 10) {
    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      domain: 'LISTENING',
    };
    if (difficulty) filter.difficulty_level = difficulty;
    if (contextIds && contextIds.length > 0) {
      // Trim each ID to remove any whitespace
      const trimmedIds = contextIds.map(id => id.trim()).filter(id => id.length === 24);
      filter.context_id = { $in: trimmedIds };
      this.logger.log(`[Listening] Query with ${trimmedIds.length} contextIds`);
    }
    if (cefrLevel) filter.cefr_level = cefrLevel;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.practiceItemModel.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).exec(),
      this.practiceItemModel.countDocuments(filter).exec(),
    ]);

    // Populate listening_exercise_id để lấy thông tin audio
    const exerciseIds = items.map(item => item.listening_exercise_id).filter(Boolean);
    const exercises = await this.listeningModel.find({ _id: { $in: exerciseIds } }).exec();
    const exerciseMap = new Map(exercises.map(e => [e._id.toString(), e]));

    // Merge data
    const result = items.map(item => {
      const exercise = item.listening_exercise_id ? exerciseMap.get(item.listening_exercise_id) : null;
      return {
        ...item.toObject(),
        audio_media_id: exercise?.media_id || null,
        audio_duration: exercise?.duration_seconds || null,
      };
    });

    return {
      items: result,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  @ValidateObjectId()
  async getListeningExerciseById(id: string) {
    const exercise = await this.listeningModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nghe ${id}`);
    return exercise;
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    const { exercise_id, segment_index, start_time, end_time, text, text_vi, speaker, words } = dto;
    return this.segmentModel.create({
      exercise_id, segment_index, start_time, end_time, text, text_vi, speaker, words: words || [],
    });
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    const { exercise_id, session_id, answers, time_spent_seconds } = dto;
    const exercise = await this.listeningModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    const blanks = await this.blankDefinitionModel.find({ exercise_id });
    const blankMap = new Map(blanks.map(b => [b.blank_index, b]));
    let correctCount = 0;
    const processedAnswers = answers.map(ans => {
      const blank = blankMap.get(ans.blank_index);
      const isCorrect = blank && ans.user_answer?.toLowerCase().trim() === blank.correct_answer?.toLowerCase().trim();
      if (isCorrect) correctCount++;
      return { blank_index: ans.blank_index, user_answer: ans.user_answer, correct_answer: blank?.correct_answer, is_correct: isCorrect || false };
    });

    const attempt = await this.attemptModel.create({
      user_id: userId, exercise_id, session_id, answers: processedAnswers,
      total_blanks: blanks.length, correct_count: correctCount,
      score_percent: blanks.length > 0 ? Math.round((correctCount / blanks.length) * 100) : 0,
      time_spent_seconds: time_spent_seconds || 0, status: 'COMPLETED', completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
      event: 'LISTENING_COMPLETED', user_id: userId, exercise_id, domain: 'LISTENING',
      xp_earned: correctCount * 10, score_percent: attempt.score_percent,
    });

    // Update listening skill summary in profile
    try {
      await this.profileService.updateListeningStats(userId, {
        questionsAttempted: blanks.length,
        questionsCorrect: correctCount,
        scorePercent: attempt.score_percent,
        timeSpentSeconds: time_spent_seconds || 0,
        cefrLevel: exercise.cefr_level,
        part: exercise.exercise_type,
      });
    } catch (err) {
      this.logger.warn('[ListeningPractice] Failed to update listening profile stats:', err);
    }

    return attempt;
  }

  // ============================================================================
  // LISTENING PART 1 - Picture Description
  // ============================================================================

  /**
   * Tạo bài Listening Part 1 (Picture Description)
   *
   * Flow:
   * 1. Upload image → media-service → R2 + media_db → lấy image_media_id
   * 2. Generate audio từ transcript → media-service → R2 + media_db → lấy audio_media_id
   * 3. Tạo ListeningExercise trong practice_db
   * 4. Tạo PracticeItem trong practice_db
   */
  async createListeningPart1(
    dto: CreateListeningPart1Dto,
    imageFile: MulterFile,
    creatorId?: string,
  ): Promise<ListeningPart1ResponseDto> {
    this.logger.log('[ListeningPart1] Creating new Part 1 question');

    try {
      // 1. Upload image to media-service
      this.logger.log('[ListeningPart1] Step 1: Uploading image...');
      const imageResult = await this.uploadImageToMediaService(imageFile);
      if (!imageResult) {
        throw new Error('Failed to upload image to media service');
      }
      this.logger.log(`[ListeningPart1] Image uploaded: ${imageResult.media_id}`);

      // 2. Generate audio from transcript via media-service
      this.logger.log('[ListeningPart1] Step 2: Generating audio from TTS...');
      const audioResult = await this.generateAudioViaMediaService(dto.transcript);
      if (!audioResult) {
        throw new Error('Failed to generate audio via media service');
      }
      this.logger.log(`[ListeningPart1] Audio generated: ${audioResult.media_id}`);

      // 3. Create ListeningExercise in practice_db
      this.logger.log('[ListeningPart1] Step 3: Creating ListeningExercise...');
      const listeningExercise = await this.listeningModel.create({
        title: `Part 1 - Q${Date.now().toString().slice(-4)}`,
        title_vi: dto.question_text_vi || dto.question_text_en,
        description: dto.question_text_en,
        description_vi: dto.question_text_vi,
        domain: 'LISTENING',
        exercise_type: 'PICTURE_DESCRIPTION',
        media_id: audioResult.media_id,
        image_media_id: imageResult.media_id,
        media_type: 'AUDIO',
        duration_seconds: audioResult.duration_seconds,
        transcript: dto.transcript,
        difficulty_level: dto.difficulty_level || 'MEDIUM',
        cefr_level: dto.cefr_level || 'B1',
        toeic_part: dto.toeic_part || 1,
        status: 'PUBLISHED',
        creator_id: creatorId,
      });
      this.logger.log(`[ListeningPart1] ListeningExercise created: ${listeningExercise._id}`);

      // 4. Create PracticeItem in practice_db
      this.logger.log('[ListeningPart1] Step 4: Creating PracticeItem...');
      const practiceItem = await this.practiceItemModel.create({
        domain: 'LISTENING',
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PICTURE_DESCRIPTION',
        question_text_en: dto.question_text_en,
        question_text_vi: dto.question_text_vi,
        instruction_en: 'Look at the picture and listen. Then choose the best answer.',
        instruction_vi: 'Nhìn tranh và nghe cẩn thận. Chọn đáp án đúng nhất.',
        question_data: {
          options: dto.options.map(opt => ({
            key: opt.key,
            text: opt.text,
            is_correct: !!opt.is_correct,
          })),
          explanation: dto.explanation,
          explanation_vi: dto.explanation_vi,
        },
        listening_exercise_id: listeningExercise._id.toString(),
        image_media_id: imageResult.media_id,
        media_type: 'IMAGE',
        difficulty_level: dto.difficulty_level || 'MEDIUM',
        cefr_level: dto.cefr_level || 'B1',
        toeic_part: dto.toeic_part || 1,
        topic_tags: dto.topic_tags || [],
        status: 'PUBLISHED',
        creator_id: creatorId,
      });
      this.logger.log(`[ListeningPart1] PracticeItem created: ${practiceItem._id}`);

      return {
        success: true,
        listening_exercise_id: listeningExercise._id.toString(),
        practice_item_id: practiceItem._id.toString(),
        image_media_id: imageResult.media_id,
        audio_media_id: audioResult.media_id,
        image_url: imageResult.url,
        audio_url: audioResult.url,
        duration_seconds: audioResult.duration_seconds,
      };
    } catch (error: any) {
      this.logger.error(`[ListeningPart1] Error: ${error.message}`);
      return {
        success: false,
        listening_exercise_id: '',
        practice_item_id: '',
        image_media_id: '',
        audio_media_id: '',
        image_url: '',
        audio_url: '',
        duration_seconds: 0,
        error: error.message,
      };
    }
  }

  /**
   * Upload image to media-service via DiscoveryClient
   */
  private async uploadImageToMediaService(file: MulterFile): Promise<{
    media_id: string;
    url: string;
    storage_key: string;
  } | null> {
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype });
      formData.append('file', blob, file.originalname);
      formData.append('media_owner_type', 'SYSTEM');
      formData.append('content_type', 'IMAGE');

      const result = await this.discoveryClient.callService<{
        id: string;
        url: string;
        storage_key: string;
      }>('media', '/media/upload', {
        method: 'POST',
        body: formData as unknown as Record<string, unknown>,
      });

      if (!result) {
        this.logger.error('[ListeningPart1] Media service call returned null');
        return null;
      }

      return {
        media_id: result.id,
        url: result.url,
        storage_key: result.storage_key,
      };
    } catch (error) {
      this.logger.error(`[ListeningPart1] Error uploading to media service: ${error}`);
      return null;
    }
  }

  /**
   * Generate audio from transcript via media-service
   */
  private async generateAudioViaMediaService(text: string): Promise<{
    media_id: string;
    url: string;
    storage_key: string;
    duration_seconds: number;
  } | null> {
    try {
      const result = await this.discoveryClient.callService<{
        media_id: string;
        url: string;
        storage_key: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (!result) {
        this.logger.error('[ListeningPart1] Media service audio generation returned null');
        return null;
      }

      return {
        media_id: result.media_id,
        url: result.url,
        storage_key: result.storage_key,
        duration_seconds: result.duration_seconds,
      };
    } catch (error) {
      this.logger.error(`[ListeningPart1] Error generating audio: ${error}`);
      return null;
    }
  }
}
