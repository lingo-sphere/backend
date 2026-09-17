// Controller tiếp nhận và chuyển tiếp các API liên quan đến media và stream tệp tin.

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
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import * as http from 'http';
import * as https from 'https';
import { IncomingHttpHeaders } from 'http';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, User, IUser, Roles, UserRole } from '@libs/common/src';

@Controller('media')
export class MediaGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get('stream/*')
  async streamMedia(@Req() req: Request, @Res() res: Response) {
    const params = req.params as Record<string, string | undefined>;
    const storageKey = params['0'] || params['*'] || '';
    const cleanKey = storageKey.replace(/^\/+/, '');
    const isVideo =
      cleanKey.endsWith('.mp4') ||
      cleanKey.endsWith('.webm') ||
      cleanKey.endsWith('.m3u8') ||
      cleanKey.endsWith('.ts') ||
      cleanKey.includes('/courses/') ||
      cleanKey.includes('/lessons/');

    if (isVideo) {
      const referer = (req.headers['referer'] || req.headers['origin'] || '') as string;
      const corsOrigins = this.configService.getOrThrow<string[]>('gateway.corsOrigins');
      const isAllowedOrigin = Boolean(
        referer &&
          corsOrigins.some((allowed) => {
            try {
              const allowedUrl = new URL(allowed);
              const reqUrl = new URL(referer);
              return reqUrl.host === allowedUrl.host;
            } catch {
              return referer.includes(allowed);
            }
          }),
      );

      if (!isAllowedOrigin) {
        return res.status(403).json({
          statusCode: 403,
          message: 'Truy cập tài nguyên media bị từ chối do không xuất phát từ nguồn hợp lệ',
        });
      }
    }

    const r2PublicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    return res.redirect(302, `${r2PublicUrl}/${cleanKey}`);
  }

  @Public()
  @Options('stream/*')
  handleStreamOptions(@Res() res: Response) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.status(204).end();
  }

  @ResponseMessage('Tải lên file media lên Cloudflare R2 thành công')
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadMedia(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    const enhancedHeaders: Record<string, string | string[] | undefined> = {
      ...headers,
      ...(user?.role ? { 'x-user-role': user.role } : {}),
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    const enhancedBody: Record<string, unknown> = {
      ...body,
      ...(user?.role === 'ADMIN' ? { media_owner_type: 'SYSTEM' } : {}),
    };
    return this.apiGatewayService.forwardUpload('media', `/media/upload${userIdQuery}`, file, enhancedBody, enhancedHeaders);
  }

  @ResponseMessage('Tạo URL tải lên trực tiếp Cloudflare R2 thành công')
  @Post('presigned-url')
  async getPresignedUploadUrl(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    const enhancedHeaders: Record<string, string | string[] | undefined> = {
      ...headers,
      ...(user?.role ? { 'x-user-role': user.role } : {}),
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    const enhancedBody: Record<string, unknown> = {
      ...body,
      ...(user?.role === 'ADMIN' ? { media_owner_type: 'SYSTEM' } : {}),
    };
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/presigned-url${userIdQuery}`, enhancedBody, enhancedHeaders);
  }

  @ResponseMessage('Xác nhận lưu trữ vĩnh viễn media thành công')
  @Post('confirm')
  async confirmMedia(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/confirm${userIdQuery}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Dọn dẹp file tạm thành công')
  @Post('cleanup-temp')
  async cleanupTempMedia(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'POST', '/media/cleanup-temp', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy thông tin file media thành công')
  @Get('files/:id')
  async getMediaFileById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/files/${id}`, undefined, headers);
  }

  @ResponseMessage('Xóa file media thành công')
  @Delete('files/:id')
  async deleteMediaFile(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'DELETE', `/media/files/${id}${userIdQuery}`, undefined, headers);
  }

  @ResponseMessage('Tạo bản ghi audio phát âm thành công')
  @Post('pronunciations')
  async createAudioPronunciation(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/pronunciations${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy audio phát âm theo nguồn thành công')
  @Get('pronunciations/by-source')
  async getPronunciationsBySource(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/pronunciations/by-source${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Tạo yêu cầu sinh giọng đọc TTS thành công')
  @Post('tts/generate')
  async generateTts(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/tts/generate${userIdQuery}`, body, headers);
  }

  @ResponseMessage('Tạo bộ sưu tập media thành công')
  @Post('collections')
  async createMediaCollection(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/collections${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bộ sưu tập media thành công')
  @Get('collections')
  async getAllMediaCollections(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/collections${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bộ sưu tập media thành công')
  @Get('collections/:id')
  async getMediaCollectionById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/collections/${id}`, undefined, headers);
  }

  @ResponseMessage('Thêm file vào bộ sưu tập thành công')
  @Post('collections/:id/files')
  async addFilesToMediaCollection(@Param('id') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/collections/${id}/files${userIdQuery}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy thông tin dung lượng sử dụng Cloudflare R2 thành công')
  @Get('storage/usage')
  async getMediaStorageUsageDirect(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', '/media/storage/usage', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy thông tin dung lượng sử dụng Cloudflare R2 thành công')
  @Get('storage-usage')
  async getMediaStorageUsage(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', '/media/storage/usage', undefined, headers);
  }

  @ResponseMessage('Lấy hạn mức dung lượng cá nhân thành công')
  @Get('storage/quota')
  async getMyStorageQuota(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/storage/quota/${user.user_id}`, undefined, headers);
  }
}
