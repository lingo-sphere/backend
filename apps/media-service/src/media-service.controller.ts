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
import {
  GenerateVocabularyAudioDto,
  BatchGenerateVocabularyAudioDto,
} from '@apps/media-service/src/dto/vocabulary-audio.dto';

@Controller('media')
export class MediaServiceController {
  constructor(
    private readonly mediaServiceService: MediaServiceService,
    private readonly vocabularyAudioService: VocabularyAudioService,
  ) {}

  @Get('hello')
  getHello(): string {
    return this.mediaServiceService.getHello();
  }

  @Get('stream/*')
  async streamMedia(@Req() req: Request, @Res() res: Response) {
    const params = req.params as Record<string, string | undefined>;
    const storageKey = params['0'] || params['*'] || '';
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
    @UploadedFile() file: Express.Multer.File,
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
  ) {
    return this.mediaServiceService.getPresignedUploadUrl(dto, userId);
  }

  @Post('confirm')
  async confirmMedia(
    @Body() body: { file_urls: string[]; content_id?: string },
  ) {
    return this.mediaServiceService.confirmMedia(body.file_urls, body.content_id);
  }

  @Post('cleanup-temp')
  async cleanupTempMedia(
    @Body() body: { file_urls: string[] },
  ) {
    return this.mediaServiceService.cleanupTempMedia(body.file_urls);
  }

  @Get('files/:id')
  async getFileById(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.mediaServiceService.getFileById(id, userId);
  }

  @Delete('files/:id')
  async deleteFile(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.mediaServiceService.deleteFile(id, userId);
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

  // ==================== VOCABULARY AUDIO GENERATION ====================

  /**
   * Generate vocabulary audio (TTS) for a word
   * Called by Vocabulary Service via HTTP or RabbitMQ
   */
  @Post('vocabulary/audio/generate')
  async generateVocabularyAudio(@Body() dto: GenerateVocabularyAudioDto) {
    return this.vocabularyAudioService.generateVocabularyAudio(dto);
  }

  /**
   * Batch generate vocabulary audio for multiple words
   */
  @Post('vocabulary/audio/generate/batch')
  async batchGenerateVocabularyAudio(@Body() dto: BatchGenerateVocabularyAudioDto) {
    return this.vocabularyAudioService.batchGenerateVocabularyAudio(dto);
  }

  /**
   * Check TTS availability and models status
   */
  @Get('vocabulary/audio/status')
  async getVocabularyAudioStatus() {
    return {
      tts_available: this.vocabularyAudioService.isTtsAvailable(),
      models_path: this.vocabularyAudioService.getTtsModelsPath(),
    };
  }
}
