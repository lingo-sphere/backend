// Kiểm thử chính sách lưu trữ tối thiểu 24 giờ cho các tác vụ tự động xóa dữ liệu.

describe('Data Retention Policy (>= 24 Hours Rule)', () => {
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  const TWENTY_FOUR_HOURS_SECONDS = 86400;

  describe('Search History Retention Filter', () => {
    it('should NOT select records created less than 24 hours ago for deletion', () => {
      const now = Date.now();
      const cutoffTime = new Date(now - TWENTY_FOUR_HOURS_MS);

      const records = [
        { id: '1', created_at: new Date(now - 1 * 60 * 1000) },
        { id: '2', created_at: new Date(now - 60 * 60 * 1000) },
        { id: '3', created_at: new Date(now - 12 * 60 * 60 * 1000) },
        { id: '4', created_at: new Date(now - 23 * 60 * 60 * 1000 - 59 * 60 * 1000) },
        { id: '5', created_at: new Date(now - 24 * 60 * 60 * 1000 - 1000) },
        { id: '6', created_at: new Date(now - 48 * 60 * 60 * 1000) },
      ];

      const eligibleForDeletion = records.filter((r) => r.created_at < cutoffTime);

      expect(eligibleForDeletion.map((r) => r.id)).toEqual(['5', '6']);
    });
  });

  describe('AI Cache TTL Enforcement', () => {
    it('should enforce minimum 86400 seconds (24h) TTL even if smaller value is requested', () => {
      const enforceTtl = (requestedTtl: number) => Math.max(TWENTY_FOUR_HOURS_SECONDS, requestedTtl);

      expect(enforceTtl(300)).toBe(86400);
      expect(enforceTtl(3600)).toBe(86400);
      expect(enforceTtl(43200)).toBe(86400);
      expect(enforceTtl(86400)).toBe(86400);
      expect(enforceTtl(172800)).toBe(172800);
    });
  });

  describe('User Skill Daily Stats Retention', () => {
    it('should enforce minimum 1 day retention even if smaller daysToKeep is passed', () => {
      const getSafeCutoffDate = (daysToKeep: number, baseDate: Date) => {
        const safeDaysToKeep = Math.max(1, daysToKeep);
        const cutoff = new Date(baseDate.getTime() - safeDaysToKeep * TWENTY_FOUR_HOURS_MS);
        return cutoff.toISOString().split('T')[0];
      };

      const now = new Date('2026-10-30T12:00:00.000Z');
      expect(getSafeCutoffDate(0, now)).toBe('2026-10-29');
      expect(getSafeCutoffDate(-5, now)).toBe('2026-10-29');
      expect(getSafeCutoffDate(90, now)).toBe('2026-08-01');
    });
  });

  describe('Idempotency Key TTL', () => {
    it('should enforce at least 24 hours (86400 seconds) for event deduplication', () => {
      const getSafeTtl = (ttlSeconds: number) => Math.max(TWENTY_FOUR_HOURS_SECONDS, ttlSeconds);

      expect(getSafeTtl(60)).toBe(86400);
      expect(getSafeTtl(1800)).toBe(86400);
      expect(getSafeTtl(86400)).toBe(86400);
      expect(getSafeTtl(100000)).toBe(100000);
    });
  });

  describe('Orphaned Temp Media Cleanup Cutoff', () => {
    it('should verify that media cleanup cutoff strictly respects 24 hours UTC', () => {
      const now = new Date('2026-10-31T02:00:00.000Z');
      const cutoffTime = new Date(now.getTime() - TWENTY_FOUR_HOURS_MS);

      const files = [
        { key: 'temp/1.jpg', created_at: new Date('2026-10-30T10:00:00.000Z') },
        { key: 'temp/2.jpg', created_at: new Date('2026-10-30T02:00:00.000Z') },
        { key: 'temp/3.jpg', created_at: new Date('2026-10-30T01:59:59.000Z') },
        { key: 'temp/4.jpg', created_at: new Date('2026-10-29T02:00:00.000Z') },
      ];

      const toDelete = files.filter((f) => f.created_at < cutoffTime);
      expect(toDelete.map((f) => f.key)).toEqual(['temp/3.jpg', 'temp/4.jpg']);
    });
  });
});

