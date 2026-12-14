// Facade Service điều phối các hoạt động lưu trữ media, phát âm, bộ sưu tập và hạn mức dung lượng.
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Request, Response } from 'express';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { CreateAudioPronunciationDto, GenerateTtsDto } from '@apps/media-service/src/dto/audio-pronunciation.dto';
import { AddFilesToCollectionDto, CreateMediaCollectionDto } from '@apps/media-service/src/dto/media-collection.dto';
import { MediaLibraryDto } from '@apps/media-service/src/dto/media-library.dto';
import type { SpeakingTtsDto } from '@apps/media-service/src/dto/speaking-tts.dto';
import { MediaStorageService } from '@apps/media-service/src/services/media-storage.service';
import { MediaQuotaService } from '@apps/media-service/src/services/media-quota.service';
import { MediaPronunciationService } from '@apps/media-service/src/services/media-pronunciation.service';
import { MediaCollectionService } from '@apps/media-service/src/services/media-collection.service';
import { PracticeAudioService } from '@apps/media-service/src/services/practice-audio.service';
import { MediaLifecycleService } from './services/media-lifecycle.service';

@Injectable()
export class MediaServiceService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaServiceService.name);

  constructor(
    private readonly mediaStorageService: MediaStorageService,
    private readonly mediaQuotaService: MediaQuotaService,
    private readonly mediaPronunciationService: MediaPronunciationService,
    private readonly mediaCollectionService: MediaCollectionService,
    private readonly practiceAudioService: PracticeAudioService,
    private readonly lifecycle: MediaLifecycleService,
  ) {}

  async onApplicationBootstrap() {
    this.logger.log('[Media Cleanup Startup] Media Service khởi động -> Bắt đầu quét và dọn dẹp file TEMP quá 24h trên Cloudflare R2...');
    this.cleanupOrphanedTempMedia().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[Media Cleanup Startup Error] Lỗi dọn dẹp lúc khởi động: ${msg}`);
    });
  }

  library(query: MediaLibraryDto) { return this.mediaStorageService.library(query); }

  getHello(): string {
    return 'Media Service is running!';
  }

  async uploadFile(file: any, userId?: string, dto?: UploadMediaDto, userRole?: string) {
    return this.mediaStorageService.uploadFile(file, userId, dto, userRole);
  }

  storeSystemAsset(input: Parameters<MediaStorageService['storeSystemAsset']>[0]) { return this.mediaStorageService.storeSystemAsset(input); }
  lookupSystemAsset(key: string) { return this.mediaStorageService.lookupSystemAsset(key); }
  resolveSystemAssets(keys: string[]) { return this.mediaStorageService.resolveSystemAssets(keys); }
  completeUpload(id: string, userId: string, role: string) { return this.mediaStorageService.completeUpload(id, userId, role); }

  async getPresignedUploadUrl(dto: PresignedUploadDto, userId?: string, userRole?: string) {
    return this.mediaStorageService.getPresignedUploadUrl(dto, userId, userRole);
  }

  storeSubmittedRecording(input: any) { return this.mediaStorageService.storeSubmittedRecording(input); }
  resolveSubmittedRecording(input: Parameters<MediaStorageService['resolveSubmittedRecording']>[0]) { return this.mediaStorageService.resolveSubmittedRecording(input); }
  readSubmittedRecording(input: any) { return this.mediaStorageService.readSubmittedRecording(input); }
  holdSubmittedRecording(input: any) { return this.mediaStorageService.holdSubmittedRecording(input); }

  assessmentImage(id: string) { return this.mediaStorageService.assessmentImage(id); }
  assessmentImageByKey(key: string) { return this.mediaStorageService.assessmentImageByKey(key); }

  async getFileById(id: string, userId?: string) {
    return this.mediaStorageService.getFileById(id, userId);
  }

  async deleteFile(id: string, userId?: string, userRole?: string) {
    return this.lifecycle.deleteFile(id, userId, userRole);
  }

  async confirmMedia(fileUrls: string[], contentId?: string, userId?: string, role?: string) {
    return this.mediaStorageService.confirmMedia(fileUrls, contentId, userId, role);
  }

  async cleanupTempMedia(fileUrls: string[]) {
    return this.mediaStorageService.cleanupTempMedia(fileUrls);
  }

  @Cron('0 2 * * *', { name: 'cleanup-orphaned-temp-media' })
  async cleanupOrphanedTempMedia() {
    return this.mediaStorageService.cleanupOrphanedTempMedia();
  }

  async streamMedia(storageKey: string, req: Request, res: Response) {
    return this.mediaStorageService.streamMedia(storageKey, req, res);
  }

  async createAudioPronunciation(dto: CreateAudioPronunciationDto, userId?: string) {
    return this.mediaPronunciationService.createAudioPronunciation(dto, userId);
  }

  async getPronunciationsBySource(sourceType: string, sourceId: string) {
    return this.mediaPronunciationService.getPronunciationsBySource(sourceType, sourceId);
  }

  async generateTts(dto: GenerateTtsDto, userId?: string) {
    return this.mediaPronunciationService.generateTts(dto, userId);
  }

  async createCollection(dto: CreateMediaCollectionDto, userId?: string) {
    return this.mediaCollectionService.createCollection(dto, userId);
  }

  async getAllCollections(collectionType?: string) {
    return this.mediaCollectionService.getAllCollections(collectionType);
  }

  async getCollectionById(id: string) {
    return this.mediaCollectionService.getCollectionById(id);
  }

  async addFilesToCollection(collectionId: string, dto: AddFilesToCollectionDto, userId?: string) {
    return this.mediaCollectionService.addFilesToCollection(collectionId, dto, userId);
  }

  async getStorageUsage(userId?: string) {
    return this.mediaQuotaService.getStorageUsage(userId);
  }

  async getUserQuota(userId: string) {
    return this.mediaQuotaService.getUserQuota(userId);
  }

  async generatePracticeAudio(text: string, category: 'listening' | 'speaking' = 'listening') {
    return this.practiceAudioService.generateAndUploadAudio(text, category);
  }

  async generateSpeakingDialogueAudio(dto: SpeakingTtsDto) {
    return this.practiceAudioService.generateSpeakingDialogue(dto);
  }
}
