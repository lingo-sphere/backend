// Service quản lý các chủ điểm ngữ pháp và ví dụ minh họa ngữ pháp.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { GrammarPoint, GrammarPointModel } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import { GrammarExample, GrammarExampleModel } from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';

@Injectable()
export class GrammarService {
  constructor(
    @InjectModel(GrammarPoint.name) private readonly grammarModel: GrammarPointModel,
    @InjectModel(GrammarExample.name) private readonly grammarExampleModel: GrammarExampleModel,
  ) {}

  async createGrammarPoint(dto: CreateGrammarPointDto) {
    const { name_en, name_vi, slug, grammar_type, cefr_level, description_en, description_vi, rule_en, rule_vi, structure_form, usage_notes, common_mistakes } = dto;
    return this.grammarModel.create({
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
      display_order: 0,
      is_featured: false,
      status: 'ACTIVE',
    });
  }

  async getAllGrammarPoints(grammarType?: string, cefrLevel?: string, isFeatured?: boolean) {
    const filter: Record<string, unknown> = { is_published: true };
    if (grammarType) filter.category = grammarType;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (isFeatured !== undefined) filter.is_featured = isFeatured;
    return this.grammarModel.find(filter).sort({ toeic_relevance: -1 }).exec();
  }

  @ValidateObjectId()
  async getGrammarPointById(id: string) {
    const [point, examples] = await Promise.all([
      this.grammarModel.findById(id).exec(),
      this.grammarExampleModel.find({ grammar_point_id: id }).exec(),
    ]);
    if (!point) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ${id}`);
    return { ...point.toObject(), grammar_examples: examples };
  }

  async getGrammarPointBySlug(slug: string) {
    const point = await this.grammarModel.findOne({ slug }).exec();
    if (!point) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp với slug ${slug}`);
    const examples = await this.grammarExampleModel.find({ grammar_point_id: point._id }).exec();
    return { ...point.toObject(), grammar_examples: examples };
  }
}
