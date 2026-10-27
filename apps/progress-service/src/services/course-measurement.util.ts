import { BadRequestException } from '@nestjs/common';

export const MEASUREMENT_SKILLS = ['LISTENING', 'READING', 'SPEAKING', 'WRITING'] as const;
export type MeasurementSkill = typeof MEASUREMENT_SKILLS[number];
export type ScoreEstimate = { score: number; lower: number; upper: number; max: number; method: string; profile_id?: string; profile_version?: string };
export interface CalibrationProfile {
  _id?: any; name: string; version: string; comparison_group: string;
  blueprint: Record<string, any>;
  validation: { dataset: string; sample_size: number; notes: string; reference_method: string };
  curves: Partial<Record<MeasurementSkill, Array<{ input: number; score: number; lower: number; upper: number }>>>;
  approved_by?: string; approved_at?: Date;
}
const finite = (x: any, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;

export function measurementBlueprint(snapshot: any) {
  const required = MEASUREMENT_SKILLS.filter(skill => snapshot.required?.includes(skill));
  return {
    version: snapshot.version,
    required,
    weights: Object.fromEntries(required.map(skill => [skill, snapshot.weights?.[skill] ?? 1])),
    listening_questions: (snapshot.questions || []).filter((q: any) => q.skill_type === 'LISTENING').length,
    reading_questions: (snapshot.questions || []).filter((q: any) => q.skill_type === 'READING').length,
    speaking_type: required.includes('SPEAKING') ? snapshot.speaking?.exercise_type || '' : '',
    speaking_standard: required.includes('SPEAKING') ? snapshot.speaking?.grading_standard || '' : '',
    speaking_level: required.includes('SPEAKING') ? snapshot.speaking?.cefr_level || '' : '',
    speaking_rubric: required.includes('SPEAKING') ? snapshot.speaking?.rubric || {} : {},
    writing_type: required.includes('WRITING') ? snapshot.writing?.exercise_type || '' : '',
    writing_standard: required.includes('WRITING') ? snapshot.writing?.grading_standard || '' : '',
    writing_level: required.includes('WRITING') ? snapshot.writing?.writing_level || '' : '',
    writing_rubric: required.includes('WRITING') ? snapshot.writing?.rubric || {} : {},
    duration_minutes: snapshot.duration_minutes,
  };
}
export function sameBlueprint(a: Record<string, any>, b: Record<string, any>) {
  const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  return !!a && !!b && JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}
export function validateCalibration(profile: CalibrationProfile) {
  const fail = (message: string) => { throw new BadRequestException(message); };
  const text = (value: any, max = 5000) => typeof value === 'string' && !!value.trim() && value.length <= max;
  if (!profile || !text(profile.name, 150) || !text(profile.version, 50) || typeof profile.comparison_group !== 'string' || !/^[a-zA-Z0-9_-]{3,100}$/.test(profile.comparison_group)) fail('Cần tên, phiên bản và nhóm đánh giá tương đương');
  const b = profile.blueprint;
  if (!b || b.version !== 'course-assessment-v2' || !Array.isArray(b.required) || !b.required.length ||
    b.required.some((skill: any) => !MEASUREMENT_SKILLS.includes(skill)) || new Set(b.required).size !== b.required.length ||
    !Number.isInteger(b.listening_questions) || !Number.isInteger(b.reading_questions) || b.listening_questions < 0 || b.reading_questions < 0 ||
    !finite(b.duration_minutes, 1, 240)) fail('Blueprint hiệu chuẩn không hợp lệ');
  if (!b.weights || b.required.some((skill: string) => !finite(b.weights[skill], Number.MIN_VALUE, Number.MAX_VALUE))) fail('Trọng số hiệu chuẩn cần là số dương hợp lệ');
  const expected = measurementBlueprint({ version: b.version, required: b.required, weights: b.weights,
    questions: [...Array.from({ length: Math.min(b.listening_questions, 1000) }, () => ({ skill_type: 'LISTENING' })), ...Array.from({ length: Math.min(b.reading_questions, 1000) }, () => ({ skill_type: 'READING' }))],
    speaking: { exercise_type: b.speaking_type, grading_standard: b.speaking_standard, cefr_level: b.speaking_level, rubric: b.speaking_rubric },
    writing: { exercise_type: b.writing_type, grading_standard: b.writing_standard, writing_level: b.writing_level, rubric: b.writing_rubric }, duration_minutes: b.duration_minutes });
  if (!sameBlueprint(b, expected)) fail('Blueprint cần đầy đủ trường và kỹ năng theo thứ tự chuẩn');
  const v = profile.validation;
  if (!v || !text(v.dataset) || !text(v.notes) || !text(v.reference_method, 200) || !Number.isInteger(v.sample_size) || v.sample_size < 1) fail('Cần nguồn dữ liệu đối chiếu, số mẫu và mô tả thẩm định');
  if (!profile.curves || !Object.keys(profile.curves).length) fail('Cần ít nhất một đường hiệu chuẩn');
  for (const [skill, curve] of Object.entries(profile.curves)) {
    if (!b.required.includes(skill) || !Array.isArray(curve) || curve.length < 2 || curve.length > 101) fail('Đường hiệu chuẩn không phù hợp blueprint');
    const max = ['LISTENING', 'READING'].includes(skill) ? 495 : 200;
    const min = max === 495 ? 5 : 0;
    curve.forEach((point: any, index: number) => {
      if (!point || typeof point !== 'object') fail('Điểm hiệu chuẩn không hợp lệ');
      const previous = curve[index - 1];
      if (!finite(point.input, 0, 100) || !finite(point.score, min, max) || !finite(point.lower, min, max) || !finite(point.upper, min, max) ||
        point.lower > point.score || point.score > point.upper || (previous && (point.input <= previous.input || point.score < previous.score))) fail('Điểm hiệu chuẩn cần tăng theo đầu vào và có khoảng tham chiếu hợp lệ');
    });
  }
  return profile;
}
export function estimateSkill(score: number, skill: MeasurementSkill, snapshot: any): ScoreEstimate | null {
  const profile: CalibrationProfile = snapshot.measurement_profile;
  if (!finite(score, 0, 100) || !profile?.approved_by || profile.comparison_group !== snapshot.comparison_group || !sameBlueprint(profile.blueprint, measurementBlueprint(snapshot))) return null;
  const curve = profile.curves[skill];
  if (!curve || score < curve[0].input || score > curve[curve.length - 1].input) return null;
  const hi = curve.findIndex(point => point.input >= score), right = curve[hi], left = curve[Math.max(0, hi - 1)];
  const fraction = right.input === left.input ? 0 : (score - left.input) / (right.input - left.input);
  const interpolate = (key: 'score' | 'lower' | 'upper') => left[key] + fraction * (right[key] - left[key]);
  const max = ['LISTENING', 'READING'].includes(skill) ? 495 : 200, step = max === 495 ? 5 : 10;
  return { score: Math.round(interpolate('score') / step) * step,
    lower: Math.max(max === 495 ? 5 : 0, Math.floor(interpolate('lower') / step) * step),
    upper: Math.min(max, Math.ceil(interpolate('upper') / step) * step), max,
    method: profile.validation.reference_method, profile_id: String(profile._id), profile_version: profile.version };
}
export function buildCourseMeasurementReport(progress: any, sessions: any[]) {
  const timeline = sessions.filter(session => session.status === 'SUBMITTED' && session.result?.assessment_status === 'COMPLETED' &&
    session.assessment_snapshot?.version === 'course-assessment-v2' && finite(session.result.score, 0, 100) &&
    session.assessment_snapshot.required.every((skill: MeasurementSkill) => finite(session.result.skill_scores?.[skill], 0, 100)))
    .sort((a, b) => new Date(a.submitted_at || a.started_at).getTime() - new Date(b.submitted_at || b.started_at).getTime())
    .map(session => {
      const snapshot = session.assessment_snapshot;
      const estimates: Partial<Record<MeasurementSkill | 'LISTENING_READING', ScoreEstimate>> = {};
      for (const skill of MEASUREMENT_SKILLS) {
        const estimate = estimateSkill(session.result.skill_scores[skill], skill, snapshot);
        if (estimate) estimates[skill] = estimate;
      }
      if (estimates.LISTENING && estimates.READING) estimates.LISTENING_READING = { ...estimates.LISTENING,
        score: estimates.LISTENING.score + estimates.READING.score, lower: estimates.LISTENING.lower + estimates.READING.lower,
        upper: estimates.LISTENING.upper + estimates.READING.upper, max: 990 };
      return { attempt_id: String(session._id), stage: session.test_type === 'final-test' ? 'Cuối khóa' : `Chương ${snapshot.order_index}`,
        test_type: session.test_type, assessed_at: session.submitted_at || session.started_at, score: session.result.score,
        skill_scores: session.result.skill_scores, estimates, comparison_group: snapshot.comparison_group || '', blueprint: measurementBlueprint(snapshot),
        measurement_warning: snapshot.measurement_warning || null };
    });
  // The latest completed final is the outcome measurement; best score remains a separate course-grade metric.
  const finals = timeline.filter(point => point.test_type === 'final-test');
  const final = finals[finals.length - 1];
  const latest = final || timeline[timeline.length - 1];
  const baseline = timeline.find(point => point.test_type !== 'final-test' && (!latest || new Date(point.assessed_at).getTime() < new Date(latest.assessed_at).getTime()));
  const internalComparable = !!baseline && !!latest && baseline !== latest && !!baseline.comparison_group && baseline.comparison_group === latest.comparison_group && sameBlueprint(baseline.blueprint, latest.blueprint);
  const skillRows = MEASUREMENT_SKILLS.map(skill => ({ skill, baseline: baseline?.skill_scores[skill] ?? null,
    current: latest?.skill_scores[skill] ?? null, delta: internalComparable && finite(baseline?.skill_scores[skill], 0, 100) && finite(latest?.skill_scores[skill], 0, 100) ? latest.skill_scores[skill] - baseline.skill_scores[skill] : null }));
  const toeicRows = (['LISTENING_READING', 'SPEAKING', 'WRITING'] as const).map(skill => {
    const current = latest?.estimates[skill] || null;
    let before = baseline?.estimates[skill] || null;
    let source = before ? 'FIRST_CHECKPOINT_ESTIMATE' : null;
    const evidence = progress.baseline_evidence;
    if (skill === 'LISTENING_READING' && evidence?.kind === 'EXAM_ATTEMPT' && evidence.scale === 'TOEIC_LR_990') {
      before = { score: evidence.score, lower: evidence.score, upper: evidence.score, max: 990, method: evidence.method };
      source = 'VERIFIED_APP_MOCK_TEST';
    }
    const sameMethod = !!before && !!current && before.method === current.method;
    const sameVersion = source === 'VERIFIED_APP_MOCK_TEST' || (before?.profile_id === current?.profile_id && before?.profile_version === current?.profile_version);
    const comparable = sameMethod && sameVersion && (source === 'VERIFIED_APP_MOCK_TEST' || internalComparable);
    return { skill, baseline: before, current, comparable, baseline_source: source,
      delta: comparable ? current.score - before.score : null,
      delta_range: comparable ? { lower: current.lower - before.upper, upper: current.upper - before.lower } : null,
      reason: !current ? 'Chưa có hiệu chuẩn phù hợp hoặc điểm nằm ngoài miền dữ liệu đã thẩm định.' : !before ? 'Chưa có mốc đầu vào tương ứng.' : !comparable ? 'Hai mốc chưa có cùng phương pháp/phiên bản đo để so sánh.' : null };
  });
  return { version: 'course-measurement-v1', course_id: progress.course_id, timeline,
    internal: { scale: 'COURSE_INTERNAL_100', baseline: baseline || null, latest: latest || null, comparable: internalComparable,
      delta: internalComparable ? latest.score - baseline.score : null,
      reason: internalComparable ? null : 'Điểm các chặng vẫn được theo dõi; chỉ tính chênh lệch khi đề có cùng nhóm tương đương và cấu trúc đánh giá.', skills: skillRows },
    toeic: { label: 'TOEIC ước tính từ dữ liệu hiệu chuẩn; không phải điểm thi chính thức', rows: toeicRows },
    declared_baseline: progress.baseline_evidence?.kind === 'SELF_REPORTED' ? progress.baseline_evidence : null,
    recommendations: skillRows.filter(row => typeof row.current === 'number').sort((a, b) => a.current - b.current).slice(0, 2).map(row => ({ skill: row.skill, score: row.current, message: `Ưu tiên luyện ${row.skill.toLowerCase()} và làm bài đánh giá tương đương để kiểm tra tiến bộ.` })),
    policy: 'LATEST_COMPLETED_FINAL; FIRST_CHECKPOINT_IS_NOT_PRE_COURSE; NO_CAUSAL_CLAIM',
  };
}
