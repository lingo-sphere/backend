/**
 * @file media-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ media-service
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { CreateAudioPronunciationDto, GenerateTtsDto } from '@apps/media-service/src/dto/audio-pronunciation.dto';
import { AddFilesToCollectionDto, CreateMediaCollectionDto } from '@apps/media-service/src/dto/media-collection.dto';

@Controller('media')
export class MediaServiceController {
  constructor(private readonly mediaServiceService: MediaServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.mediaServiceService.getHello();
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadMediaDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.uploadFile(file, userId, dto);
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
}
