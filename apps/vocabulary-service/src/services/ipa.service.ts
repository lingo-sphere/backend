/**
 * @file ipa.service.ts
 * @description Service quản lý IPA symbols
 * Audio URLs là direct R2 paths - frontend tự ghép với R2_BASE_URL
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ValidateObjectId } from '@libs/common/src';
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

  /**
   * Lấy tất cả IPA symbols
   */
  async getAllIpaSymbols(symbolType?: string): Promise<IpaSymbolResponseDto[]> {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (symbolType) filter.symbol_type = symbolType;

    const ipas = await this.ipaModel
      .find(filter)
      .sort({ symbol_type: 1, symbol: 1 })
      .exec();

    return ipas.map((ipa) => this.toResponseDto(ipa));
  }

  /**
   * Lấy IPA symbol theo ID
   */
  @ValidateObjectId()
  async getIpaSymbolById(id: string): Promise<IpaSymbolResponseDto> {
    const ipa = await this.ipaModel.findById(id).exec();
    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return this.toResponseDto(ipa);
  }

  /**
   * Cập nhật IPA symbol
   */
  @ValidateObjectId()
  async updateIpaSymbol(id: string, dto: UpdateIpaSymbolDto): Promise<IpaSymbolResponseDto> {
    const ipa = await this.ipaModel.findByIdAndUpdate(
      id,
      { $set: dto },
      { new: true },
    ).exec();

    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return this.toResponseDto(ipa);
  }

  /**
   * Lấy IPA theo symbol string (cho lookup nhanh)
   */
  async getIpaSymbolBySymbol(symbol: string): Promise<IpaSymbolResponseDto | null> {
    const ipa = await this.ipaModel.findOne({ symbol, status: 'ACTIVE' }).exec();
    if (!ipa) return null;
    return this.toResponseDto(ipa);
  }

  /**
   * Convert document sang response DTO
   */
  private toResponseDto(ipa: any): IpaSymbolResponseDto {
    return {
      id: ipa._id.toString(),
      symbol: ipa.symbol,
      symbol_type: ipa.symbol_type,
      description_en: ipa.description_en,
      description_vi: ipa.description_vi,
      example_word: ipa.example_word,
      example_word_ipa: ipa.example_word_ipa,
      audio_url: ipa.audio_url,
      example_audio_url: ipa.example_audio_url,
      related_symbols: ipa.related_symbols || [],
      cefr_min_level: ipa.cefr_min_level,
      status: ipa.status,
    };
  }
}
