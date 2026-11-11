// Service quản lý ký hiệu ngữ âm IPA, đường dẫn âm thanh phát âm và cập nhật dữ liệu IPA.

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { IpaAdminQueryDto, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import {
  IpaSymbol,
  IpaSymbolDocument,
} from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import {
  UpdateIpaSymbolDto,
  IpaSymbolResponseDto,
} from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';

@Injectable()
export class IpaService {

  constructor(
    @InjectModel(IpaSymbol.name) private readonly ipaModel: Model<IpaSymbolDocument>,
  ) {}

  async getAllIpaSymbols(symbolType?: string): Promise<IpaSymbolResponseDto[]> {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (symbolType) filter.symbol_type = symbolType;

    const ipas = await this.ipaModel
      .find(filter)
      .sort({ symbol_type: 1, symbol: 1 })
      .exec();

    return ipas.map((ipa) => this.toResponseDto(ipa));
  }

  @ValidateObjectId()
  async getIpaSymbolById(id: string): Promise<IpaSymbolResponseDto> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('ID IPA không hợp lệ');
    const ipa = await this.ipaModel.findById(id).exec();
    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return this.toResponseDto(ipa);
  }

  @ValidateObjectId()
  async updateIpaSymbol(id: string, dto: UpdateIpaSymbolDto): Promise<IpaSymbolResponseDto> {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('ID IPA không hợp lệ');
    dto = validatedInput(UpdateIpaSymbolDto, dto);
    const { expected_revision, symbol: _symbol, ...fields } = dto;
    const updatePayload: Record<string, unknown> = { ...fields };
    for (const field of ['symbol_type', 'status', 'cefr_min_level', 'related_symbols']) {
      if (updatePayload[field] === null) throw new BadRequestException(`${field} không được null`);
    }
    for (const field of ['example_word', 'example_word_ipa']) {
      if (updatePayload[field] !== undefined) {
        if (typeof updatePayload[field] !== 'string' || !(updatePayload[field] as string).trim()) throw new BadRequestException(`${field} không được trống`);
        updatePayload[field] = (updatePayload[field] as string).trim();
      }
    }
    if (dto.related_symbols?.length) {
      const count = await this.ipaModel.countDocuments({ symbol: { $in: dto.related_symbols } }).exec();
      if (count !== dto.related_symbols.length) throw new BadRequestException('Âm liên quan không tồn tại');
    }
    if (dto.audio_url !== undefined) {
      updatePayload.audio_url = ipaMediaKey(dto.audio_url);
    }
    if (dto.audio_url_us !== undefined) {
      updatePayload.audio_url_us = ipaMediaKey(dto.audio_url_us);
    }
    if (dto.audio_url_uk !== undefined) {
      updatePayload.audio_url_uk = ipaMediaKey(dto.audio_url_uk);
    }
    if (dto.example_audio_url !== undefined) {
      updatePayload.example_audio_url = ipaMediaKey(dto.example_audio_url);
    }
    if (dto.example_audio_url_us !== undefined) {
      updatePayload.example_audio_url_us = ipaMediaKey(dto.example_audio_url_us);
    }
    if (dto.example_audio_url_uk !== undefined) {
      updatePayload.example_audio_url_uk = ipaMediaKey(dto.example_audio_url_uk);
    }

    const ipa = await this.ipaModel.findOneAndUpdate(
      { _id: id, ...revisionFilter(expected_revision) },
      { $set: updatePayload, $inc: { revision: 1 } },
      { new: true, runValidators: true },
    ).exec();

    if (!ipa) {
      if (await this.ipaModel.exists({ _id: id })) throw new ConflictException('Dữ liệu đã thay đổi. Hãy tải lại trước khi lưu.');
      throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    }
    return this.toResponseDto(ipa);
  }

  async listAdminSymbols(dto: IpaAdminQueryDto) {
    const fields = { symbol: 'text', symbol_type: 'enum', description_en: 'text', description_vi: 'text', example_word: 'text', example_word_ipa: 'text', related_symbols: 'text', cefr_min_level: 'enum', status: 'enum', created_at: 'date', updated_at: 'date', audio_url: 'media', audio_url_us: 'media', audio_url_uk: 'media', example_audio_url: 'media', example_audio_url_us: 'media', example_audio_url_uk: 'media' } as const;
    const { query, filter, sort } = ipaListQuery(dto, fields, ['symbol', 'description_en', 'description_vi', 'example_word']);
    const [items, total] = await Promise.all([
      this.ipaModel.find(filter).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).lean().exec(),
      this.ipaModel.countDocuments(filter).exec(),
    ]);
    return { items: items.map(item => ({ ...item, id: String(item._id), revision: item.revision || 0 })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }

  @ValidateObjectId()
  async getAdminSymbol(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('ID IPA không hợp lệ');
    const item = await this.ipaModel.findById(id).lean().exec();
    if (!item) throw new NotFoundException('Không tìm thấy ký hiệu IPA');
    return { ...item, id: String(item._id), revision: item.revision || 0 };
  }

  async getIpaSymbolBySymbol(symbol: string): Promise<IpaSymbolResponseDto | null> {
    const ipa = await this.ipaModel.findOne({ symbol, status: 'ACTIVE' }).exec();
    if (!ipa) return null;
    return this.toResponseDto(ipa);
  }

  private toResponseDto(ipa: any): IpaSymbolResponseDto {
    return {
      id: ipa._id.toString(),
      symbol: ipa.symbol,
      symbol_type: ipa.symbol_type,
      description_en: ipa.description_en,
      description_vi: ipa.description_vi,
      example_word: ipa.example_word,
      example_word_ipa: ipa.example_word_ipa,
      audio_url: ipa.audio_url || ipa.audio_url_us || ipa.audio_url_uk,
      audio_url_us: ipa.audio_url_us || ipa.audio_url,
      audio_url_uk: ipa.audio_url_uk || ipa.audio_url,
      example_audio_url: ipa.example_audio_url || ipa.example_audio_url_us || ipa.example_audio_url_uk,
      example_audio_url_us: ipa.example_audio_url_us || ipa.example_audio_url,
      example_audio_url_uk: ipa.example_audio_url_uk || ipa.example_audio_url,
      related_symbols: ipa.related_symbols || [],
      cefr_min_level: ipa.cefr_min_level,
      status: ipa.status,
    };
  }
}
