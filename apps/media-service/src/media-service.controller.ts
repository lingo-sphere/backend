import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { IUser, ResponseMessage, Roles, User, UserRole } from '@libs/common/src';

@Controller('media')
export class MediaServiceController {
  constructor(private readonly mediaServiceService: MediaServiceService) {}

  @Get()
  getHello(): string {
    return this.mediaServiceService.getHello();
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tải lên file media lên Cloudflare R2 thành công')
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadMediaDto,
    @User() user: IUser,
  ) {
    return this.mediaServiceService.uploadFile(file, user?.user_id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo URL tải lên trực tiếp Cloudflare R2 thành công')
  @Post('presigned-url')
  async getPresignedUploadUrl(
    @Body() dto: PresignedUploadDto,
    @User() user: IUser,
  ) {
    return this.mediaServiceService.getPresignedUploadUrl(dto, user?.user_id);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy thông tin dung lượng sử dụng Cloudflare R2 thành công')
  @Get('storage-usage')
  async getStorageUsage() {
    return this.mediaServiceService.getStorageUsage();
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa file media thành công')
  @Delete(':id')
  async deleteFile(@Param('id') id: string) {
    return this.mediaServiceService.deleteFile(id);
  }
}
