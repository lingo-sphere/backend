import {
  buildBlindDiscrepantAreas,
  compareCriteriaScores,
  evaluateDiscrepancy,
  gradingComparison,
} from '../utils/grading-comparison.util';
import {
  buildCourseSkillCalibrationAnchor,
  buildWritingCalibrationAnchor,
} from '../utils/calibration-anchor.util';
import { teacherRubric } from '../utils/teacher-grading.util';
import { independentSkillSource, independentSourceHash } from './independent-grading.util';
import { IndependentGradingService } from './independent-grading.service';

const writingTask = {
  exercise_type: 'EXPRESS_OPINION',
  grading_standard: 'PRACTICAL',
  grading_version: 'writing-v4',
  task_prompt: 'Explain your preference.',
  rubric: { task_achievement: 25, grammar: 25, vocabulary: 25, coherence_cohesion: 25 },
  student_submission: 'I prefer remote work because it saves daily commute time and improves focus.',
};

function makeTeacherInput(rubric: ReturnType<typeof teacherRubric>, score: number, outcome?: string) {
  const resolvedOutcome = outcome || (score >= 70 ? 'ON_TASK' : score > 0 ? 'PARTIAL' : 'OFF_TOPIC');
  return {
    criteria_scores: Object.fromEntries(
      rubric.criteria.map((c) => [c.key, c.applicable ? score : null]),
    ),
    task_assessment: {
      outcome: resolvedOutcome,
      reason: 'Đã đọc bài viết gốc và đối chiếu yêu cầu đề.',
      requirements: rubric.task_policy.requirements.map((r) => ({
        requirement_id: r.id,
        status: resolvedOutcome === 'ON_TASK' ? 'MET' : resolvedOutcome === 'PARTIAL' ? 'PARTIAL' : 'MISSING',
        evidence: ['OFF_TOPIC', 'UNGRADABLE'].includes(resolvedOutcome)
          ? []
          : [writingTask.student_submission],
      })),
    },
  };
}

function makeInMemoryService(initialAiBaseline: Record<string, any>) {
  const source = independentSkillSource({
    skill: 'WRITING',
    task_snapshot: writingTask,
    content: writingTask.student_submission,
  });
  const sourceHash = independentSourceHash(source);
  const leaseToken = 'lease-tok-1';
  let job: any = {
    _id: 'case-1',
    source_key: 'PRACTICE:WRITING:sub-1',
    source_hash: sourceHash,
    workflow_version: 'single-teacher-v1',
    revision: 1,
    grading_status: 'IN_PROGRESS',
    votes: [],
    leases: [
      {
        reviewer_id: 'teacher-1',
        reviewer_name: 'GV A',
        token: leaseToken,
        until: new Date(Date.now() + 10 * 60_000),
      },
    ],
    excluded_reviewers: [],
    view_only_reviewers: [],
    rubric: source.rubric,
    context: {
      ai_score: initialAiBaseline.score ?? null,
      ai_outcome: initialAiBaseline.outcome ?? null,
      original_ai_raw_score: initialAiBaseline.raw_score ?? null,
      original_max_score: initialAiBaseline.max_score ?? 100,
      grading_standard: initialAiBaseline.grading_standard ?? 'PRACTICAL',
    },
    ai_baseline: initialAiBaseline,
    pending_recheck: null,
    consensus: null,
    delivery_status: 'NONE',
  };
  const recordsMap = new Map<string, any>();

  const cases: any = {
    findOne: jest.fn(() => ({ lean: async () => job })),
    findById: jest.fn(() => ({ lean: async () => job })),
    findOneAndUpdate: jest.fn((query: any, update: any) => ({
      lean: async () => {
        if (query.revision !== undefined && query.revision !== job.revision) return null;
        if (update.$set) job = { ...job, ...update.$set };
        if (update.$inc?.revision) job = { ...job, revision: job.revision + update.$inc.revision };
        return job;
      },
    })),
    updateOne: jest.fn(async (_q: any, update: any) => {
      if (update.$set) job = { ...job, ...update.$set };
      return { modifiedCount: 1 };
    }),
  };
  const records: any = {
    findOne: jest.fn(({ source_key, reviewer_id }: any) => ({
      lean: async () => recordsMap.get(`${source_key}:${reviewer_id}`) || null,
    })),
    updateOne: jest.fn(async ({ source_key, reviewer_id }: any, update: any) => {
      const k = `${source_key}:${reviewer_id}`;
      recordsMap.set(k, { ...(recordsMap.get(k) || {}), ...(update.$set || {}) });
      return { modifiedCount: 1 };
    }),
  };

  const service = new IndependentGradingService(records, cases);
  return { service, source, sourceHash, leaseToken, getJob: () => job };
}

describe('Discrepancy evaluation & Option A two-step teacher recheck gate', () => {
  describe('evaluateDiscrepancy', () => {
    it('flags Practical gap > 15 points and preserves legacy gradingComparison(±5)', () => {
      expect(gradingComparison(80, 74).status).toBe('REVIEW_REQUIRED');
      expect(evaluateDiscrepancy({ aiScore: 80, teacherScore: 65 }).is_large).toBe(false);
      const large = evaluateDiscrepancy({ aiScore: 80, teacherScore: 64 });
      expect(large.is_large).toBe(true);
      expect(large.reasons).toEqual(['SCORE_GAP']);
      expect(large.threshold_points).toBe(15);
    });

    it('evaluates TOEIC on raw rubric scale (<=1 band is NOT large, >=2 bands IS large)', () => {
      const oneBandDiff = evaluateDiscrepancy({
        aiScore: 60,
        teacherScore: 80,
        aiRawScore: 3,
        teacherRawScore: 4,
        maxScore: 5,
        gradingStandard: 'TOEIC',
      });
      expect(oneBandDiff.unit).toBe('TOEIC_RAW');
      expect(oneBandDiff.raw_delta).toBe(1);
      expect(oneBandDiff.is_large).toBe(false);

      const twoBandDiff = evaluateDiscrepancy({
        aiScore: 40,
        teacherScore: 80,
        aiRawScore: 2,
        teacherRawScore: 4,
        maxScore: 5,
        gradingStandard: 'TOEIC',
      });
      expect(twoBandDiff.is_large).toBe(true);
      expect(twoBandDiff.reasons).toEqual(['SCORE_GAP']);
      expect(twoBandDiff.threshold_points).toBe(1);
    });

    it('flags severe outcome mismatch (ON_TASK vs OFF_TOPIC/UNGRADABLE) even with small or missing score gap', () => {
      const mismatch = evaluateDiscrepancy({
        aiScore: 70,
        teacherScore: 60,
        aiOutcome: 'ON_TASK',
        teacherOutcome: 'OFF_TOPIC',
      });
      expect(mismatch.is_large).toBe(true);
      expect(mismatch.reasons).toEqual(['OUTCOME_MISMATCH']);
    });

    it('returns is_large=false when AI score is missing', () => {
      const noAi = evaluateDiscrepancy({ aiScore: null, teacherScore: 40 });
      expect(noAi.is_large).toBe(false);
    });
  });

  describe('IndependentGradingService two-step recheck gate', () => {
    it('finalizes immediately when teacher score is within ±15 points of AI', async () => {
      const { service, source, sourceHash, leaseToken, getJob } = makeInMemoryService({
        score: 80,
        outcome: 'ON_TASK',
        grading_standard: 'PRACTICAL',
        max_score: 100,
      });
      const res: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Bài viết đạt yêu cầu đề, ngữ pháp khá tốt.',
          teacher_grading: makeTeacherInput(source.rubric!, 75),
        },
      );
      expect(res.recheck_required).toBeUndefined();
      expect(getJob().grading_status).toBe('FINALIZED');
      expect(getJob().consensus.score).toBe(75);
    });

    it('prompts recheck without leaking AI score on first submit when gap > 15, then finalizes after valid confirmation', async () => {
      const { service, source, sourceHash, leaseToken, getJob } = makeInMemoryService({
        score: 88,
        outcome: 'ON_TASK',
        grading_standard: 'PRACTICAL',
        max_score: 100,
      });

      const first: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Bài viết còn nhiều lỗi cơ bản.',
          teacher_grading: makeTeacherInput(source.rubric!, 40),
        },
      );

      expect(first.recheck_required).toBe(true);
      expect(typeof first.recheck_token).toBe('string');
      expect(getJob().grading_status).toBe('IN_PROGRESS');
      expect(getJob().pending_recheck?.token).toBe(first.recheck_token);
      // Zero AI leakage guarantee (check recheck_prompt to avoid random UUID/timestamp digits)
      const serialized = JSON.stringify(first.recheck_prompt);
      expect(serialized).not.toContain('88');
      expect(serialized).not.toContain('ai_score');
      expect(serialized).not.toContain('delta_points');

      // Rejects confirmation with too-short note
      await expect(
        service.submit('PRACTICE:WRITING:sub-1', 'teacher-1', source, writingTask, {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Bài viết còn nhiều lỗi cơ bản.',
          teacher_grading: makeTeacherInput(source.rubric!, 40),
          discrepancy_recheck_confirmed: true,
          recheck_token: first.recheck_token,
          recheck_note: 'ngắn',
        }),
      ).rejects.toThrow('10');

      // Rejects confirmation with invalid recheck_token
      await expect(
        service.submit('PRACTICE:WRITING:sub-1', 'teacher-1', source, writingTask, {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Bài viết còn nhiều lỗi cơ bản.',
          teacher_grading: makeTeacherInput(source.rubric!, 40),
          discrepancy_recheck_confirmed: true,
          recheck_token: 'wrong-token',
          recheck_note: 'Đã đọc kỹ lại bài viết và kiểm tra từng tiêu chí rubric.',
        }),
      ).rejects.toThrow('không khớp');

      // Accepts valid second-step confirmation and finalizes with audit trail
      const confirmed: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Bài viết còn nhiều lỗi cơ bản.',
          teacher_grading: makeTeacherInput(source.rubric!, 40),
          discrepancy_recheck_confirmed: true,
          recheck_token: first.recheck_token,
          recheck_note: 'Đã rà soát kỹ từng câu, bài lặp ý và mắc nhiều lỗi ngữ pháp căn bản.',
        },
      );

      expect(confirmed.grading_status).toBe('FINALIZED');
      expect(getJob().pending_recheck).toBeNull();
      expect(getJob().votes[0].assessment.discrepancy_recheck).toMatchObject({
        triggered: true,
        confirmed: true,
        initial_teacher_score: 40,
        final_teacher_score: 40,
        revised_after_recheck: false,
        recheck_note: 'Đã rà soát kỹ từng câu, bài lặp ý và mắc nhiều lỗi ngữ pháp căn bản.',
      });
    });

    it('finalizes immediately and marks revised_after_recheck=true when teacher adjusts score into range after prompt', async () => {
      const { service, source, sourceHash, leaseToken, getJob } = makeInMemoryService({
        score: 85,
        outcome: 'ON_TASK',
        grading_standard: 'PRACTICAL',
        max_score: 100,
      });

      const first: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Lần đầu gõ nhầm điểm thấp.',
          teacher_grading: makeTeacherInput(source.rubric!, 20),
        },
      );
      expect(first.recheck_required).toBe(true);

      const revised: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Đã kiểm tra lại, bài viết tốt.',
          teacher_grading: makeTeacherInput(source.rubric!, 80),
          discrepancy_recheck_confirmed: false,
          recheck_token: first.recheck_token,
        },
      );

      expect(revised.grading_status).toBe('FINALIZED');
      expect(getJob().consensus.score).toBe(80);
      expect(getJob().votes[0].assessment.discrepancy_recheck).toMatchObject({
        triggered: true,
        confirmed: false,
        initial_teacher_score: first.recheck_prompt.teacher_score,
        final_teacher_score: 80,
        revised_after_recheck: true,
      });
    });

    it('pinpoints exact discrepant criteria & task outcome during blind recheck without leaking AI scores, and exposes criteria_comparison after finalization', async () => {
      const { service, source, sourceHash, leaseToken } = makeInMemoryService({
        score: 86,
        outcome: 'ON_TASK',
        grading_standard: 'PRACTICAL',
        max_score: 100,
        criteria_scores: {
          task_achievement: 88,
          grammatical_accuracy: 85,
          lexical_resource: 84,
          coherence: 86,
          naturalness: 84,
          register: 85,
        },
      });

      const teacherInput = makeTeacherInput(source.rubric!, 84, 'PARTIAL');
      teacherInput.criteria_scores.task_achievement = 62;
      teacherInput.criteria_scores.grammatical_accuracy = 30; // diverges by -55 from AI (85)

      const first: any = await service.submit(
        'PRACTICE:WRITING:sub-1',
        'teacher-1',
        source,
        writingTask,
        {
          source_hash: sourceHash,
          lease_token: leaseToken,
          evidence_confirmed: true,
          prior_ai_exposure: false,
          feedback: 'Ngữ pháp sai nhiều, đáp ứng đề một phần.',
          teacher_grading: teacherInput,
        },
      );

      expect(first.recheck_required).toBe(true);
      const flagged = first.recheck_prompt.flagged_areas;
      expect(flagged.map((a: any) => a.key)).toEqual(
        expect.arrayContaining(['task_outcome', 'grammatical_accuracy', 'task_achievement']),
      );
      expect(flagged.map((a: any) => a.key)).not.toContain('coherence');
      expect(flagged.map((a: any) => a.key)).not.toContain('lexical_resource');
      expect(flagged.find((a: any) => a.key === 'grammatical_accuracy')?.severity).toBe('HIGH');

      // Zero AI score leakage in pre-finalization prompt (check recheck_prompt to avoid random UUID/timestamp digits)
      const serialized = JSON.stringify(first.recheck_prompt);
      expect(serialized).not.toContain('88');
      expect(serialized).not.toContain('85');
      expect(serialized).not.toContain('ai_score');
      expect(serialized).not.toContain('ai_value');

      await service.submit('PRACTICE:WRITING:sub-1', 'teacher-1', source, writingTask, {
        source_hash: sourceHash,
        lease_token: leaseToken,
        evidence_confirmed: true,
        prior_ai_exposure: false,
        feedback: 'Ngữ pháp sai nhiều, đáp ứng đề một phần.',
        teacher_grading: teacherInput,
        discrepancy_recheck_confirmed: true,
        recheck_token: first.recheck_token,
        recheck_note: 'Đã kiểm tra kỹ lại tiêu chí ngữ pháp và yêu cầu đề, giữ nguyên mức điểm.',
      });

      const comp: any = await service.comparison('PRACTICE:WRITING:sub-1', 'teacher-1');
      expect(comp.grading_status).toBe('FINALIZED');
      expect(comp.criteria_comparison).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: 'grammatical_accuracy',
            ai_score: 85,
            teacher_score: 30,
            delta_points: -55,
            is_large: true,
          }),
          expect.objectContaining({
            key: 'coherence',
            ai_score: 86,
            teacher_score: 84,
            delta_points: -2,
            is_large: false,
          }),
        ]),
      );
      expect(comp.ratings[0].discrepancy_recheck.flagged_areas.length).toBeGreaterThanOrEqual(2);
    });

    it('pinpoints exact differing objective question numbers without revealing answer keys', () => {
      const discrepancy = evaluateDiscrepancy({ aiScore: 80, teacherScore: 40 });
      const areas = buildBlindDiscrepantAreas({
        skill: 'OBJECTIVE',
        discrepancy,
        aiQuestionGrades: [
          { index: 0, is_correct: true },
          { index: 1, is_correct: true },
          { index: 2, is_correct: false },
          { index: 3, is_correct: true },
        ],
        teacherQuestionGrades: [
          { index: 0, is_correct: true },
          { index: 1, is_correct: false },
          { index: 2, is_correct: false },
          { index: 3, is_correct: false },
        ],
      });
      expect(areas.map((a) => a.label)).toEqual(['Câu 2', 'Câu 4']);
      expect(areas.map((a) => a.question_index)).toEqual([1, 3]);
      expect(compareCriteriaScores({ pronunciation: 80 }, { pronunciation: 50 })[0]).toMatchObject({
        key: 'pronunciation',
        delta_points: -30,
        is_large: true,
      });
    });
  });

  describe('Calibration anchor protection on large single-teacher discrepancy', () => {
    it('sets is_active=false when a single-teacher grade diverges > 15 points from AI, and is_active=true otherwise', () => {
      const largeAnchor = buildWritingCalibrationAnchor({
        _id: 'w-large',
        exercise_type: 'EXPRESS_OPINION',
        grading_standard: 'PRACTICAL',
        content: writingTask.student_submission,
        original_ai_score: 88,
        teacher_consensus_summary: {
          method: 'SINGLE_TEACHER',
          score: 35,
          outcome: 'ON_TASK',
          selected_reviewers: ['teacher-1'],
          feedback: 'Chênh lệch lớn so với AI.',
        },
      });
      expect(largeAnchor?.is_active).toBe(false);

      const closeAnchor = buildWritingCalibrationAnchor({
        _id: 'w-close',
        exercise_type: 'EXPRESS_OPINION',
        grading_standard: 'PRACTICAL',
        content: writingTask.student_submission,
        original_ai_score: 88,
        teacher_consensus_summary: {
          method: 'SINGLE_TEACHER',
          score: 82,
          outcome: 'ON_TASK',
          selected_reviewers: ['teacher-1'],
          feedback: 'Khá sát với đánh giá AI.',
        },
      });
      expect(closeAnchor?.is_active).toBe(true);

      const courseLarge = buildCourseSkillCalibrationAnchor({
        _id: 'c-large',
        course_id: 'c1',
        module_id: 'm1',
        skill: 'WRITING',
        essay_text: writingTask.student_submission,
        original_ai_score: 90,
        teacher_score: 40,
        teacher_feedback: 'Điểm giáo viên lệch mạnh.',
        task_snapshot: { exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL' },
      });
      expect(courseLarge?.is_active).toBe(false);
    });
  });
});
