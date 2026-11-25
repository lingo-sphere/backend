import { SpeakingPracticeService } from './speaking-practice.service';

describe('speaking list lookup scheduling', () => {
  it('preserves order and labels, reuses identical lookups per request, and observes changes on the next request', async () => {
    const rows = [
      { title: 'one', target_phonetics_knowledge_ids: ['a'] },
      { title: 'two', target_phonetics_knowledge_ids: ['a'] },
      { title: 'three', target_phonetics_knowledge_ids: ['b'] },
      { title: 'four', target_phonetics_knowledge_ids: [] },
    ];
    let version = 1;
    const targetOptions = jest.fn(async (_kind: string, input: { ids: string }) => ({
      items: [{ value: input.ids, label_en: `${input.ids}-${version}` }, { value: 'other', label_en: 'ignored' }],
    }));
    const ctx = { speakingModel: { find: jest.fn(() => ({ sort: () => ({ lean: async () => rows }) })) },
      speakingAdminService: { targetOptions } };
    const list = () => SpeakingPracticeService.prototype.getAllSpeakingExercises.call(ctx as any);
    expect((await list()).map(x => [x.title, x.target_phonetics_labels])).toEqual([
      ['one', ['a-1']], ['two', ['a-1']], ['three', ['b-1']], ['four', []],
    ]);
    expect(targetOptions).toHaveBeenCalledTimes(2);
    version = 2;
    expect((await list())[0].target_phonetics_labels).toEqual(['a-2']);
    expect(targetOptions).toHaveBeenCalledTimes(4);
  });

  it('limits concurrent target lookups to four', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ target_phonetics_knowledge_ids: [`id${i}`] }));
    let active = 0, peak = 0;
    const targetOptions = jest.fn(async () => {
      active++; peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 1));
      active--;
      return { items: [] };
    });
    const ctx = { speakingModel: { find: () => ({ sort: () => ({ lean: async () => rows }) }) }, speakingAdminService: { targetOptions } };
    await SpeakingPracticeService.prototype.getAllSpeakingExercises.call(ctx as any);
    expect(peak).toBeLessThanOrEqual(4);
    expect(targetOptions).toHaveBeenCalledTimes(12);
  });
});
