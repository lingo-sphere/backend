// Controller tiếp nhận và chuyển tiếp các API liên quan đến media và stream tệp tin.

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Logger,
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
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { IncomingHttpHeaders } from 'http';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, User, IUser, Roles, UserRole } from '@libs/common/src';
import { createR2Client, extractR2StorageKey, R2ClientContext } from '@libs/common/src/utils/r2-storage.util';

@Controller('media')
export class MediaGatewayController {
  @Post('complete')
  completeUpload(@Body() body: { media_id: string }, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/complete?userId=${encodeURIComponent(user.user_id)}`, body,
      { ...headers, 'x-user-role': user.role });
  }
  private readonly logger = new Logger(MediaGatewayController.name);
  private readonly r2Context: R2ClientContext;

  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly configService: ConfigService,
  ) {
    this.r2Context = createR2Client(this.configService);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/library')
  library(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'GET', `/media/admin/library?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Public()
  @Get('stream/*')
  async streamMedia(
    @Param('0') storageKey: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const cleanKey = extractR2StorageKey(storageKey);

    if (!cleanKey) {
      return res.status(404).json({
        statusCode: 404,
        message: 'Đường dẫn tệp media không hợp lệ',
      });
    }

    const isVideoOrAudio = /\.(mp4|webm|mp3|m4a|wav|ogg)$/i.test(cleanKey);

    if (isVideoOrAudio) {
      const requestSource = (req.headers.referer ?? req.headers.origin) as string | undefined;
      if (requestSource) {
        const corsOrigins = this.configService.getOrThrow<string[]>('gateway.corsOrigins');
        const isAllowedOrigin = corsOrigins.some((allowed) => {
          try {
            const allowedUrl = new URL(allowed);
            const reqUrl = new URL(requestSource);
            return (
              reqUrl.host === allowedUrl.host ||
              reqUrl.hostname === 'localhost' ||
              reqUrl.hostname === '127.0.0.1'
            );
          } catch {
            return requestSource.includes(allowed);
          }
        });

        if (!isAllowedOrigin) {
          return res.status(403).json({
            statusCode: 403,
            message: 'Truy cập tài nguyên media bị từ chối do không xuất phát từ nguồn hợp lệ',
          });
        }
      }
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

    if (this.r2Context.s3Client && this.r2Context.bucketName) {
      try {
        const rangeHeader = req.headers['range'];
        const command = new GetObjectCommand({
          Bucket: this.r2Context.bucketName,
          Key: cleanKey,
          Range: rangeHeader,
        });

        const s3Res = await this.r2Context.s3Client.send(command);

        res.setHeader('Accept-Ranges', 'bytes');
        if (s3Res.ContentType) {
          res.setHeader('Content-Type', s3Res.ContentType);
        }
        if (s3Res.ContentLength !== undefined) {
          res.setHeader('Content-Length', s3Res.ContentLength);
        }
        if (s3Res.ContentRange) {
          res.setHeader('Content-Range', s3Res.ContentRange);
        }
        if (s3Res.ETag) {
          res.setHeader('ETag', s3Res.ETag);
        }
        if (s3Res.LastModified) {
          res.setHeader('Last-Modified', s3Res.LastModified.toUTCString());
        }
        res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');

        const statusCode = s3Res.$metadata.httpStatusCode || (rangeHeader ? 206 : 200);
        res.status(statusCode);

        const bodyObj = s3Res.Body as {
          pipe?: (dest: Response) => void;
          destroy?: () => void;
          transformToByteArray?: () => Promise<Uint8Array>;
        } | undefined;
        if (bodyObj && typeof bodyObj.pipe === 'function') {
          req.on('close', () => {
            if (typeof bodyObj.destroy === 'function') {
              bodyObj.destroy();
            }
          });
          bodyObj.pipe(res);
          return;
        } else if (bodyObj && typeof bodyObj.transformToByteArray === 'function') {
          const bytes = await bodyObj.transformToByteArray();
          res.end(Buffer.from(bytes));
          return;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`[Stream Error] Không thể đọc file từ R2: ${cleanKey} - ${msg}`);
        return res.status(404).json({
          statusCode: 404,
          message: 'Không tìm thấy tệp media trên kho lưu trữ',
        });
      }
    }

    const r2PublicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');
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
    @UploadedFile() file: any,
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
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/confirm${userIdQuery}`, body,
      { ...headers, 'x-user-role': user.role });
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
    const params = new URLSearchParams();
    if (user?.user_id) params.set('userId', user.user_id);
    if (user?.role) params.set('userRole', String(user.role));
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return this.apiGatewayService.forwardRequest('media', 'DELETE', `/media/files/${id}${queryString}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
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

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo yêu cầu sinh giọng đọc TTS thành công')
  @Post('tts/generate')
  async generateTts(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('media', 'POST', `/media/tts/generate${userIdQuery}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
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

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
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

  @ResponseMessage('Tạo hoặc lấy audio luyện tập thành công')
  @Post('practice/audio/generate')
  async generatePracticeAudio(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('media', 'POST', '/media/practice/audio/generate', body, headers);
  }
}
