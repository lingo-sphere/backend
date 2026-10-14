import {
  computePhonemeMastery,
  detectPhonemePosition,
  calculateDiminishingScore,
  createDefaultEvidenceStats,
} from './ipa-mastery-calculator';

describe('IpaMasteryCalculator', () => {
  describe('detectPhonemePosition', () => {
    it('should detect INITIAL position correctly from IPA or word', () => {
      expect(detectPhonemePosition('/p/', 'pen', '/pen/')).toBe('INITIAL');
      expect(detectPhonemePosition('/t/', 'tea', '/tiː/')).toBe('INITIAL');
    });

    it('should detect FINAL position correctly', () => {
      expect(detectPhonemePosition('/t/', 'cat', '/kæt/')).toBe('FINAL');
      expect(detectPhonemePosition('/p/', 'stop', '/stɒp/')).toBe('FINAL');
    });

    it('should detect MEDIAL position correctly', () => {
      expect(detectPhonemePosition('/t/', 'water', '/ˈwɔːtər/')).toBe('MEDIAL');
      expect(detectPhonemePosition('/p/', 'happy', '/ˈhæpi/')).toBe('MEDIAL');
    });
  });

  describe('calculateDiminishingScore', () => {
    it('returns 0 for 0 effective count or 0 accuracy', () => {
      expect(calculateDiminishingScore(0, 1.0)).toBe(0);
      expect(calculateDiminishingScore(5, 0)).toBe(0);
    });

    it('grows with diminishing returns', () => {
      const s1 = calculateDiminishingScore(1, 1.0, 0.12);
      const s3 = calculateDiminishingScore(3, 1.0, 0.12);
      const s10 = calculateDiminishingScore(10, 1.0, 0.12);
      const s30 = calculateDiminishingScore(30, 1.0, 0.12);

      expect(s1).toBeGreaterThan(0);
      expect(s3).toBeGreaterThan(s1);
      expect(s10).toBeGreaterThan(s3);
      expect(s30).toBeGreaterThan(s10);
      expect(s30).toBeLessThanOrEqual(100);
      // Verify diminishing rate: increase from 10 to 30 is much smaller than 0 to 10
      expect(s10 - s1).toBeGreaterThan(s30 - s10);
    });
  });

  describe('Scenario 1: New phoneme, 1 question correct (Minimal Pair)', () => {
    it('starts with zero baseline and gives 1-3% mastery, NOT 50%+', () => {
      const result = computePhonemeMastery('/iː/', undefined, {
        exerciseType: 'MINIMAL_PAIR_LISTEN',
        isCorrect: true,
        contextWord: 'sheep',
        targetIpa: '/ʃiːp/',
      });

      expect(result.mastery_score).toBeGreaterThan(0);
      expect(result.mastery_score).toBeLessThanOrEqual(4);
      expect(result.perception_score).toBeGreaterThan(0);
      expect(result.recognition_score).toBe(0);
      expect(result.production_score).toBe(0);
      expect(result.status).toBe('WEAK');
    });
  });

  describe('Scenario 2: 3 questions correct in 1 session', () => {
    it('shows gradual initial progress without jumping high', () => {
      let stats = createDefaultEvidenceStats();
      let res = computePhonemeMastery('/iː/', stats, {
        exerciseType: 'MINIMAL_PAIR_LISTEN',
        isCorrect: true,
        contextWord: 'sheep',
        targetIpa: '/ʃiːp/',
      });
      stats = res.evidence_stats;

      res = computePhonemeMastery('/iː/', stats, {
        exerciseType: 'MINIMAL_PAIR_LISTEN',
        isCorrect: true,
        contextWord: 'eat',
        targetIpa: '/iːt/',
      });
      stats = res.evidence_stats;

      res = computePhonemeMastery('/iː/', stats, {
        exerciseType: 'PHONEME_LISTEN',
        isCorrect: true,
        contextWord: 'bee',
        targetIpa: '/biː/',
      });

      expect(res.mastery_score).toBeGreaterThanOrEqual(2);
      expect(res.mastery_score).toBeLessThanOrEqual(8);
      expect(res.perception_score).toBeGreaterThan(15);
    });
  });

  describe('Scenario 3: Anti-Farming - 10 questions correct of only Minimal Pairs', () => {
    it('caps mastery score below 15% because user lacks recognition and production', () => {
      let stats = createDefaultEvidenceStats();
      let res = null as any;

      for (let i = 0; i < 10; i++) {
        res = computePhonemeMastery('/p/', stats, {
          exerciseType: 'MINIMAL_PAIR_LISTEN',
          isCorrect: true,
          contextWord: `word${i % 3}`,
        });
        stats = res.evidence_stats;
      }

      // Perception is high
      expect(res.perception_score).toBeGreaterThanOrEqual(40);
      // But overall mastery is capped by single type penalty
      expect(res.mastery_score).toBeLessThanOrEqual(15);
    });
  });

  describe('Scenario 4: High perception but fails production', () => {
    it('reflects production failures in lower overall mastery and status', () => {
      let stats = createDefaultEvidenceStats();
      let res = null as any;

      // 5 perception correct
      for (let i = 0; i < 5; i++) {
        res = computePhonemeMastery('/θ/', stats, {
          exerciseType: 'MINIMAL_PAIR_LISTEN',
          isCorrect: true,
          contextWord: `think_${i}`,
        });
        stats = res.evidence_stats;
      }

      // 5 production attempts, all incorrect
      for (let i = 0; i < 5; i++) {
        res = computePhonemeMastery(
          '/θ/',
          stats,
          {
            exerciseType: 'WORD_RECORD',
            isCorrect: false,
            contextWord: `thick_${i}`,
          },
          [{ result: 'INCORRECT' }, { result: 'INCORRECT' }, { result: 'INCORRECT' }],
        );
        stats = res.evidence_stats;
      }

      expect(res.perception_score).toBeGreaterThan(25);
      expect(res.production_score).toBe(0);
      expect(res.mastery_score).toBeLessThan(25);
      expect(['WEAK', 'CRITICAL', 'DEVELOPING']).toContain(res.status);
    });
  });

  describe('Scenario 5: Multi-day practice across all types achieving MASTERED', () => {
    it('allows reaching MASTERED (>= 85%) with thorough multi-day practice and high accuracy', () => {
      let stats = createDefaultEvidenceStats();
      let res = null as any;

      const words = [
        { word: 'pen', ipa: '/pen/' },
        { word: 'open', ipa: '/ˈəʊpən/' },
        { word: 'stop', ipa: '/stɒp/' },
        { word: 'pie', ipa: '/paɪ/' },
        { word: 'apple', ipa: '/ˈæpl/' },
        { word: 'cap', ipa: '/kæp/' },
      ];

      const dates = [new Date('2026-10-01'), new Date('2026-10-02'), new Date('2026-10-03')];

      for (let day = 0; day < 3; day++) {
        const currentDate = dates[day];
        for (const item of words) {
          // Perception
          res = computePhonemeMastery('/p/', stats, {
            exerciseType: 'MINIMAL_PAIR_LISTEN',
            isCorrect: true,
            contextWord: item.word,
            targetIpa: item.ipa,
            timestamp: currentDate,
          });
          stats = res.evidence_stats;

          // Recognition
          res = computePhonemeMastery('/p/', stats, {
            exerciseType: 'WORD_TRANSCRIPTION',
            isCorrect: true,
            contextWord: item.word,
            targetIpa: item.ipa,
            timestamp: currentDate,
          });
          stats = res.evidence_stats;

          // Production
          res = computePhonemeMastery('/p/', stats, {
            exerciseType: 'WORD_RECORD',
            isCorrect: true,
            contextWord: item.word,
            targetIpa: item.ipa,
            timestamp: currentDate,
          });
          stats = res.evidence_stats;
        }
      }

      expect(res.evidence_stats.practiced_positions.length).toBeGreaterThanOrEqual(3);
      expect(res.evidence_stats.active_dates.length).toBe(3);
      expect(res.production_score).toBeGreaterThanOrEqual(65);
      expect(res.mastery_score).toBeGreaterThanOrEqual(85);
      expect(res.status).toBe('MASTERED');
    });
  });
});
