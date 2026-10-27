import { buildCourseMeasurementReport, estimateSkill, measurementBlueprint, validateCalibration } from './course-measurement.util';

export const measurementSnapshot = () => ({ version: 'course-assessment-v2', required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
  questions: [{ skill_type: 'LISTENING' }, { skill_type: 'READING' }],
  speaking: { exercise_type: 'OPINION_RESPONSE', grading_standard: 'TOEIC', cefr_level: 'B1' },
  writing: { exercise_type: 'EXPRESS_OPINION', grading_standard: 'TOEIC', writing_level: 'B1' },
  duration_minutes: 60, comparison_group: 'fixture-equivalent', order_index: 1 });
export const calibrationFixture = () => ({ _id: '111111111111111111111111', name: 'Synthetic test fixture only', version: 'v1', comparison_group: 'fixture-equivalent',
  approved_by: 'admin', blueprint: measurementBlueprint(measurementSnapshot()),
  validation: { dataset: 'synthetic fixture; not production calibration', sample_size: 40, notes: 'Only verifies interpolation logic.', reference_method: 'APP_MOCK_LR:fixture' },
  curves: { LISTENING: [{ input: 20, score: 100, lower: 80, upper: 120 }, { input: 80, score: 400, lower: 380, upper: 420 }],
    READING: [{ input: 20, score: 100, lower: 80, upper: 120 }, { input: 80, score: 400, lower: 380, upper: 420 }],
    SPEAKING: [{ input: 20, score: 40, lower: 20, upper: 60 }, { input: 80, score: 160, lower: 140, upper: 180 }],
    WRITING: [{ input: 20, score: 40, lower: 20, upper: 60 }, { input: 80, score: 160, lower: 140, upper: 180 }] } });
export function measurementSession(id: string, date: string, score: number, type = 'post-mini') {
  return { _id: id, test_type: type, status: 'SUBMITTED', started_at: date, submitted_at: date,
    assessment_snapshot: { ...measurementSnapshot(), measurement_profile: calibrationFixture() },
    result: { assessment_status: 'COMPLETED', score, skill_scores: { LISTENING: score, READING: score, SPEAKING: score, WRITING: score } } };
}
describe('Course measurement separates internal assessment from TOEIC estimates', () => {
  it('requires evidence, monotone inputs and valid native ranges; malformed nested data is rejected', () => {
    expect(validateCalibration(calibrationFixture())).toBeDefined();
    expect(() => validateCalibration({ ...calibrationFixture(), validation: { ...calibrationFixture().validation, notes: 1 as any } })).toThrow();
    expect(() => validateCalibration({ ...calibrationFixture(), curves: { SPEAKING: [{ input: 10, score: 300, lower: 0, upper: 400 }, { input: 50, score: 100, lower: 90, upper: 120 }] } })).toThrow();
    expect(() => validateCalibration({ ...calibrationFixture(), curves: { WRITING: [null, null] } as any })).toThrow();
  });
  it('uses an approved matched profile and does not extrapolate or invent a default mapping', () => {
    const snapshot: any = { ...measurementSnapshot(), measurement_profile: calibrationFixture() };
    expect(estimateSkill(50, 'SPEAKING', snapshot)).toMatchObject({ score: 100, lower: 80, upper: 120, max: 200 });
    expect(estimateSkill(90, 'SPEAKING', snapshot)).toBeNull();
    expect(estimateSkill(50, 'SPEAKING', measurementSnapshot())).toBeNull();
    snapshot.speaking.exercise_type = 'READ_ALOUD';
    expect(estimateSkill(50, 'SPEAKING', snapshot)).toBeNull();
  });
  it('does not subtract a self-declared /990 baseline from a /100 final score', () => {
    const report = buildCourseMeasurementReport({ course_id: 'course', baseline_score: 650, baseline_evidence: { kind: 'SELF_REPORTED', scale: 'TOEIC_LR_990', score: 650 } }, [measurementSession('final', '2026-02-02', 70, 'final-test')]);
    expect(report.internal.delta).toBeNull();
    expect(report.toeic.rows.every(row => row.delta === null)).toBe(true);
    expect(report.declared_baseline.score).toBe(650);
  });
  it('measures latest final rather than the best score and preserves declines with reference ranges', () => {
    const sessions = [measurementSession('first', '2026-01-01', 50), measurementSession('best-final', '2026-02-01', 80, 'final-test'), measurementSession('latest-final', '2026-02-02', 40, 'final-test')];
    const report = buildCourseMeasurementReport({ course_id: 'course', final_test_score: 80 }, sessions);
    expect(report.internal.latest.attempt_id).toBe('latest-final'); expect(report.internal.delta).toBe(-10);
    expect(report.toeic.rows.find(row => row.skill === 'SPEAKING')).toMatchObject({ delta: -20, comparable: true, delta_range: { lower: -60, upper: 20 } });
  });
  it('blocks comparisons across calibration versions or assessment groups', () => {
    const first = measurementSession('first', '2026-01-01', 50), final = measurementSession('last', '2026-02-01', 70, 'final-test');
    final.assessment_snapshot.measurement_profile.version = 'v2';
    expect(buildCourseMeasurementReport({ course_id: 'course' }, [first, final]).toeic.rows.every(row => row.delta === null)).toBe(true);
    final.assessment_snapshot.comparison_group = 'different';
    expect(buildCourseMeasurementReport({ course_id: 'course' }, [first, final]).internal.comparable).toBe(false);
  });
  it('keeps true zero internal scores but excludes unfinished, invalid and untyped legacy attempts', () => {
    const zero = measurementSession('zero', '2026-01-01', 0);
    const pending = measurementSession('pending', '2026-01-02', 80); pending.status = 'AWAITING_GRADING';
    const legacy = measurementSession('legacy', '2026-01-03', 80); legacy.assessment_snapshot.version = 'legacy';
    const invalid = measurementSession('invalid', '2026-01-04', 80); invalid.result.skill_scores.WRITING = null;
    const report = buildCourseMeasurementReport({ course_id: 'course' }, [zero, pending, legacy, invalid]);
    expect(report.timeline.map(point => point.attempt_id)).toEqual(['zero']);
    expect(report.internal.skills[0].current).toBe(0); expect(report.internal.delta).toBeNull();
  });
  it('does not compare internal totals produced with different skill weights', () => {
    const first = measurementSession('first', '2026-01-01', 50), final = measurementSession('final', '2026-02-01', 70, 'final-test');
    (final.assessment_snapshot as any).weights = { LISTENING: 1, READING: 1, SPEAKING: 2, WRITING: 1 };
    const report = buildCourseMeasurementReport({}, [first, final]);
    expect(report.internal.delta).toBeNull();
    expect(report.toeic.rows.every(row => row.current === null)).toBe(true);
  });
  it('compares an owned app mock baseline only with the same reference scoring method', () => {
    const progress = { course_id: 'course', baseline_evidence: { kind: 'EXAM_ATTEMPT', scale: 'TOEIC_LR_990', score: 400, method: 'APP_MOCK_LR:fixture' } };
    const report = buildCourseMeasurementReport(progress, [measurementSession('final', '2026-02-01', 50, 'final-test')]);
    expect(report.toeic.rows[0]).toMatchObject({ comparable: true, delta: 100 });
    progress.baseline_evidence.method = 'other';
    expect(buildCourseMeasurementReport(progress, [measurementSession('final', '2026-02-01', 50, 'final-test')]).toeic.rows[0].delta).toBeNull();
  });
  it('recomputes from reviewed session results instead of stale saved growth fields', () => {
    const first = measurementSession('first', '2026-01-01', 50), final = measurementSession('final', '2026-02-01', 70, 'final-test');
    final.result.score = 40; final.result.skill_scores.SPEAKING = 0;
    const report = buildCourseMeasurementReport({ course_id: 'course', total_score_growth: 999 }, [first, final]);
    expect(report.internal.delta).toBe(-10); expect(report.internal.skills.find(row => row.skill === 'SPEAKING').current).toBe(0);
    expect(report.toeic.rows.find(row => row.skill === 'SPEAKING').current).toBeNull();
  });
});
