// Service quản lý các chủ điểm ngữ pháp và ví dụ minh họa ngữ pháp cho Client & Admin.

import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { ValidateObjectId } from '@libs/common/src';
import { GrammarPoint, GrammarPointModel } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import { GrammarExample, GrammarExampleModel } from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';
import {
  CreateGrammarPointAdminDto,
  UpdateGrammarPointAdminDto,
  GrammarAdminQueryDto,
} from '@apps/vocabulary-service/src/dto/grammar-point-admin.dto';

@Injectable()
export class GrammarService {
  private readonly logger = new Logger(GrammarService.name);
  private readonly s3Client: S3Client | null = null;
  private readonly bucketName: string;

  constructor(
    @InjectModel(GrammarPoint.name) private readonly grammarModel: GrammarPointModel,
    @InjectModel(GrammarExample.name) private readonly grammarExampleModel: GrammarExampleModel,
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

  async createGrammarPoint(dto: CreateGrammarPointDto) {
    const {
      name_en,
      name_vi,
      slug,
      grammar_type,
      cefr_level,
      description_en,
      description_vi,
      rule_en,
      rule_vi,
      structure_form,
      usage_notes,
      common_mistakes,
    } = dto;
    return this.grammarModel.create({
      title_en: name_en,
      title_vi: name_vi,
      name_en,
      name_vi,
      slug,
      category: grammar_type,
      cefr_level,
      description_en,
      description_vi,
      rule_en,
      rule_vi,
      structure_form,
      usage_notes,
      common_mistakes,
      display_order: 0,
      is_featured: false,
      is_published: true,
      status: 'ACTIVE',
    });
  }

  async getAllGrammarPoints(grammarType?: string, cefrLevel?: string, isFeatured?: boolean) {
    const filter: Record<string, unknown> = {
      is_published: true,
      isDeleted: { $ne: true },
    };
    const types = parseCsvFilter(grammarType);
    if (types.length > 0) filter.category = toMongoStringFilter(types);
    const levels = parseCsvFilter(cefrLevel);
    if (levels.length > 0) filter.cefr_level = toMongoStringFilter(levels);
    if (isFeatured !== undefined) filter.is_featured = isFeatured;
    return this.grammarModel.find(filter).sort({ toeic_relevance: -1, created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getGrammarPointById(id: string) {
    return this.readGrammarPoint(id, true);
  }

  @ValidateObjectId()
  async getAdminGrammarPointById(id: string) {
    return this.readGrammarPoint(id, false);
  }

  private async readGrammarPoint(id: string, publishedOnly: boolean) {
    const point = await this.grammarModel.findOne({ _id: id, ...(publishedOnly ? { is_published: true } : {}), isDeleted: { $ne: true } }).exec();
    if (!point || point.isDeleted) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ${id}`);
    const examples = await this.grammarExampleModel.find({ grammar_point_id: id }).exec();
    return { ...point.toObject(), grammar_examples: examples };
  }

  async getGrammarPointBySlug(slug: string) {
    const point = await this.grammarModel.findOne({ slug, is_published: true, isDeleted: { $ne: true } }).exec();
    if (!point) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp với slug ${slug}`);
    const examples = await this.grammarExampleModel.find({ grammar_point_id: point._id }).exec();
    return { ...point.toObject(), grammar_examples: examples };
  }

  // =========================================================================
  // ADMIN APIS
  // =========================================================================

  async getAdminGrammarPoints(query: GrammarAdminQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      category,
      cefr_level,
      is_published,
      is_featured,
    } = query;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (search && search.trim()) {
      const keyword = search.trim();
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title_en: { $regex: escaped, $options: 'i' } },
        { title_vi: { $regex: escaped, $options: 'i' } },
        { slug: { $regex: escaped, $options: 'i' } },
        { structure_form: { $regex: escaped, $options: 'i' } },
      ];
    }

    const categories = parseCsvFilter(category);
    if (categories.length > 0) {
      filter.category = toMongoStringFilter(categories);
    }

    const cefrLevels = parseCsvFilter(cefr_level);
    if (cefrLevels.length > 0) {
      filter.cefr_level = toMongoStringFilter(cefrLevels);
    }

    if (is_published !== undefined) {
      filter.is_published = is_published;
    }

    if (is_featured !== undefined) {
      filter.is_featured = is_featured;
    }

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.grammarModel
        .find(filter)
        .sort({ toeic_relevance: -1, created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.grammarModel.countDocuments(filter).exec(),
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

  async createAdminGrammarPoint(dto: CreateGrammarPointAdminDto) {
    const existing = await this.grammarModel.findOne({ slug: dto.slug, isDeleted: { $ne: true } }).exec();
    if (existing) {
      throw new ConflictException(`Slug "${dto.slug}" đã được sử dụng bởi một chủ điểm ngữ pháp khác.`);
    }

    return this.grammarModel.create({
      ...dto,
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
  }

  @ValidateObjectId()
  async updateAdminGrammarPoint(id: string, dto: UpdateGrammarPointAdminDto) {
    const point = await this.grammarModel.findById(id).exec();
    if (!point || point.isDeleted) {
      throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ID ${id}`);
    }

    if (dto.slug && dto.slug !== point.slug) {
      const existing = await this.grammarModel.findOne({
        slug: dto.slug,
        _id: { $ne: id },
        isDeleted: { $ne: true },
      }).exec();
      if (existing) {
        throw new ConflictException(`Slug "${dto.slug}" đã được sử dụng bởi một chủ điểm khác.`);
      }
    }

    const updated = await this.grammarModel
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
  async togglePublishGrammarPoint(id: string, is_published: boolean) {
    const updated = await this.grammarModel
      .findByIdAndUpdate(
        id,
        { $set: { is_published, updated_at: new Date() } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated || updated.isDeleted) {
      throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ID ${id}`);
    }

    return updated;
  }

  @ValidateObjectId()
  async deleteGrammarPoint(id: string) {
    const point = await this.grammarModel.findById(id).exec();
    if (!point || point.isDeleted) {
      throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ID ${id}`);
    }

    point.isDeleted = true;
    point.is_published = false;
    point.updated_at = new Date();
    await point.save();

    return { success: true, message: `Đã xóa chủ điểm ngữ pháp ${point.title_vi || point.title_en}` };
  }

  @ValidateObjectId()
  async uploadGrammarImage(id: string, file: Express.Multer.File) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Vui lòng chọn tệp hình ảnh để tải lên');
    }

    const point = await this.grammarModel.findById(id).exec();
    if (!point || point.isDeleted) {
      throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ID ${id}`);
    }

    if (!this.s3Client) {
      throw new BadRequestException('Cloudflare R2 chưa được cấu hình');
    }

    const storageKey = `vocabulary/grammar/${point.slug}.jpg`;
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

      point.image_url = relativeFilePath;
      point.updated_at = new Date();
      await point.save();

      return {
        success: true,
        image_url: relativeFilePath,
        storage_key: storageKey,
      };
    } catch (err: any) {
      this.logger.error(`Lỗi tải ảnh lên R2: ${err.message}`, err.stack);
      throw new BadRequestException(`Không thể tải ảnh lên kho lưu trữ R2: ${err.message}`);
    }
  }
}
