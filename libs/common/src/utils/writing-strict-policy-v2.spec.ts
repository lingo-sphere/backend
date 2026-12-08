import { writingLengthFacts } from './writing-length.util';
import { writingOutputSchema } from './writing-output-schema.util';
import {
  applySemiCompensatoryBlend,
  applyWritingScorePolicy,
  bandForWritingScore,
  clampScoreToWritingBand,
  computeWeightedWritingErrors,
  estimateWritingCefr,
  grammarCapFromWeightedErrors,
  inferWritingErrorSeverity,
  smoothScaleBelowCap,
  WRITING_SCORE_POLICY,
  type WritingTaskAssessment,
} from './writing-score-policy.util';
import { validatedWritingResult, writingProfile } from './writing-grading.util';
import { reviewWritingFeedback } from '../../../../apps/ai-service/src/services/writing-feedback-review';

const makeAssessment = (outcome: WritingTaskAssessment['outcome']): WritingTaskAssessment => ({
  outcome,
  reason: 'Kiểm thử chính sách điểm số cho bài làm.',
  requirements: [
    {
      requirement_id: 'R0',
      text: 'Main task',
      status: outcome === 'ON_TASK' ? 'MET' : outcome === 'PARTIAL' ? 'PARTIAL' : 'MISSING',
      evidence: outcome === 'OFF_TOPIC' || outcome === 'UNGRADABLE' ? [] : ['sample'],
    },
  ],
});

describe('Writing Strictness & Psychometrics v2 (Gói 1–12)', () => {
  it('Gói 1 & 7 & 9: outputs Evidence-First, Band-First, Score-Last JSON schema with error severity', () => {
    const schema = writingOutputSchema({
      exercise_type: 'WRITE_EMAIL',
      grading_standard: 'PRACTICAL',
      grading_version: 'writing-v4',
      task_prompt: 'Reply to customer about invoice.',
      student_submission: 'Dear customer, we fixed your invoice.',
      rubric: {},
    }) as any;
    const keys = Object.keys(schema.properties);
    expect(keys.indexOf('grammar_errors')).toBeLessThan(keys.indexOf('criteria_bands'));
    expect(keys.indexOf('criteria_feedback')).toBeLessThan(keys.indexOf('criteria_bands'));
    expect(keys.indexOf('criteria_bands')).toBeLessThan(keys.indexOf('criteria_scores'));
    expect(keys.indexOf('criteria_scores')).toBeLessThan(keys.indexOf('score_reason'));
    expect(schema.properties.grammar_errors.items.properties.severity.enum).toEqual([
      'MINOR',
      'MODERATE',
      'MAJOR',
    ]);
  });

  it('Gói 2 & 10: computes 0ms server diagnostics (length_ratio, TTR, prompt_overlap, complex_sentence_ratio)', () => {
    const copied = writingLengthFacts({
      task_prompt: 'Describe the scene at the airport boarding gate overlooking the parked airplane on the tarmac.',
      student_submission:
        'Describe the scene at the airport boarding gate overlooking the parked airplane on the tarmac. The scene at the airport boarding gate is overlooking the parked airplane on the tarmac.',
      min_words: 45,
    });
    expect(copied.prompt_overlap_ratio).toBeGreaterThanOrEqual(0.65);

    const padded = writingLengthFacts({
      task_prompt: 'Discuss equal paid parental leave.',
      student_submission:
        'Equal paid parental leave is good for fathers and mothers. Equal paid parental leave helps fathers and mothers get equal paid parental leave. Equal paid parental leave is good for fathers and mothers and equal paid parental leave is good for every family. Equal paid parental leave helps fathers and mothers get equal paid parental leave because equal paid parental leave is good for fathers and mothers. Equal paid parental leave is good for fathers and mothers and equal paid parental leave helps fathers and mothers.',
      min_words: 200,
    });
    expect(padded.word_count).toBeGreaterThanOrEqual(80);
    expect(padded.unique_word_ratio).toBeLessThan(0.28);

    const complex = writingLengthFacts({
      task_prompt: 'Opinion on remote work.',
      student_submission:
        'Although remote work reduces daily commuting fatigue, I believe a traditional office fosters stronger mentorship. Moreover, spontaneous conversations often spark innovative solutions that rigid video meetings fail to replicate.',
      min_words: 30,
    });
    expect(complex.complex_sentence_ratio).toBeGreaterThanOrEqual(0.5);
    expect(complex.prompt_overlap_ratio).toBeLessThan(0.1);
  });

  it('Gói 7: weights error severity properly (minor punctuation vs moderate/major grammar)', () => {
    const fourMinor = computeWeightedWritingErrors(
      [
        { category: 'PUNCTUATION', severity: 'MINOR' },
        { category: 'PUNCTUATION', severity: 'MINOR' },
        { category: 'SPELLING', severity: 'MINOR' },
        { category: 'STYLE', severity: 'MINOR' },
      ],
      80,
    );
    expect(fourMinor.weighted_error_points).toBe(1.2);
    expect(grammarCapFromWeightedErrors(fourMinor.weighted_error_points, fourMinor.weighted_error_density_per_100w)).toBeNull();

    const fiveGrammar = computeWeightedWritingErrors(
      [
        { category: 'GRAMMAR', severity: 'MAJOR' },
        { category: 'GRAMMAR', severity: 'MODERATE' },
        { category: 'GRAMMAR', severity: 'MODERATE' },
        { category: 'GRAMMAR', severity: 'MODERATE' },
        { category: 'GRAMMAR', severity: 'MODERATE' },
      ],
      83,
    );
    expect(fiveGrammar.weighted_error_points).toBe(6);
    expect(fiveGrammar.weighted_error_density_per_100w).toBeGreaterThan(7);
    expect(grammarCapFromWeightedErrors(fiveGrammar.weighted_error_points, fiveGrammar.weighted_error_density_per_100w)).toBe(68);
  });

  it('Gói 8: semi-compensatory blend preserves balanced scores and drags lopsided broken-core scores', () => {
    expect(applySemiCompensatoryBlend(85, { task_achievement: 85, grammatical_accuracy: 85 })).toBe(85);
    expect(applySemiCompensatoryBlend(81, { task_achievement: 96, grammatical_accuracy: 32 })).toBe(74);
  });

  it('Gói 9: band-first clamping enforces strict consistency between criteria_bands and criteria_scores', () => {
    expect(clampScoreToWritingBand(85, 'B3')).toBe(69);
    expect(clampScoreToWritingBand(62, 'B3')).toBe(62);
    expect(clampScoreToWritingBand(10, 'B0')).toBe(0);
    expect(bandForWritingScore(86)).toBe('B5');
    expect(bandForWritingScore(48)).toBe('B2');
  });

  it('Gói 3: smooth scaling is strictly monotonic across 0..100 for every ceiling tier (zero clumping, never exceeds cap)', () => {
    for (const cap of [25, 39, 49, 65, 75, 79]) {
      let prev = -1;
      for (let r = 0; r <= 100; r++) {
        const { finalScore } = smoothScaleBelowCap(r, cap);
        expect(finalScore).toBeGreaterThanOrEqual(prev);
        expect(finalScore).toBeLessThanOrEqual(cap);
        prev = finalScore;
      }
      // Verify real differentiation between R=55 and R=95 under the same cap
      const low = smoothScaleBelowCap(55, cap).finalScore;
      const high = smoothScaleBelowCap(95, cap).finalScore;
      expect(high).toBeGreaterThan(low);
    }
  });

  it('Gói 3: enforces full 0–100 deterministic ceiling ladder on real audit failure patterns', () => {
    // OFF_TOPIC -> 0
    const offTopic = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 75, makeAssessment('OFF_TOPIC'), true, {
      word_count: 80, min_words: 70, task_achievement: 0, grammatical_accuracy: 95,
    });
    expect(offTopic.final_score).toBe(0);
    expect(offTopic.applied_cap).toBe(0);

    // Heavy prompt copy -> cap 25
    const promptCopy = applyWritingScorePolicy('PRACTICAL', 'DESCRIBE_PICTURE', 68, makeAssessment('PARTIAL'), true, {
      word_count: 38, min_words: 45, length_ratio: 0.84, prompt_overlap_ratio: 0.72, task_achievement: 35, grammatical_accuracy: 70,
    });
    expect(promptCopy.applied_cap).toBe(25);
    expect(promptCopy.final_score).toBeLessThanOrEqual(25);

    // 37/200 words (18.5%) -> cap 39 (previously scored 78!)
    const veryShort = applyWritingScorePolicy('PRACTICAL', 'EXPRESS_OPINION', 78, makeAssessment('PARTIAL'), true, {
      word_count: 37, min_words: 200, length_ratio: 0.185, task_achievement: 40, grammatical_accuracy: 95,
    });
    expect(veryShort.applied_cap).toBe(39);
    expect(veryShort.final_score).toBeLessThanOrEqual(39);

    // 78/200 words (39%) -> cap 49 (previously scored 80!)
    const shortEssay = applyWritingScorePolicy('PRACTICAL', 'EXPRESS_OPINION', 80, makeAssessment('PARTIAL'), true, {
      word_count: 78, min_words: 200, length_ratio: 0.39, task_achievement: 42, grammatical_accuracy: 95,
    });
    expect(shortEssay.applied_cap).toBe(49);
    expect(shortEssay.final_score).toBeLessThanOrEqual(49);

    // Visual >=50% contradicted -> cap 49 (previously scored 80!)
    const wrongPic = applyWritingScorePolicy('PRACTICAL', 'DESCRIBE_PICTURE', 80, makeAssessment('PARTIAL'), true, {
      word_count: 54, min_words: 50, length_ratio: 1.08, visual_contradicted_count: 2, visual_contradicted_ratio: 0.67, task_achievement: 45, grammatical_accuracy: 95,
    });
    expect(wrongPic.applied_cap).toBe(49);
    expect(wrongPic.final_score).toBeLessThanOrEqual(49);

    // Email 5 errors / 83w (density 7.2/100w) -> cap 75 (previously scored 91!)
    const email5Errs = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 86, makeAssessment('ON_TASK'), true, {
      word_count: 83, min_words: 65, length_ratio: 1.27, weighted_error_points: 6, weighted_error_density_per_100w: 7.2, task_achievement: 90, grammatical_accuracy: 68,
    });
    expect(email5Errs.applied_cap).toBe(75);
    expect(email5Errs.final_score).toBeLessThanOrEqual(75);

    // Passive-aggressive / client-blaming email (register < 68) -> cap 75 (previously scored 95-97!)
    const rudeEmail = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 83, makeAssessment('ON_TASK'), true, {
      word_count: 95, min_words: 70, length_ratio: 1.35, task_achievement: 85, grammatical_accuracy: 89, register: 65,
    });
    expect(rudeEmail.applied_cap).toBe(75);
    expect(rudeEmail.reason_code).toBe('EMAIL_REGISTER_FAILURE');
    expect(rudeEmail.final_score).toBeGreaterThanOrEqual(66);
    expect(rudeEmail.final_score).toBeLessThanOrEqual(75);

    const politeEmail = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 83, makeAssessment('ON_TASK'), true, {
      word_count: 95, min_words: 70, length_ratio: 1.35, task_achievement: 85, grammatical_accuracy: 89, register: 72,
    });
    expect(politeEmail.applied_cap).toBeNull();
    expect(politeEmail.final_score).toBe(83);

    // PARTIAL wrong date (previously scored 89!) -> cap 79 with smooth scaling
    const wrongDate = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 89, makeAssessment('PARTIAL'), true, {
      word_count: 96, min_words: 70, length_ratio: 1.37, task_achievement: 70, grammatical_accuracy: 95,
    });
    expect(wrongDate.applied_cap).toBe(79);
    expect(wrongDate.final_score).toBeLessThanOrEqual(79);
    expect(wrongDate.final_score).toBeGreaterThanOrEqual(72);

    // Clean strong C1 essay OVER max_words -> uncapped!
    const strongC1 = applyWritingScorePolicy('PRACTICAL', 'EXPRESS_OPINION', 91, makeAssessment('ON_TASK'), true, {
      word_count: 350, min_words: 200, length_ratio: 1.75, unique_word_ratio: 0.62, prompt_overlap_ratio: 0.04, task_achievement: 92, grammatical_accuracy: 90,
    });
    expect(strongC1.applied_cap).toBeNull();
    expect(strongC1.final_score).toBe(91);
  });

  it('Gói 4: rebalances WRITE_EMAIL default weights to [30, 25, 15, 12, 8, 10]', () => {
    const profile = writingProfile({
      exercise_type: 'WRITE_EMAIL',
      grading_standard: 'PRACTICAL',
      rubric: {},
    });
    expect(profile.weights).toEqual({
      task_achievement: 30,
      grammatical_accuracy: 25,
      lexical_resource: 15,
      coherence: 12,
      naturalness: 8,
      register: 10,
    });
  });

  it('Gói 11: estimates CEFR relative to exercise target level with strict low-score ceilings', () => {
    expect(estimateWritingCefr('A2', 96, { grammatical_accuracy: 95, lexical_resource: 95 })).toBe('B1');
    expect(estimateWritingCefr('B2', 84, { grammatical_accuracy: 85, lexical_resource: 82 })).toBe('B2');
    expect(estimateWritingCefr('B2', 42, { grammatical_accuracy: 40, lexical_resource: 45 })).toBe('B1');
    expect(estimateWritingCefr('C1', 31, { grammatical_accuracy: 52, lexical_resource: 45 })).toBe('A2');
    expect(estimateWritingCefr('C1', 18, { grammatical_accuracy: 20, lexical_resource: 20 })).toBe('A1');
    expect(estimateWritingCefr('C1', 96, { grammatical_accuracy: 95, lexical_resource: 94 })).toBe('C2');
  });

  it('Gói 12: enforces single unified writing-task-gate-v2 policy with no legacy v1 bypass', () => {
    const partialDefault = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 85, makeAssessment('PARTIAL'));
    expect(partialDefault.version).toBe(WRITING_SCORE_POLICY);
    expect(partialDefault.applied_cap).toBe(79);
    expect(partialDefault.final_score).toBeLessThanOrEqual(79);

    const toeicPolicy = applyWritingScorePolicy('TOEIC', 'WRITE_EMAIL', 3, makeAssessment('PARTIAL'));
    expect(toeicPolicy.version).toBe(WRITING_SCORE_POLICY);
    expect(toeicPolicy.final_score).toBe(3);
  });

  it('End-to-end validatedWritingResult integrates band clamping, grammar density cap, smooth cap, and CEFR', () => {
    const submission =
      'Dear Ms. Rostova, Thank you for inform us about your schedule change. Your modified dates has been confirmed with zero fees. Our shuttle service are also scheduled to operate at 10:30 PM. Could you provide your flight number when you will arrive? We look forward to welcome you.';
    const task = {
      exercise_type: 'WRITE_EMAIL',
      grading_standard: 'PRACTICAL',
      writing_level: 'B1',
      task_prompt: 'Reply confirming dates, shuttle, and asking flight number.',
      source_text: 'Hello Reservations Desk, please update my booking from Sept 11 to Sept 14 and confirm the shuttle.',
      student_submission: submission,
      rubric: {},
      min_words: 45,
      max_words: 115,
    };
    const modelOutput = {
      task_assessment: {
        outcome: 'ON_TASK',
        reason: 'Đủ 3 yêu cầu nhưng có nhiều lỗi ngữ pháp cơ bản.',
        requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['Your modified dates has been confirmed'] }],
      },
      grammar_errors: [
        { original: 'for inform us', corrected: 'for informing us', category: 'GRAMMAR', severity: 'MODERATE', rule_code: null, target_phrase: null, explanation: 'Sau giới từ dùng V-ing.' },
        { original: 'dates has been confirmed', corrected: 'dates have been confirmed', category: 'GRAMMAR', severity: 'MAJOR', rule_code: null, target_phrase: null, explanation: 'Chủ ngữ số nhiều.' },
        { original: 'service are also', corrected: 'service is also', category: 'GRAMMAR', severity: 'MODERATE', rule_code: null, target_phrase: null, explanation: 'Chủ ngữ số ít.' },
        { original: 'when you will arrive', corrected: 'when you arrive', category: 'GRAMMAR', severity: 'MODERATE', rule_code: null, target_phrase: null, explanation: 'Mệnh đề thời gian không dùng will.' },
        { original: 'to welcome you', corrected: 'to welcoming you', category: 'GRAMMAR', severity: 'MODERATE', rule_code: null, target_phrase: null, explanation: 'look forward to + V-ing.' },
      ],
      learning_observations: [],
      strengths: ['Đủ ý chính.'],
      weaknesses: ['Sai ngữ pháp cơ bản lặp lại nhiều lần.'],
      actionable_tips: ['Ôn lại hòa hợp chủ-vị và V-ing sau giới từ.'],
      criteria_feedback: {
        task_achievement: { comment: 'Đủ ý.', evidence: [] },
        grammatical_accuracy: { comment: '5 lỗi ngữ pháp.', evidence: [] },
        lexical_resource: { comment: 'Từ vựng rõ.', evidence: [] },
        coherence: { comment: 'Mạch lạc.', evidence: [] },
        naturalness: { comment: 'Khá tự nhiên.', evidence: [] },
        register: { comment: 'Lịch sự.', evidence: [] },
      },
      criteria_bands: {
        task_achievement: 'B5',
        grammatical_accuracy: 'B5', // AI tried to over-score G=82!
        lexical_resource: 'B5',
        coherence: 'B5',
        naturalness: 'B4',
        register: 'B5',
      },
      criteria_scores: {
        task_achievement: 88,
        grammatical_accuracy: 82, // Server MUST clamp this down due to error density!
        lexical_resource: 84,
        coherence: 84,
        naturalness: 76,
        register: 86,
      },
      raw_score: null,
      score_reason: 'Bài đủ ý nhưng mắc 5 lỗi ngữ pháp trong 52 từ.',
      improved_version: submission,
    };
    const res = validatedWritingResult(modelOutput, task as any);
    expect(res.score_policy?.version).toBe(WRITING_SCORE_POLICY);
    expect(res.criteria_scores.grammatical_accuracy).toBeLessThanOrEqual(42); // 6 pts / 50w = 12/100w -> G <= 42
    expect(res.overall_score).toBeLessThanOrEqual(49); // Tier 49 smooth cap triggered!
    expect(res.estimated_cefr).toBe('A2'); // B1 task scored <=49 drops estimated CEFR to A2
  });

  it('Hardening #1: promotes core grammar rule_codes from MINOR to MODERATE and closes short/long/1-3 error gaps', () => {
    // AI tried to downgrade SUBJECT_VERB_AGREEMENT and VERB_FORM to MINOR (0.4) -> server floors at MODERATE (1.0)
    expect(inferWritingErrorSeverity('GRAMMAR', 'MINOR', 'SUBJECT_VERB_AGREEMENT')).toBe('MODERATE');
    expect(inferWritingErrorSeverity('GRAMMAR', 'MINOR', 'VERB_FORM')).toBe('MODERATE');
    expect(inferWritingErrorSeverity('PUNCTUATION', 'MINOR', 'PUNCTUATION')).toBe('MINOR');

    // Short task (35w picture) with 3 real errors (density 8.6/100w, wErr=3.0) -> G <= 55, Tier 65
    expect(grammarCapFromWeightedErrors(3.0, 8.6, 35, 3)).toBe(55);
    const shortPic = applyWritingScorePolicy('PRACTICAL', 'DESCRIBE_PICTURE', 84, makeAssessment('ON_TASK'), true, {
      word_count: 35, min_words: 30, length_ratio: 1.16, weighted_error_points: 3.0, weighted_error_density_per_100w: 8.6, substantive_error_count: 3, task_achievement: 85, grammatical_accuracy: 55,
    });
    expect(shortPic.applied_cap).toBe(65);
    expect(shortPic.reason_code).toBe('HIGH_ERROR_DENSITY');

    // Long 300w essay with 10 real errors (density 3.3/100w < 5) -> caught by absolute volume (>=8 pts -> G<=68, Tier 75)
    expect(grammarCapFromWeightedErrors(10, 3.3, 300, 10)).toBe(68);
    const longEssay10 = applyWritingScorePolicy('PRACTICAL', 'EXPRESS_OPINION', 86, makeAssessment('ON_TASK'), true, {
      word_count: 300, min_words: 200, length_ratio: 1.5, weighted_error_points: 10, weighted_error_density_per_100w: 3.3, substantive_error_count: 10, task_achievement: 88, grammatical_accuracy: 68,
    });
    expect(longEssay10.applied_cap).toBe(75);
    expect(longEssay10.final_score).toBeLessThanOrEqual(75);

    // 1 substantive error -> G <= 90, Overall <= 92 (never fake 95-100); 2 substantive errors -> G <= 82, Overall <= 85
    expect(grammarCapFromWeightedErrors(1.0, 1.2, 85, 1)).toBe(90);
    expect(grammarCapFromWeightedErrors(2.0, 2.4, 85, 2)).toBe(82);
    const oneErr = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 96, makeAssessment('ON_TASK'), true, {
      word_count: 85, min_words: 65, length_ratio: 1.3, weighted_error_points: 1.0, weighted_error_density_per_100w: 1.2, substantive_error_count: 1, task_achievement: 96, grammatical_accuracy: 90,
    });
    expect(oneErr.applied_cap).toBe(92);
    expect(oneErr.final_score).toBeLessThanOrEqual(92);

    const twoErrs = applyWritingScorePolicy('PRACTICAL', 'WRITE_EMAIL', 90, makeAssessment('ON_TASK'), true, {
      word_count: 85, min_words: 65, length_ratio: 1.3, weighted_error_points: 2.0, weighted_error_density_per_100w: 2.4, substantive_error_count: 2, task_achievement: 92, grammatical_accuracy: 82,
    });
    expect(twoErrs.applied_cap).toBe(85);
    expect(twoErrs.final_score).toBeLessThanOrEqual(85);
  });

  it('Hardening #2: enforces server-side underlength, B2/C1 simplistic range, naturalness, essay coherence & missing_keywords guards', () => {
    // Missing keywords detection (inflections accepted, omitted caught)
    const kwFacts = writingLengthFacts({
      student_submission: 'The passengers are arriving at the airport gate with heavy bags.',
      keywords: ['arrive', 'bag', 'boarding pass'],
    });
    expect(kwFacts.missing_keywords).toEqual(['boarding pass']);

    // Essay coherence breakdown (<60) triggers Tier 65 even when task_achievement is 68
    const contradict = applyWritingScorePolicy('PRACTICAL', 'EXPRESS_OPINION', 78, makeAssessment('PARTIAL'), true, {
      word_count: 210, min_words: 200, length_ratio: 1.05, task_achievement: 68, grammatical_accuracy: 86, coherence: 52,
    });
    expect(contradict.applied_cap).toBe(65);
    expect(contradict.reason_code).toBe('ESSAY_COHERENCE_BREAKDOWN');

    // End-to-end underlength (<30%) forces G, Lex, Coh, Nat <= 60 even if AI returned 85-90!
    const shortSubmission = 'I strongly agree with renewable energy. Clean power is very good for our earth.';
    const shortRes = validatedWritingResult(
      {
        task_assessment: { outcome: 'PARTIAL', reason: 'Quá ngắn so với yêu cầu 200 từ.', requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['I strongly agree with renewable energy.'] }] },
        grammar_errors: [],
        learning_observations: [],
        strengths: ['Rõ quan điểm.'],
        weaknesses: ['Quá ngắn.'],
        actionable_tips: ['Viết đủ ít nhất 200 từ.'],
        criteria_feedback: {
          task_achievement: { comment: 'Quá ngắn.', evidence: [] },
          grammatical_accuracy: { comment: 'Hai câu đúng.', evidence: [] },
          lexical_resource: { comment: 'Đơn giản.', evidence: [] },
          coherence: { comment: 'Chưa có đoạn.', evidence: [] },
          naturalness: { comment: 'Ổn.', evidence: [] },
          register: { comment: 'Ổn.', evidence: [] },
        },
        criteria_bands: { task_achievement: 'B1', grammatical_accuracy: 'B5', lexical_resource: 'B5', coherence: 'B4', naturalness: 'B5', register: 'B5' },
        criteria_scores: { task_achievement: 32, grammatical_accuracy: 88, lexical_resource: 85, coherence: 75, naturalness: 86, register: 80 },
        raw_score: null,
        score_reason: 'Quá ngắn.',
        improved_version: shortSubmission,
      },
      {
        exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', writing_level: 'C1',
        task_prompt: 'Discuss renewable energy.', student_submission: shortSubmission, min_words: 200, rubric: {},
      } as any,
    );
    expect(shortRes.criteria_scores.grammatical_accuracy).toBeLessThanOrEqual(60);
    expect(shortRes.criteria_scores.lexical_resource).toBeLessThanOrEqual(60);
    expect(shortRes.criteria_scores.coherence).toBeLessThanOrEqual(60);
    expect(shortRes.criteria_scores.naturalness).toBeLessThanOrEqual(60);
    expect(shortRes.overall_score).toBeLessThanOrEqual(39);

    // End-to-end B2/C1 simplistic A2 short-sentence range guard (G, Lex <= 78)
    const simpleC1 = 'Cars are fast. Buses are cheap. Trains are safe. Bikes are healthy. Walking is free. People travel daily. Traffic is bad.';
    const rangeRes = validatedWritingResult(
      {
        task_assessment: { outcome: 'ON_TASK', reason: 'Đủ ý cơ bản.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['Cars are fast.'] }] },
        grammar_errors: [],
        learning_observations: [],
        strengths: ['Không sai ngữ pháp.'],
        weaknesses: ['Câu quá đơn giản cho trình độ C1.'],
        actionable_tips: ['Dùng mệnh đề phụ thuộc và câu phức.'],
        criteria_feedback: {
          task_achievement: { comment: 'Đủ ý.', evidence: [] },
          grammatical_accuracy: { comment: 'Đúng nhưng đơn giản.', evidence: [] },
          lexical_resource: { comment: 'Cơ bản.', evidence: [] },
          coherence: { comment: 'Liệt kê ngắn.', evidence: [] },
          naturalness: { comment: 'Đơn điệu.', evidence: [] },
          register: { comment: 'Trung tính.', evidence: [] },
        },
        criteria_bands: { task_achievement: 'B5', grammatical_accuracy: 'B6', lexical_resource: 'B6', coherence: 'B4', naturalness: 'B4', register: 'B5' },
        criteria_scores: { task_achievement: 82, grammatical_accuracy: 92, lexical_resource: 90, coherence: 75, naturalness: 75, register: 82 },
        raw_score: null,
        score_reason: 'Câu đơn giản.',
        improved_version: simpleC1,
      },
      {
        exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', writing_level: 'C1',
        task_prompt: 'Discuss urban transport.', student_submission: simpleC1, min_words: 20, rubric: {},
      } as any,
    );
    expect(rangeRes.criteria_scores.grammatical_accuracy).toBeLessThanOrEqual(78);
    expect(rangeRes.criteria_scores.lexical_resource).toBeLessThanOrEqual(78);
  });

  it('Hardening #3: Pass-2 reviewWritingFeedback never re-inflates lowered scores via stale Pass-1 criteria_bands', async () => {
    const submission = 'He go to work yesterday. She have many book.';
    const task: any = {
      exercise_type: 'DESCRIBE_PICTURE', grading_standard: 'PRACTICAL', writing_level: 'B1',
      task_prompt: 'Describe the photo.', image_description: 'People going to work.',
      student_submission: submission, min_words: 8, rubric: {},
    };
    // Simulate Pass 1 that missed documenting edits in improved_version and over-scored G=85 (B5)
    const pass1 = validatedWritingResult(
      {
        task_assessment: { outcome: 'ON_TASK', reason: 'Bài viết đã mô tả đúng nội dung ảnh.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['He go to work yesterday.'] }] },
        grammar_errors: [],
        learning_observations: [],
        strengths: ['Rõ ý.'],
        weaknesses: ['Cần sửa ngữ pháp.'],
        actionable_tips: ['Chia động từ quá khứ.'],
        criteria_feedback: {
          task_achievement: { comment: 'Đủ ý.', evidence: [] },
          grammatical_accuracy: { comment: 'Tạm ổn.', evidence: [] },
          lexical_resource: { comment: 'Ổn.', evidence: [] },
          coherence: { comment: 'Ổn.', evidence: [] },
          naturalness: { comment: 'Ổn.', evidence: [] },
          register: { comment: 'Ổn.', evidence: [] },
        },
        criteria_bands: { task_achievement: 'B5', grammatical_accuracy: 'B5', lexical_resource: 'B5', coherence: 'B5', naturalness: 'B5', register: 'B5' },
        criteria_scores: { task_achievement: 85, grammatical_accuracy: 85, lexical_resource: 82, coherence: 82, naturalness: 80, register: 85 },
        raw_score: null,
        score_reason: 'Bài tạm ổn.',
        improved_version: 'He went to work yesterday. She has many books.',
      },
      task,
    );
    const mockEngine: any = {
      generateCompletion: jest.fn().mockResolvedValue({
        success: true,
        model: 'gemini-test',
        json: {
          sentence_reviews: {
            S1: { corrected: 'He went to work yesterday.', category: 'GRAMMAR', severity: 'MODERATE', rule_code: 'TENSES_PAST_SIMPLE', explanation: 'Quá khứ đơn phải dùng went.' },
            S2: { corrected: 'She has many books.', category: 'GRAMMAR', severity: 'MAJOR', rule_code: 'SUBJECT_VERB_AGREEMENT', explanation: 'Chủ ngữ số ít dùng has và danh từ số nhiều books.' },
          },
          criteria_scores: { task_achievement: 95, grammatical_accuracy: 58, lexical_resource: 90, coherence: 95, naturalness: 60, register: 95 },
          criteria_feedback: pass1.criteria_feedback,
          score_reason: 'Cả hai câu đều sai ngữ pháp cơ bản.',
          strengths: ['Rõ ý.'],
          weaknesses: ['Sai động từ và số nhiều.'],
          actionable_tips: ['Ôn thì quá khứ và hòa hợp chủ vị.'],
        },
      }),
    };
    const reviewed = await reviewWritingFeedback(mockEngine, pass1, task);
    // Must stay <= 58 (actually capped <= 42 by error density 3/9w = 33/100w!), NEVER pulled back to B5 (80)!
    expect(reviewed.output.criteria_scores.grammatical_accuracy).toBeLessThanOrEqual(58);
    expect(reviewed.output.criteria_bands.grammatical_accuracy).not.toBe('B5');
    // Lexical must NOT be inflated from Pass 1's 82 up to Pass 2's 90!
    expect(reviewed.output.criteria_scores.lexical_resource).toBeLessThanOrEqual(82);
    // Task/coherence/register preserved from Pass 1 (85/82/85), never inflated to 95!
    expect(reviewed.output.criteria_scores.task_achievement).toBe(85);
    expect(reviewed.output.criteria_scores.coherence).toBe(82);
    expect(reviewed.output.criteria_scores.register).toBe(85);
  });
});
