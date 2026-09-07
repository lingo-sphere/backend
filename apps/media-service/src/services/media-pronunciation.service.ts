// Service quản lý phát âm âm thanh, phiên âm IPA và các tác vụ sinh giọng đọc TTS.

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AudioPronunciation, AudioPronunciationModel } from '@apps/media-service/src/schemas/audio-pronunciation.schema';
import { AudioGeneration, AudioGenerationModel, AudioGenStatus } from '@apps/media-service/src/schemas/audio-generation.schema';
import { CreateAudioPronunciationDto, GenerateTtsDto } from '@apps/media-service/src/dto/audio-pronunciation.dto';

@Injectable()
export class MediaPronunciationService {
  constructor(
    @InjectModel(AudioPronunciation.name) private readonly pronunciationModel: AudioPronunciationModel,
    @InjectModel(AudioGeneration.name) private readonly audioGenModel: AudioGenerationModel,
  ) {}

  async createAudioPronunciation(dto: CreateAudioPronunciationDto, userId?: string) {
    const { source_type, source_id, text, ipa_notation, language_code, voice_id, voice_type, speed, pitch, media_file_id } = dto;
    const existing = await this.pronunciationModel.findOne({
      source_type,
      source_id,
      voice_type: voice_type,
    });

    if (existing) {
      existing.text = text;
      existing.ipa_notation = ipa_notation;
      existing.language_code = language_code;
      existing.voice_id = voice_id;
      existing.speed = speed;
      existing.pitch = pitch;
      existing.media_file_id = media_file_id;
      return existing.save();
    }

    return this.pronunciationModel.create({
      source_type,
      source_id,
      text,
      ipa_notation,
      language_code,
      voice_id,
      voice_type: voice_type,
      speed,
      pitch,
      media_file_id,
      generated_by: userId,
    });
  }

  async getPronunciationsBySource(sourceType: string, sourceId: string) {
    return this.pronunciationModel
      .find({ source_type: sourceType, source_id: sourceId })
      .populate('media_file_id')
      .exec();
  }

  async generateTts(dto: GenerateTtsDto, userId?: string) {
    const { text, language_code, voice_id, source_service, source_context } = dto;
    const task = await this.audioGenModel.create({
      text,
      language_code: language_code,
      voice_id,
      status: AudioGenStatus.PENDING,
      requested_by: userId,
      source_service,
      source_context,
    });

    return {
      message: 'Yêu cầu sinh giọng đọc TTS đã được tiếp nhận',
      task_id: task._id,
      status: task.status,
    };
  }
}
