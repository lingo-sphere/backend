import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import {
  CalibrationAnchorRecord,
  classifyCalibrationScoreBand,
  formatCalibrationAnchorsForPrompt,
  formatCalibrationAnchorsTextBlock,
  selectBalancedCalibrationAnchors,
} from '@libs/common/src/utils/calibration-anchor.util';
import {
  evaluateGradingBenchmark,
  meanAbsoluteError,
  pearsonCorrelation,
  quadraticWeightedKappa,
  repeatabilityStdDev,
} from '@libs/common/src/utils/grading-eval-metrics.util';
import { writingPrompts, WritingTask } from '@libs/common/src/utils/writing-grading.util';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { CalibrationAnchorDocument } from '../schemas/calibration-anchor.schema';
import { CalibrationAnchorService } from './calibration-anchor.service';
import {
  extractCourseSkillAnchorFromSubmission,
  extractSpeakingAnchorFromAttempt,
  extractWritingAnchorFromSubmission,
} from '../../../../scripts/sync-calibration-anchors';
import {
  AI_CALIBRATION_ANCHOR_EVENT,
  AI_CALIBRATION_ANCHOR_QUEUE,
} from '@libs/common/src/utils/calibration-anchor.util';
import { CalibrationAnchorConsumer } from './calibration-anchor.consumer';

function makeAnchor(overrides: Partial<CalibrationAnchorRecord> = {}): CalibrationAnchorRecord {
  return {
    skill: 'WRITING',
    exercise_id: 'ex-101',
    exercise_type: 'EXPRESS_OPINION',
    cefr_level: 'B1',
    grading_standard: 'PRACTICAL',
    score_band: 'MID',
    overall_score: 72,
    criteria_scores: { task_achievement: 75, grammatical_accuracy: 70 },
    task_outcome: 'ON_TASK',
    excerpt: 'Working remotely saves time for commuters and helps employees manage family schedules.',
    reviewer_rationale_short: 'Đủ ý chính, một số lỗi ngữ pháp nhỏ không cản trở nghĩa.',
    source_submission_id: 'sub-1',
    verified_by_teachers_count: 1,
    is_active: true,
    updated_at: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

function makeChainableFindOne(resolver: (filter: Record<string, any>) => CalibrationAnchorRecord | null) {
  return jest.fn().mockImplementation((filter: Record<string, any>) => ({
    sort: () => ({
      lean: () => ({
        exec: async () => resolver(filter),
      }),
    }),
  }));
}

describe('Phase 3 — Structured Calibration Anchors (MongoDB + Redis) & Offline Eval Metrics', () => {
  describe('classifyCalibrationScoreBand & selection/formatting', () => {
    it('classifies PRACTICAL (0..100) and TOEIC (0..5) scores accurately into LOW/MID/HIGH', () => {
      expect(classifyCalibrationScoreBand(40, 'PRACTICAL', 100)).toBe('LOW');
      expect(classifyCalibrationScoreBand(68, 'PRACTICAL', 100)).toBe('MID');
      expect(classifyCalibrationScoreBand(86, 'PRACTICAL', 100)).toBe('HIGH');

      expect(classifyCalibrationScoreBand(2, 'TOEIC', 5)).toBe('LOW');
      expect(classifyCalibrationScoreBand(3, 'TOEIC', 5)).toBe('MID');
      expect(classifyCalibrationScoreBand(4, 'TOEIC', 5)).toBe('HIGH');
    });

    it('selects 1 balanced anchor per band ordered LOW -> MID -> HIGH, preferring exact exercise match (tier 1)', () => {
      const selected = selectBalancedCalibrationAnchors([
        { ...makeAnchor({ score_band: 'HIGH', overall_score: 90, source_submission_id: 'tier2-high' }), _tier: 2 },
        { ...makeAnchor({ score_band: 'HIGH', overall_score: 88, source_submission_id: 'tier1-high' }), _tier: 1 },
        { ...makeAnchor({ score_band: 'LOW', overall_score: 42, source_submission_id: 'tier2-low' }), _tier: 2 },
        { ...makeAnchor({ score_band: 'MID', overall_score: 70, source_submission_id: 'tier1-mid' }), _tier: 1 },
      ]);

      expect(selected.map((a) => a.score_band)).toEqual(['LOW', 'MID', 'HIGH']);
      expect(selected[2].source_submission_id).toBe('tier1-high');
    });

    it('strictly bounds serialized calibration prompt payload under 1200 chars', () => {
      const longText = 'A'.repeat(600);
      const formatted = formatCalibrationAnchorsForPrompt([
        makeAnchor({ score_band: 'LOW', overall_score: 40, excerpt: longText, reviewer_rationale_short: longText }),
        makeAnchor({ score_band: 'MID', overall_score: 70, excerpt: longText, reviewer_rationale_short: longText }),
        makeAnchor({ score_band: 'HIGH', overall_score: 90, excerpt: longText, reviewer_rationale_short: longText }),
      ]);
      expect(formatted.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(formatted).length).toBeLessThanOrEqual(1200);
      expect(formatCalibrationAnchorsTextBlock(formatted, 'SPEAKING')).toContain('MỐC HIỆU CHUẨN ĐIỂM GIÁO VIÊN');
    });
  });

  describe('CalibrationAnchorService two-tier MongoDB + Redis lookup', () => {
    it('serves directly from Redis cache without touching MongoDB on cache hit', async () => {
      const cached = formatCalibrationAnchorsForPrompt([makeAnchor({ score_band: 'MID', overall_score: 74 })]);
      const redisMock = {
        get: jest.fn().mockResolvedValue(cached),
        set: jest.fn(),
        delByPattern: jest.fn(),
      } as unknown as RedisService;
      const modelMock = { findOne: jest.fn() } as unknown as Model<CalibrationAnchorDocument>;

      const service = new CalibrationAnchorService(modelMock, redisMock);
      const result = await service.findAnchors({
        skill: 'WRITING',
        exercise_id: 'ex-101',
        exercise_type: 'EXPRESS_OPINION',
        cefr_level: 'B1',
        grading_standard: 'PRACTICAL',
      });

      expect(result).toEqual(cached);
      expect(modelMock.findOne).not.toHaveBeenCalled();
    });

    it('queries 1 best doc per missing band across Tier 1 -> Tier 2 -> Tier 3 without crowding out rare bands', async () => {
      const redisMock = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
        delByPattern: jest.fn(),
      } as unknown as RedisService;

      const findOneMock = makeChainableFindOne((filter) => {
        // Tier 1 exact match has only MID
        if (filter.exercise_id === 'ex-101') {
          return filter.score_band === 'MID'
            ? makeAnchor({ score_band: 'MID', overall_score: 71, source_submission_id: 'exact-mid' })
            : null;
        }
        // Tier 2 (same CEFR=B1) has HIGH only
        if (filter.cefr_level === 'B1') {
          return filter.score_band === 'HIGH'
            ? makeAnchor({ score_band: 'HIGH', overall_score: 89, exercise_id: 'ex-other', source_submission_id: 'fb-high' })
            : null;
        }
        // Tier 3 (relaxed CEFR) fills rare LOW band
        return filter.score_band === 'LOW'
          ? makeAnchor({ score_band: 'LOW', overall_score: 43, cefr_level: 'A2', exercise_id: 'ex-other', source_submission_id: 'fb-low' })
          : null;
      });
      const modelMock = { findOne: findOneMock } as unknown as Model<CalibrationAnchorDocument>;

      const service = new CalibrationAnchorService(modelMock, redisMock, {
        get: () => undefined,
      } as unknown as ConfigService);

      const anchors = await service.findAnchors({
        skill: 'WRITING',
        exercise_id: 'ex-101',
        exercise_type: 'EXPRESS_OPINION',
        cefr_level: 'B1',
        grading_standard: 'PRACTICAL',
      });

      expect(anchors.map((a) => a.band)).toEqual(['LOW', 'MID', 'HIGH']);
      expect(anchors[0].overall_score).toBe(43);
      expect(anchors[1].overall_score).toBe(71);
      expect(anchors[2].overall_score).toBe(89);
      // 3 band queries in Tier 1 + 2 remaining in Tier 2 + 1 remaining in Tier 3 = 6 O(log N) findOne calls
      expect(findOneMock).toHaveBeenCalledTimes(6);
      expect(redisMock.set).toHaveBeenCalledTimes(1);
    });

    it('fails open with [] when MongoDB throws an error', async () => {
      const modelMock = {
        findOne: jest.fn().mockImplementation(() => {
          throw new Error('MONGO_TIMEOUT');
        }),
      } as unknown as Model<CalibrationAnchorDocument>;

      const service = new CalibrationAnchorService(modelMock);
      const result = await service.findAnchors({
        skill: 'SPEAKING',
        exercise_type: 'OPINION_RESPONSE',
        cefr_level: 'B1',
      });
      expect(result).toEqual([]);
    });
  });

  describe('writingPrompts calibration_anchors integration', () => {
    const baseTask: WritingTask = {
      exercise_type: 'EXPRESS_OPINION',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Do you support remote work?',
      student_submission: 'I support remote work because it reduces travel stress.',
      writing_level: 'B1',
    };

    it('injects calibration_anchors at top level without polluting task object', () => {
      const anchors = formatCalibrationAnchorsForPrompt([makeAnchor({ score_band: 'HIGH', overall_score: 88 })]);
      const prompt = writingPrompts({ ...baseTask, calibration_anchors: anchors });
      const parsed = JSON.parse(prompt.user);
      expect(parsed.calibration_anchors).toHaveLength(1);
      expect(parsed.calibration_anchors[0].band).toBe('HIGH');
      expect(parsed.task.calibration_anchors).toBeUndefined();
      expect(prompt.system).toContain('calibration_anchors');
    });
  });

  describe('1-teacher anchor sync extraction helpers', () => {
    it('extracts Writing anchor from single-teacher finalized submission', () => {
      const anchor = extractWritingAnchorFromSubmission({
        _id: 'sub-w-1',
        exercise_id: 'ex-w-1',
        exercise_type: 'EXPRESS_OPINION',
        grading_standard: 'PRACTICAL',
        content: 'Remote work improves employee focus and saves daily commute time for many families.',
        teacher_consensus_summary: {
          method: 'SINGLE_TEACHER',
          score: 84,
          outcome: 'ON_TASK',
          selected_reviewers: ['teacher-1'],
          feedback: 'Bài viết mạch lạc, lập luận rõ ràng, lỗi ngữ pháp rất ít.',
        },
        task_achievement_score: 85,
        grammatical_accuracy_score: 82,
      });

      expect(anchor).not.toBeNull();
      expect(anchor?.skill).toBe('WRITING');
      expect(anchor?.score_band).toBe('HIGH');
      expect(anchor?.overall_score).toBe(84);
      expect(anchor?.verified_by_teachers_count).toBe(1);
    });

    it('skips controlled READ_ALOUD speaking attempts and extracts UNSCRIPTED Speaking anchor', () => {
      expect(
        extractSpeakingAnchorFromAttempt({
          _id: 'spk-read',
          exercise_type: 'READ_ALOUD',
          transcription: 'Hello welcome to the station.',
          overall_score: 90,
        }),
      ).toBeNull();

      const anchor = extractSpeakingAnchorFromAttempt({
        _id: 'spk-op-1',
        exercise_id: 'ex-s-1',
        exercise_type: 'OPINION_RESPONSE',
        grading_standard: 'PRACTICAL',
        transcription: 'I think public transport should be free because it reduces traffic.',
        teacher_consensus_summary: {
          method: 'SINGLE_TEACHER',
          score: 76,
          outcome: 'ON_TASK',
          selected_reviewers: ['teacher-1'],
          feedback: 'Đúng yêu cầu đề, phát âm khá rõ nhưng cần thêm ví dụ.',
        },
        pronunciation_score: 78,
        fluency_score: 75,
      });

      expect(anchor).not.toBeNull();
      expect(anchor?.skill).toBe('SPEAKING');
      expect(anchor?.score_band).toBe('MID');
      expect(anchor?.overall_score).toBe(76);
    });

    it('prioritizes official teacher criteria_scores from practice_review.teacher_grading over old AI criteria and skips UNGRADABLE', () => {
      const anchor = extractWritingAnchorFromSubmission({
        _id: 'sub-w-teacher',
        exercise_id: 'ex-w-2',
        exercise_type: 'WRITE_EMAIL',
        grading_standard: 'PRACTICAL',
        score_source: 'TEACHER_INDEPENDENT',
        content: 'Dear Sir, I am writing to confirm our meeting schedule for next Monday at 10 AM.',
        task_achievement_score: 50, // stale AI score
        grammatical_accuracy_score: 55, // stale AI score
        practice_review: {
          status: 'RESOLVED',
          score: 86,
          feedback: 'Trả lời đủ yêu cầu email, ngôn ngữ trang trọng và chính xác.',
          teacher_grading: {
            overall_score: 86,
            raw_score: 86,
            max_score: 100,
            criteria_scores: {
              task_achievement: 90,
              grammatical_accuracy: 85,
              lexical_resource: 84,
              coherence: 86,
              naturalness: 85,
              register: 88,
            },
            task_assessment: { outcome: 'ON_TASK' },
            rubric_snapshot: { standard: 'PRACTICAL', version: 'assessment-rubric-v1:writing-v4' },
          },
        },
      });

      expect(anchor).not.toBeNull();
      expect(anchor?.overall_score).toBe(86);
      expect(anchor?.criteria_scores?.task_achievement).toBe(90);
      expect(anchor?.criteria_scores?.grammatical_accuracy).toBe(85);
      expect(anchor?.score_band).toBe('HIGH');

      const ungradable = extractWritingAnchorFromSubmission({
        _id: 'sub-w-empty',
        exercise_type: 'WRITE_EMAIL',
        content: 'asdfghjkl qwertyuiop',
        teacher_consensus_summary: { outcome: 'UNGRADABLE', score: 0 },
      });
      expect(ungradable).toBeNull();
    });

    it('extracts Course Test Writing/Speaking anchors with COURSE:<id> prefix and dialogue Speaking transcript', () => {
      const courseAnchor = extractCourseSkillAnchorFromSubmission({
        _id: 'course-sub-1',
        course_id: 'c-10',
        module_id: 'm-2',
        skill: 'WRITING',
        is_teacher_reviewed: true,
        essay_text: 'Renewable energy investments require phased roadmaps so manufacturers can adapt sustainably.',
        task_snapshot: { exercise_type: 'EXPRESS_OPINION', cefr_level: 'B2', grading_standard: 'PRACTICAL' },
        teacher_score: 88,
        teacher_feedback: 'Lập luận chặt chẽ, sử dụng tốt từ vựng học thuật.',
        teacher_grading: {
          overall_score: 88,
          criteria_scores: { task_achievement: 90, grammatical_accuracy: 86 },
          task_assessment: { outcome: 'ON_TASK' },
        },
      });

      expect(courseAnchor).not.toBeNull();
      expect(courseAnchor?.source_submission_id).toBe('COURSE:course-sub-1');
      expect(courseAnchor?.exercise_id).toBe('course:c-10:m-2');
      expect(courseAnchor?.cefr_level).toBe('B2');
      expect(courseAnchor?.criteria_scores?.task_achievement).toBe(90);

      const dialogueAnchor = extractSpeakingAnchorFromAttempt({
        _id: 'spk-dlg-1',
        exercise_type: 'SHORT_DIALOGUE',
        dialogue_turns_results: [
          { turn_number: 2, user_transcription: 'I would like a window seat please.' },
          { turn_number: 4, user_transcription: 'Yes, I have one checked bag.' },
        ],
        overall_score: 82,
        teacher_consensus_summary: {
          method: 'SINGLE_TEACHER',
          score: 82,
          outcome: 'ON_TASK',
          feedback: 'Phản xạ tốt cả 2 lượt hội thoại.',
        },
      });
      expect(dialogueAnchor).not.toBeNull();
      expect(dialogueAnchor?.excerpt).toContain('window seat');
      expect(dialogueAnchor?.score_band).toBe('HIGH');
    });
  });

  describe('Realtime 2-way sync: upsertAnchor & CalibrationAnchorConsumer', () => {
    it('upserts anchor into MongoDB and invalidates only that skill Redis cache', async () => {
      const updateOne = jest.fn().mockResolvedValue({ acknowledged: true });
      const delByPattern = jest.fn().mockResolvedValue(undefined);
      const service = new CalibrationAnchorService(
        { updateOne } as unknown as Model<CalibrationAnchorDocument>,
        { get: jest.fn(), set: jest.fn(), delByPattern } as unknown as RedisService,
      );

      const res = await service.upsertAnchor(makeAnchor({ skill: 'WRITING', source_submission_id: 'sub-live-1' }));
      expect(res.upserted).toBe(true);
      expect(updateOne).toHaveBeenCalledTimes(1);
      expect(delByPattern).toHaveBeenCalledWith('ai:calibration_anchors:v2:WRITING:*');
    });

    it('consumes TEACHER_CALIBRATION_ANCHOR_SYNC with idempotency dedup', async () => {
      let registeredQueue = '';
      let handler: ((payload: any) => Promise<void>) | undefined;
      const rabbitMock = {
        consume: jest.fn(async (queue: string, cb: (payload: any) => Promise<void>) => {
          registeredQueue = queue;
          handler = cb;
        }),
      };
      const anchorServiceMock = {
        upsertAnchor: jest.fn().mockResolvedValue({ upserted: true }),
      };
      const idempotencyMock = {
        checkAndLock: jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
        markSuccess: jest.fn().mockResolvedValue(undefined),
        unlock: jest.fn().mockResolvedValue(undefined),
      };

      const consumer = new CalibrationAnchorConsumer(
        rabbitMock as any,
        anchorServiceMock as any,
        idempotencyMock as any,
      );
      consumer.onModuleInit();

      expect(registeredQueue).toBe(AI_CALIBRATION_ANCHOR_QUEUE);
      const eventPayload = {
        event: AI_CALIBRATION_ANCHOR_EVENT,
        event_id: 'evt-1',
        source_service: 'PRACTICE',
        anchor: makeAnchor({ source_submission_id: 'sub-99' }),
      };

      await handler!(eventPayload);
      await handler!(eventPayload); // duplicate ignored by idempotency

      expect(anchorServiceMock.upsertAnchor).toHaveBeenCalledTimes(1);
      expect(idempotencyMock.markSuccess).toHaveBeenCalledTimes(1);
    });
  });

  describe('Offline Eval & Benchmark metrics (QWK, MAE, Pearson r, Repeatability SD, p95)', () => {
    it('returns QWK = 1.0 and MAE = 0 for identical predictions', () => {
      expect(quadraticWeightedKappa([40, 60, 80, 95], [40, 60, 80, 95], { minRating: 0, maxRating: 100, binSize: 5 })).toBe(1);
      expect(meanAbsoluteError([40, 60, 80, 95], [40, 60, 80, 95])).toBe(0);
      expect(pearsonCorrelation([40, 60, 80, 95], [40, 60, 80, 95])).toBe(1);
    });

    it('computes accurate summary comparing calibrated vs uncalibrated grading runs', () => {
      const report = evaluateGradingBenchmark([
        { id: '1', human_score: 45, ai_score: 47, repeated_ai_scores: [46, 47, 48], latency_ms: 1800, gec_hint_count: 4 },
        { id: '2', human_score: 70, ai_score: 72, repeated_ai_scores: [71, 72, 73], latency_ms: 2100, gec_hint_count: 3 },
        { id: '3', human_score: 90, ai_score: 88, repeated_ai_scores: [88, 89, 87], latency_ms: 2500, gec_hint_count: 1 },
      ]);

      expect(report.sample_count).toBe(3);
      expect(report.qwk).toBeGreaterThan(0.95);
      expect(report.mae).toBe(2);
      expect(report.within_5_points_rate).toBe(1);
      expect(report.gec_usage_rate).toBe(1);
      expect(report.repeatability_sd).toBeCloseTo(0.8165, 3);
      expect(report.latency_p50_ms).toBe(2100);
      expect(report.latency_p95_ms).toBe(2500);
      expect(repeatabilityStdDev([[80, 80, 80]])).toBe(0);
    });
  });
});
