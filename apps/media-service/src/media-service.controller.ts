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
import { ResponseMessage } from '@libs/common/src';

@Controller('media')
export class MediaServiceController {
  constructor(private readonly mediaServiceService: MediaServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.mediaServiceService.getHello();
  }

  // =========================================================================
  // 1. FILE UPLOAD & MANAGEMENT
  // =========================================================================

  @ResponseMessage('Tải lên file media lên Cloudflare R2 thành công')
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadMediaDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.uploadFile(file, userId, dto);
  }

  @ResponseMessage('Tạo URL tải lên trực tiếp Cloudflare R2 thành công')
  @Post('presigned-url')
  async getPresignedUploadUrl(
    @Body() dto: PresignedUploadDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.getPresignedUploadUrl(dto, userId);
  }

  @ResponseMessage('Lấy thông tin file media thành công')
  @Get('files/:id')
  async getFileById(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.mediaServiceService.getFileById(id, userId);
  }

  @ResponseMessage('Xóa file media thành công')
  @Delete('files/:id')
  async deleteFile(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.mediaServiceService.deleteFile(id, userId);
  }

  // =========================================================================
  // 2. AUDIO PRONUNCIATIONS & TTS ENGINE
  // =========================================================================

  @ResponseMessage('Tạo bản ghi audio phát âm thành công')
  @Post('pronunciations')
  async createAudioPronunciation(
    @Body() dto: CreateAudioPronunciationDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.createAudioPronunciation(dto, userId);
  }

  @ResponseMessage('Lấy audio phát âm theo nguồn thành công')
  @Get('pronunciations/by-source')
  async getPronunciationsBySource(
    @Query('source_type') sourceType: string,
    @Query('source_id') sourceId: string,
  ) {
    return this.mediaServiceService.getPronunciationsBySource(sourceType, sourceId);
  }

  @ResponseMessage('Tạo yêu cầu sinh giọng đọc TTS thành công')
  @Post('tts/generate')
  async generateTts(
    @Body() dto: GenerateTtsDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.generateTts(dto, userId);
  }

  // =========================================================================
  // 3. MEDIA COLLECTIONS
  // =========================================================================

  @ResponseMessage('Tạo bộ sưu tập media thành công')
  @Post('collections')
  async createCollection(
    @Body() dto: CreateMediaCollectionDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.createCollection(dto, userId);
  }

  @ResponseMessage('Lấy danh sách bộ sưu tập media thành công')
  @Get('collections')
  async getAllCollections(@Query('collection_type') collectionType?: string) {
    return this.mediaServiceService.getAllCollections(collectionType);
  }

  @ResponseMessage('Lấy chi tiết bộ sưu tập media thành công')
  @Get('collections/:id')
  async getCollectionById(@Param('id') id: string) {
    return this.mediaServiceService.getCollectionById(id);
  }

  @ResponseMessage('Thêm file vào bộ sưu tập thành công')
  @Post('collections/:id/files')
  async addFilesToCollection(
    @Param('id') id: string,
    @Body() dto: AddFilesToCollectionDto,
    @Query('userId') userId?: string,
  ) {
    return this.mediaServiceService.addFilesToCollection(id, dto, userId);
  }

  // =========================================================================
  // 4. STORAGE USAGE & QUOTAS
  // =========================================================================

  @ResponseMessage('Lấy thông tin dung lượng sử dụng Cloudflare R2 thành công')
  @Get('storage/usage')
  async getStorageUsage(@Query('userId') userId?: string) {
    return this.mediaServiceService.getStorageUsage(userId);
  }

  @ResponseMessage('Lấy hạn mức dung lượng cá nhân thành công')
  @Get('storage/quota/:userId')
  async getUserQuota(@Param('userId') userId: string) {
    return this.mediaServiceService.getUserQuota(userId);
  }
}
