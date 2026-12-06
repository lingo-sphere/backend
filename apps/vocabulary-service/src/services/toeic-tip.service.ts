// Service quản lý mẹo và chiến thuật làm bài thi TOEIC cho Client & Admin.

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { ValidateObjectId } from '@libs/common/src';
import { ToeicTip, ToeicTipModel } from '../schemas/toeic-tip.schema';
import {
  CreateToeicTipAdminDto,
  UpdateToeicTipAdminDto,
  ToeicTipAdminQueryDto,
} from '../dto/toeic-tip-admin.dto';

@Injectable()
export class ToeicTipService {
  private readonly logger = new Logger(ToeicTipService.name);
  private readonly s3Client: S3Client | null = null;
  private readonly bucketName: string;

  constructor(
    @InjectModel(ToeicTip.name) private readonly toeicTipModel: ToeicTipModel,
    private readonly configService: ConfigService,
  ) {
    const accountId = this.configService.get<string>('r2.accountId');
    const accessKeyId = this.configService.get<string>('r2.accessKeyId');
    const secretAccessKey = this.configService.get<string>('r2.secretAccessKey');
    this.bucketName = this.configService.get<string>('r2.bucketName') || 'lingosphere-media';

    if (accountId && accessKeyId && secretAccessKey) {
      this.s3Client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    }
  }

  // =========================================================================
  // CLIENT APIS
  // =========================================================================

  async getAllTips(skill?: string, part?: string) {
    const filter: Record<string, unknown> = {
      is_published: true,
      isDeleted: { $ne: true },
    };
    if (skill && skill !== 'ALL') filter.skill = skill.toUpperCase();
    if (part && part !== 'ALL') filter.part = part.toUpperCase();
    return this.toeicTipModel.find(filter).sort({ order: 1, created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getTipById(id: string) {
    return this.readTip(id, true);
  }

  @ValidateObjectId()
  async getAdminTipById(id: string) {
    return this.readTip(id, false);
  }

  private async readTip(id: string, publishedOnly: boolean) {
    const tip = await this.toeicTipModel.findOne({ _id: id, ...(publishedOnly ? { is_published: true } : {}), isDeleted: { $ne: true } }).exec();
    if (!tip || tip.isDeleted) {
      throw new NotFoundException(`Không tìm thấy mẹo làm bài TOEIC với ID ${id}`);
    }
    return tip;
  }

  // =========================================================================
  // ADMIN APIS
  // =========================================================================

  async getAdminToeicTips(query: ToeicTipAdminQueryDto) {
    const { page = 1, limit = 20, search, skill, part, is_published } = query;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (search && search.trim()) {
      const keyword = search.trim();
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { summary: { $regex: escaped, $options: 'i' } },
        { content_markdown: { $regex: escaped, $options: 'i' } },
      ];
    }

    const skills = parseCsvFilter(skill).map((s) => s.toUpperCase());
    if (skills.length > 0) {
      filter.skill = toMongoStringFilter(skills);
    }

    const parts = parseCsvFilter(part).map((p) => p.toUpperCase());
    if (parts.length > 0) {
      filter.part = toMongoStringFilter(parts);
    }

    if (is_published !== undefined) {
      filter.is_published = is_published;
    }

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.toeicTipModel
        .find(filter)
        .sort({ order: 1, created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.toeicTipModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async createAdminToeicTip(dto: CreateToeicTipAdminDto) {
    return this.toeicTipModel.create({
      ...dto,
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
  }

  @ValidateObjectId()
  async updateAdminToeicTip(id: string, dto: UpdateToeicTipAdminDto) {
    const tip = await this.toeicTipModel.findById(id).exec();
    if (!tip || tip.isDeleted) {
      throw new NotFoundException(`Không tìm thấy mẹo làm bài TOEIC ID ${id}`);
    }

    const updated = await this.toeicTipModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...dto,
            updated_at: new Date(),
          },
        },
        { new: true }
      )
      .exec();

    return updated;
  }

  @ValidateObjectId()
  async togglePublishToeicTip(id: string, is_published: boolean) {
    const tip = await this.toeicTipModel.findById(id).exec();
    if (!tip || tip.isDeleted) {
      throw new NotFoundException(`Không tìm thấy mẹo làm bài TOEIC ID ${id}`);
    }

    tip.is_published = is_published;
    tip.updated_at = new Date();
    await tip.save();

    return tip;
  }

  @ValidateObjectId()
  async deleteToeicTip(id: string) {
    const tip = await this.toeicTipModel.findById(id).exec();
    if (!tip || tip.isDeleted) {
      throw new NotFoundException(`Không tìm thấy mẹo làm bài TOEIC ID ${id}`);
    }

    tip.isDeleted = true;
    tip.is_published = false;
    tip.updated_at = new Date();
    await tip.save();

    return { success: true, message: `Đã xóa mẹo làm bài: ${tip.title}` };
  }

  @ValidateObjectId()
  async uploadTipImage(id: string, file: Express.Multer.File) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Vui lòng chọn tệp hình ảnh để tải lên');
    }

    const tip = await this.toeicTipModel.findById(id).exec();
    if (!tip || tip.isDeleted) {
      throw new NotFoundException(`Không tìm thấy mẹo làm bài TOEIC ID ${id}`);
    }

    if (!this.s3Client) {
      throw new BadRequestException('Cloudflare R2 chưa được cấu hình');
    }

    const partKey = tip.part
      ? tip.part.toLowerCase().replace('_', '-')
      : tip.skill.toLowerCase();
    const storageKey = `vocabulary/toeic-tips/${partKey}.jpg`;
    const relativeFilePath = `/${storageKey}`;

    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: storageKey,
          Body: file.buffer,
          ContentType: file.mimetype || 'image/jpeg',
          CacheControl: 'public, max-age=31536000, immutable',
        })
      );

      tip.image_url = relativeFilePath;
      tip.updated_at = new Date();
      await tip.save();

      return {
        success: true,
        image_url: relativeFilePath,
        storage_key: storageKey,
      };
    } catch (err: any) {
      this.logger.error(`Lỗi tải ảnh Tip lên R2: ${err.message}`, err.stack);
      throw new BadRequestException(`Không thể tải ảnh lên kho lưu trữ R2: ${err.message}`);
    }
  }
}
