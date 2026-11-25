import { SpeakingAdminService } from './speaking-admin.service';

describe('request-scoped speaking target lookups', () => {
  it('shares only repeated default and legacy lookups within one request', async () => {
    const defaultRows = [{ _id: 'default-id', code: 'default', name_en: 'Default' }];
    const find = jest.fn((filter: any) => filter.$or
      ? { toArray: async () => [] }
      : { sort: () => ({ limit: () => ({ toArray: async () => defaultRows }) }) });
    const exists = jest.fn(() => ({ exec: async () => ({ _id: 'exercise' }) }));
    const service = new SpeakingAdminService({ db: { collection: () => ({ find }) }, exists } as any, {} as any, {} as any);
    const context = {};
    const [first, second] = await Promise.all([
      service.targetOptions('phonetics', { ids: 'legacy-a,legacy-b' }, context),
      service.targetOptions('phonetics', { ids: 'legacy-a,legacy-c' }, context),
    ]);
    expect(first.items.find((x: any) => x.value === 'legacy-a')).toEqual({ value: 'legacy-a', unavailable: true });
    expect(second.items.find((x: any) => x.value === 'default')).toMatchObject({ label_en: 'Default' });
    expect(find).toHaveBeenCalledTimes(3); // one default plus one selected query per group
    expect(exists).toHaveBeenCalledTimes(3); // shared legacy-a checked once
    defaultRows[0].name_en = 'Changed';
    const next = await service.targetOptions('phonetics', { ids: 'legacy-a' }, {});
    expect(next.items.find((x: any) => x.value === 'default')).toMatchObject({ label_en: 'Changed' });
    expect(find).toHaveBeenCalledTimes(5);
  });
});
