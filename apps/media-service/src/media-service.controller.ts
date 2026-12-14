import { MediaLibraryDto } from './dto/media-library.dto';
// Controller tiếp nhận và xử lý các tuyến API HTTP quản lý media, upload và stream tệp tin.

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Options,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { CreateAudioPronunciationDto, GenerateTtsDto } from '@apps/media-service/src/dto/audio-pronunciation.dto';
import { AddFilesToCollectionDto, CreateMediaCollectionDto } from '@apps/media-service/src/dto/media-collection.dto';
import { VocabularyAudioService } from '@apps/media-service/src/services/vocabulary-audio.service';
import { SpeakingTtsDto } from './dto/speaking-tts.dto';
import {
  GenerateVocabularyAudioDto,
  BatchGenerateVocabularyAudioDto,
} from '@apps/media-service/src/dto/vocabulary-audio.dto';

@Controller('media')
export class MediaServiceController {
  @Post('internal/assets/store')
  storeSystemAsset(@Body() input: Parameters<MediaServiceService['storeSystemAsset']>[0]) { return this.mediaServiceService.storeSystemAsset(input); }
  @Post('internal/assets/lookup')
  lookupSystemAsset(@Body() input: { storage_key: string }) { return this.mediaServiceService.lookupSystemAsset(input.storage_key); }
  @Post('internal/assets/resolve-many')
  resolveSystemAssets(@Body() input: { keys: string[] }) { return this.mediaServiceService.resolveSystemAssets(input.keys); }

  @Post('complete')
  completeUpload(@Body() body: { media_id: string }, @Query('userId') userId: string, @Headers('x-user-role') role: string) {
    return this.mediaServiceService.completeUpload(body.media_id, userId, role);
  }
  @Post('internal/submitted-recordings/store')
  storeSubmittedRecording(@Body() input: any) { return this.mediaServiceService.storeSubmittedRecording(input); }
  @Post('internal/submitted-recordings/resolve')
  resolveSubmittedRecording(@Body() input: Parameters<MediaServiceService['resolveSubmittedRecording']>[0]) { return this.mediaServiceService.resolveSubmittedRecording(input); }
  @Post('internal/submitted-recordings/read')
  readSubmittedRecording(@Body() input: any) { return this.mediaServiceService.readSubmittedRecording(input); }
  @Post('internal/submitted-recordings/hold')
  holdSubmittedRecording(@Body() input: any) { return this.mediaServiceService.holdSubmittedRecording(input); }
  @Post('internal/assessment-image')
  assessmentImageByKey(@Body() body: { key?: string; url?: string }) {
    return this.mediaServiceService.assessmentImageByKey(String(body?.key || body?.url || '').trim());
  }
  @Post('practice/speaking/dialogue-tts')
  generateSpeakingDialogue(@Body() dto: SpeakingTtsDto) { return this.mediaServiceService.generateSpeakingDialogueAudio(dto); }
  constructor(
    private readonly mediaServiceService: MediaServiceService,
    private readonly vocabularyAudioService: VocabularyAudioService,
  ) { }

  @Get('admin/library')
  library(@Query() query: MediaLibraryDto) { return this.mediaServiceService.library(query); }

  @Get('hello')
  getHello(): string {
    return this.mediaServiceService.getHello();
  }

  @Get('stream/*')
  async streamMedia(@Param('0') storageKey: string, @Req() req: Request, @Res() res: Response) {
    return this.mediaServiceService.streamMedia(storageKey, req, res);
  }

  @Options('stream/*')
  handleStreamOptions(@Res() res: Response) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.status(204).end();
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: any,
    @Body() dto: UploadMediaDto,
    @Query('userId') userId?: string,
    @Headers('x-user-role') userRole?: string,
  ) {
    return this.mediaServiceService.uploadFile(file, userId, dto, userRole);
  }

  @Post('presigned-url')
  async getPresignedUploadUrl(
    @Body() dto: PresignedUploadDto,
    @Query('userId') userId?: string,
    @Headers('x-user-role') userRole?: string,
  ) {
    return this.mediaServiceService.getPresignedUploadUrl(dto, userId, userRole);
  }

  @Post('confirm')
  async confirmMedia(
    @Body() body: { file_urls: string[]; content_id?: string },
    @Query('userId') userId?: string, @Headers('x-user-role') role?: string,
  ) {
    return this.mediaServiceService.confirmMedia(body.file_urls, body.content_id, userId, role);
  }

  @Post('cleanup-temp')
  async cleanupTempMedia(
    @Body() body: { file_urls: string[] },
  ) {
    return this.mediaServiceService.cleanupTempMedia(body.file_urls);
  }

  @Get('files/:id/assessment-image')
  assessmentImage(@Param('id') id: string) { return this.mediaServiceService.assessmentImage(id); }

  @Get('files/:id')
  async getFileById(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.mediaServiceService.getFileById(id, userId);
  }

  @Delete('files/:id')
  async deleteFile(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('userRole') userRole?: string,
  ) {
    return this.mediaServiceService.deleteFile(id, userId, userRole);
  }

  @Post('pronunciations')
  async createAudioPronunciation(
    @Body() dto: CreateAudioPronunciationDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.createAudioPronunciation(dto, userId);
  }

  @Get('pronunciations/by-source')
  async getPronunciationsBySource(
    @Query('source_type') sourceType: string,
    @Query('source_id') sourceId: string,
  ) {
    return this.mediaServiceService.getPronunciationsBySource(sourceType, sourceId);
  }

  @Post('tts/generate')
  async generateTts(
    @Body() dto: GenerateTtsDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.generateTts(dto, userId);
  }

  @Post('collections')
  async createCollection(
    @Body() dto: CreateMediaCollectionDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.createCollection(dto, userId);
  }

  @Get('collections')
  async getAllCollections(@Query('collection_type') collectionType?: string) {
    return this.mediaServiceService.getAllCollections(collectionType);
  }

  @Get('collections/:id')
  async getCollectionById(@Param('id') id: string) {
    return this.mediaServiceService.getCollectionById(id);
  }

  @Post('collections/:id/files')
  async addFilesToCollection(
    @Param('id') id: string,
    @Body() dto: AddFilesToCollectionDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.addFilesToCollection(id, dto, userId);
  }

  @Get('storage/usage')
  async getStorageUsage(@Query('userId') userId?: string) {
    return this.mediaServiceService.getStorageUsage(userId);
  }

  @Get('storage/quota/:userId')
  async getUserQuota(@Param('userId') userId: string) {
    return this.mediaServiceService.getUserQuota(userId);
  }

  @Post('vocabulary/audio/generate')
  async generateVocabularyAudio(@Body() dto: GenerateVocabularyAudioDto) {
    return this.vocabularyAudioService.generateVocabularyAudio(dto);
  }

  @Post('vocabulary/audio/generate/batch')
  async batchGenerateVocabularyAudio(@Body() dto: BatchGenerateVocabularyAudioDto) {
    return this.vocabularyAudioService.batchGenerateVocabularyAudio(dto);
  }

  @Get('vocabulary/audio/status')
  async getVocabularyAudioStatus() {
    return {
      tts_available: this.vocabularyAudioService.isTtsAvailable(),
      provider: 'msedge-tts',
      voices: {
        us: 'en-US-JennyNeural',
        uk: 'en-GB-SoniaNeural',
        au: 'en-AU-NatashaNeural',
      },
    };
  }

  // ==================== PRACTICE AUDIO ====================

  @Post('practice/audio/generate')
  async generatePracticeAudio(@Body() body: { text: string; category?: 'listening' | 'speaking' }) {
    return this.mediaServiceService.generatePracticeAudio(body.text, body.category || 'listening');
  }
}
