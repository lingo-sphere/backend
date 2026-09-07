// Service quản lý các bộ sưu tập đa phương tiện và nhóm các tệp media.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { MediaCollection, MediaCollectionModel } from '@apps/media-service/src/schemas/media-collection.schema';
import { MediaCollectionFile, MediaCollectionFileModel } from '@apps/media-service/src/schemas/media-collection-file.schema';
import { AddFilesToCollectionDto, CreateMediaCollectionDto } from '@apps/media-service/src/dto/media-collection.dto';

@Injectable()
export class MediaCollectionService {
  constructor(
    @InjectModel(MediaCollection.name) private readonly collectionModel: MediaCollectionModel,
    @InjectModel(MediaCollectionFile.name) private readonly collectionFileModel: MediaCollectionFileModel,
  ) {}

  async createCollection(dto: CreateMediaCollectionDto, userId?: string) {
    const { name, description, collection_type, reference_id, cover_media_id, is_public, tags } = dto;
    return this.collectionModel.create({
      name,
      description,
      collection_type,
      reference_id,
      cover_media_id,
      is_public: is_public !== undefined ? is_public : true,
      tags: tags,
      created_by: userId,
      is_active: true,
    });
  }

  async getAllCollections(collectionType?: string) {
    const filter: Record<string, unknown> = { is_active: true };
    if (collectionType) filter.collection_type = collectionType;
    return this.collectionModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getCollectionById(id: string) {
    const collection = await this.collectionModel.findById(id);
    if (!collection) {
      throw new NotFoundException(`Không tìm thấy bộ sưu tập cho ID: ${id}`);
    }

    const files = await this.collectionFileModel
      .find({ collection_id: id })
      .populate('media_id')
      .sort({ order_index: 1 })
      .exec();

    return {
      collection,
      files,
    };
  }

  @ValidateObjectId()
  async addFilesToCollection(collectionId: string, dto: AddFilesToCollectionDto, userId?: string) {
    const { files } = dto;
    const collection = await this.collectionModel.findById(collectionId);
    if (!collection) {
      throw new NotFoundException(`Không tìm thấy bộ sưu tập cho ID: ${collectionId}`);
    }

    for (const item of files) {
      await this.collectionFileModel.findOneAndUpdate(
        { collection_id: collectionId, media_id: item.media_id },
        { $set: { order_index: item.order_index, added_by: userId } },
        { upsert: true, new: true },
      );
    }

    const count = await this.collectionFileModel.countDocuments({ collection_id: collectionId });
    collection.total_files = count;
    await collection.save();

    return {
      message: `Đã thêm ${files.length} file vào bộ sưu tập thành công`,
      total_files: count,
    };
  }
}
