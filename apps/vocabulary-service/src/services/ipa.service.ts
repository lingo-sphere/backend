// Service quản lý ký hiệu ngữ âm IPA, đường dẫn âm thanh phát âm và cập nhật dữ liệu IPA.

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { normalizeToRelativePath, ValidateObjectId } from '@libs/common/src';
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
  private readonly logger = new Logger(IpaService.name);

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
    const ipa = await this.ipaModel.findById(id).exec();
    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return this.toResponseDto(ipa);
  }

  @ValidateObjectId()
  async updateIpaSymbol(id: string, dto: UpdateIpaSymbolDto): Promise<IpaSymbolResponseDto> {
    const updatePayload: Record<string, unknown> = { ...dto };
    if (dto.audio_url !== undefined) {
      updatePayload.audio_url = normalizeToRelativePath(dto.audio_url) || undefined;
    }
    if (dto.audio_url_us !== undefined) {
      updatePayload.audio_url_us = normalizeToRelativePath(dto.audio_url_us) || undefined;
    }
    if (dto.audio_url_uk !== undefined) {
      updatePayload.audio_url_uk = normalizeToRelativePath(dto.audio_url_uk) || undefined;
    }
    if (dto.example_audio_url !== undefined) {
      updatePayload.example_audio_url = normalizeToRelativePath(dto.example_audio_url) || undefined;
    }
    if (dto.example_audio_url_us !== undefined) {
      updatePayload.example_audio_url_us = normalizeToRelativePath(dto.example_audio_url_us) || undefined;
    }
    if (dto.example_audio_url_uk !== undefined) {
      updatePayload.example_audio_url_uk = normalizeToRelativePath(dto.example_audio_url_uk) || undefined;
    }

    const ipa = await this.ipaModel.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true },
    ).exec();

    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return this.toResponseDto(ipa);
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
