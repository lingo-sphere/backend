import { BadRequestException } from '@nestjs/common';
import { LexicalService } from './services/lexical.service';
import { VocabularyServiceController } from './vocabulary-service.controller';

describe('vocabulary bulk import', () => {
  describe('LexicalService.bulkImport', () => {
    function createService(existingMap: Record<string, any> = {}) {
      const vocabularyModel: any = {
        findOne: jest.fn((query: any) => ({
          lean: () => ({
            exec: async () => existingMap[query.wl] || null,
          }),
        })),
      };
      const service = new LexicalService(
        vocabularyModel,
        {} as any,
        {} as any,
        {} as any,
      );
      jest.spyOn(service, 'create').mockImplementation(async (dto: any) => ({
        id: `id-${dto.w}`,
        word: dto.w,
        cefr_level: dto.l || dto.cefr_level || 'B1',
        audio_url_us: dto.audio_url_us || '',
        audio_url_uk: dto.audio_url_uk || '',
      }));
      return { service, vocabularyModel };
    }

    it('rejects empty items array', async () => {
      const { service } = createService();
      await expect(service.bulkImport([])).rejects.toThrow(BadRequestException);
    });

    it('imports valid items, skips duplicates, and reports invalid rows', async () => {
      const { service } = createService({
        existing: { _id: '1', wl: 'existing', a: true },
      });

      const res = await service.bulkImport([
        {
          word: 'resilient',
          cefr_level: 'B2',
          meanings: [{ part_of_speech: 'adjective', definition_vi: 'Kiên cường' }],
        },
        {
          word: 'existing',
          meanings: [{ part_of_speech: 'noun', definition_vi: 'Đã tồn tại' }],
        },
        {
          word: '',
          meanings: [{ part_of_speech: 'noun', definition_vi: 'Thiếu từ' }],
        },
        {
          word: 'nodef',
          meanings: [{ part_of_speech: 'noun', definition_vi: '' }],
        },
      ]);

      expect(res.total).toBe(4);
      expect(res.success).toBe(1);
      expect(res.duplicate).toBe(1);
      expect(res.failed).toBe(2);
      expect(res.createdItems).toEqual([
        {
          id: 'id-resilient',
          word: 'resilient',
          cefr_level: 'B2',
          needs_audio_us: true,
          needs_audio_uk: true,
        },
      ]);
      expect(service.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('VocabularyServiceController.bulkImportLexicalItems', () => {
    it('auto-generates US and UK audio for created items', async () => {
      const vocabularyService = {
        bulkImportLexicalItems: jest.fn().mockResolvedValue({
          total: 2,
          success: 2,
          duplicate: 0,
          failed: 0,
          createdItems: [
            { id: '1', word: 'resilient', cefr_level: 'B2', needs_audio_us: true, needs_audio_uk: true },
            { id: '2', word: 'ready', cefr_level: 'A2', needs_audio_us: false, needs_audio_uk: true },
          ],
          errors: [],
        }),
      };
      const controller = Object.assign(Object.create(VocabularyServiceController.prototype), {
        vocabularyService,
      });
      const audioSpy = jest.spyOn(controller, 'autoGenerateAudio').mockResolvedValue({ success: true });

      const result = await controller.bulkImportLexicalItems({
        items: [{}, {}],
        auto_generate_audio: true,
      });

      expect(result).toEqual({
        total: 2,
        success: 2,
        duplicate: 0,
        failed: 0,
        errors: [],
      });
      expect(audioSpy).toHaveBeenCalledTimes(3);
      expect(audioSpy).toHaveBeenCalledWith({
        lexical_item_id: '1',
        word: 'resilient',
        accent: 'us',
        cefr_level: 'B2',
      });
      expect(audioSpy).toHaveBeenCalledWith({
        lexical_item_id: '1',
        word: 'resilient',
        accent: 'uk',
        cefr_level: 'B2',
      });
      expect(audioSpy).toHaveBeenCalledWith({
        lexical_item_id: '2',
        word: 'ready',
        accent: 'uk',
        cefr_level: 'A2',
      });
    });
  });
});
