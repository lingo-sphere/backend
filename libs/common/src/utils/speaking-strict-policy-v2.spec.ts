import {
  assertSpeakingCalibration,
  bandForSpeakingScore,
  clampSpeakingInflation,
  currentSpeakingTask,
  isSpeakingEvasion,
  speakingCalibrationPrompt,
  SPEAKING_PROMPT_VERSION,
  SPEAKING_TASK_POLICY,
  spokenMeaningfulWords,
} from './speaking-calibration.util';
import { speakingCapacity } from '@libs/config/src/speaking-capacity.config';
import {
  applySpeakingScorePolicy,
  speakingTaskAssessment,
  usesSpeakingTaskPolicy,
  validateSpeakingTaskAssessment,
} from './speaking-score-policy.util';
import { normalizeAzureAssessment } from './azure-speaking.util';
import { buildSpeakingCalibrationAnchor } from './calibration-anchor.util';
import { DIALOGUE_ASSESSMENT_VERSION, validatedDialogueAssessment } from './speaking-dialogue-grading.util';
import { validatedSpeakingResult } from './speaking-grading.util';

describe('Speaking strict grading policy & calibration v2', () => {
  const qaTask = currentSpeakingTask({
    exercise_type: 'ANSWER_QUESTION',
    grading_standard: 'PRACTICAL',
    task_prompt: 'Where would you like to travel next and why?',
  });

  const pictureTask = currentSpeakingTask({
    exercise_type: 'DESCRIBE_PICTURE',
    grading_standard: 'PRACTICAL',
    task_prompt: 'Describe everything you can see in the picture.',
  });

  it('stamps speaking-evidence-v2-strict and speaking-task-gate-v2 on tasks', () => {
    expect(SPEAKING_PROMPT_VERSION).toBe('speaking-evidence-v2-strict');
    expect(SPEAKING_TASK_POLICY).toBe('speaking-task-gate-v2');
    expect(qaTask.speaking_prompt_version).toBe('speaking-evidence-v2-strict');
    expect(qaTask.task_policy_version).toBe('speaking-task-gate-v2');
  });

  it('detects refusal and evasion phrases reliably while sparing substantive answers', () => {
    expect(isSpeakingEvasion("I don't know.")).toBe(true);
    expect(isSpeakingEvasion('Sorry, no idea.')).toBe(true);
    expect(isSpeakingEvasion('Well, I am not sure')).toBe(true);
    expect(isSpeakingEvasion('I do not know if the museum is open on Sundays, so I prefer going on Saturday morning.')).toBe(false);
    expect(isSpeakingEvasion('I would love to visit Japan because of its food and culture.')).toBe(false);
    expect(spokenMeaningfulWords('Um [unclear] Hawaii [unintelligible] er').length).toBe(1);
  });

  it('caps single-word "Hawaii." style answers strictly instead of letting 100 grammar/fluency produce 76/100', () => {
    const assessment = validateSpeakingTaskAssessment(
      {
        outcome: 'PARTIAL',
        reason: 'Chỉ nói một địa danh, chưa trả lời lý do.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['Hawaii'] }],
      },
      { ...qaTask, transcript: 'Hawaii.' },
      20,
    );

    const policy = applySpeakingScorePolicy(
      76,
      'PRACTICAL',
      qaTask,
      assessment,
      20,
      {
        transcript: 'Hawaii.',
        spoken_word_count: 1,
        grammatical_accuracy: 40,
        lexical_resource: 40,
        naturalness: 30,
      },
      false,
    );

    expect(policy.final_score).toBeLessThanOrEqual(29);
    expect(policy.applied_cap).toBeLessThanOrEqual(29);
    expect(policy.cap_reasons.some((r) => r.code === 'MINIMAL_SPEECH')).toBe(true);
  });

  it('forces 0 score for evasion utterances even if prior partial text or high fluency was reported', () => {
    const assessment = validateSpeakingTaskAssessment(
      {
        outcome: 'PARTIAL',
        reason: 'Không đưa thông tin trả lời.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ["I don't know"] }],
      },
      { ...qaTask, transcript: "I don't know." },
      20,
    );

    const policy = applySpeakingScorePolicy(
      79,
      'PRACTICAL',
      qaTask,
      assessment,
      20,
      { transcript: "I don't know.", spoken_word_count: 3 },
      false,
    );

    expect(policy.final_score).toBe(0);
    expect(policy.reason_code).toBe('EVASION_OR_REFUSAL');
  });

  it('rejects inflated SUSTAINED_CONTROL / RARE_SLIPS bands on minimal spoken fragments', () => {
    const fakeMinimalOutput = {
      audio_evaluated: true,
      transcript: 'Hawaii.',
      goal_accomplished: 'PARTIAL',
      missing_content: ['Chưa nêu lý do lựa chọn địa điểm.'],
      raw_score: null,
      overall_score: 76,
      language_control: {
        grammatical_accuracy: 'SUSTAINED_CONTROL',
        lexical_resource: 'SUSTAINED_CONTROL',
      },
      task_assessment: {
        outcome: 'PARTIAL',
        reason: 'Chỉ nêu 1 từ.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['Hawaii'] }],
      },
      criteria_scores: {
        pronunciation: 80,
        fluency: 25,
        grammatical_accuracy: 95,
        lexical_resource: 95,
        task_achievement: 20,
        naturalness: 40,
      },
      criteria_feedback: {
        grammatical_accuracy: { comment: 'Ngắn.', evidence: ['Hawaii'] },
        lexical_resource: { comment: 'Ngắn.', evidence: ['Hawaii'] },
        task_achievement: { comment: 'Thiếu lý do.', evidence: ['Hawaii'] },
        naturalness: { comment: 'Quá cụt.', evidence: ['Hawaii'] },
      },
      detailed_feedback: 'Cần mở rộng câu trả lời.',
      strengths: [],
      weaknesses: ['Quá ngắn'],
      actionable_tips: ['Trả lời thành câu hoàn chỉnh.'],
      grammar_errors: [],
      vocabulary_errors: [],
    };

    expect(() => assertSpeakingCalibration(fakeMinimalOutput, qaTask)).toThrow(
      'SPEAKING_MINIMAL_RESPONSE_INFLATED',
    );
    expect(() =>
      validatedSpeakingResult(fakeMinimalOutput, 'ANSWER_QUESTION', 'PRACTICAL', qaTask),
    ).toThrow();
  });

  it('forbids SUSTAINED_CONTROL (90-100) on underdeveloped picture descriptions', () => {
    const transcript = 'I see a woman standing inside a small coffee shop waiting near the counter.';
    const shortPicOutput = {
      audio_evaluated: true,
      transcript,
      goal_accomplished: 'PARTIAL',
      missing_content: ['Thiếu chi tiết hành động và bối cảnh xung quanh.'],
      raw_score: null,
      overall_score: 85,
      language_control: {
        grammatical_accuracy: 'SUSTAINED_CONTROL',
        lexical_resource: 'RARE_SLIPS',
      },
      task_assessment: {
        outcome: 'PARTIAL',
        reason: 'Mới mô tả sơ bộ.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['I see a woman standing'] }],
      },
      criteria_scores: {
        pronunciation: 84,
        fluency: 82,
        grammatical_accuracy: 92,
        lexical_resource: 84,
        task_achievement: 65,
        naturalness: 80,
      },
      criteria_feedback: {
        grammatical_accuracy: { comment: 'Đúng câu cơ bản.', evidence: ['I see a woman standing'] },
        lexical_resource: { comment: 'Từ vựng cơ bản.', evidence: ['small coffee shop'] },
        task_achievement: { comment: 'Mô tả còn ngắn.', evidence: ['waiting near the counter'] },
        naturalness: { comment: 'Tự nhiên.', evidence: ['I see a woman'] },
      },
      detailed_feedback: 'Cần mô tả thêm chi tiết.',
      strengths: ['Đúng ngữ pháp cơ bản.'],
      weaknesses: ['Thiếu chi tiết.'],
      actionable_tips: ['Mô tả trang phục và hậu cảnh.'],
      grammar_errors: [],
      vocabulary_errors: [],
    };

    expect(() => assertSpeakingCalibration(shortPicOutput, pictureTask)).toThrow(
      'SPEAKING_INSUFFICIENT_SAMPLE_FOR_TOP_BAND',
    );
  });

  it('calibrates Azure unscripted 1-word fluency down and dampens high-end prosody-less scores', () => {
    const oneWord = normalizeAzureAssessment(
      [
        {
          RecognitionStatus: 'Success',
          Duration: 10000000,
          NBest: [
            {
              Display: 'Hawaii.',
              Confidence: 0.92,
              PronunciationAssessment: { FluencyScore: 100 },
              Words: [
                {
                  Word: 'Hawaii',
                  Offset: 0,
                  Duration: 8000000,
                  PronunciationAssessment: { AccuracyScore: 88, ErrorType: 'None' },
                },
              ],
            },
          ],
        },
      ],
      1.0,
      '',
      'en-US',
      ['r1'],
    );
    expect(oneWord.fluency).toBeLessThanOrEqual(25);
    expect(oneWord.accuracy).toBeLessThan(88);

    const flatSentence = normalizeAzureAssessment(
      [
        {
          RecognitionStatus: 'Success',
          Duration: 60000000,
          NBest: [
            {
              Display: 'This picture was taken at a gas station where a customer is refueling her car carefully today.',
              Confidence: 0.9,
              PronunciationAssessment: { FluencyScore: 95 },
              Words: Array.from({ length: 16 }, (_, i) => ({
                Word: `word${i}`,
                Offset: i * 3000000,
                Duration: 2500000,
                PronunciationAssessment: { AccuracyScore: i < 2 ? 70 : 95, ErrorType: 'None' },
              })),
            },
          ],
        },
      ],
      6.0,
      '',
      'en-US',
      ['r2'],
    );
    expect(flatSentence.accuracy).toBeLessThan(90);
    expect(flatSentence.fluency).toBeLessThan(93);
  });

  it('tightens multi-turn dialogue caps and rejects evasion turns', () => {
    const scenarioTurns = [
      { speaker: 'BOT', turn_number: 1, text_en: 'Hello, what would you like?' },
      { speaker: 'USER', turn_number: 2, user_guidance: { turn_goal_vi: 'Gọi đồ uống' } },
      { speaker: 'BOT', turn_number: 3, text_en: 'Anything else?' },
      { speaker: 'USER', turn_number: 4, user_guidance: { turn_goal_vi: 'Hỏi mật khẩu Wi-Fi' } },
      { speaker: 'BOT', turn_number: 5, text_en: 'Here you go.' },
      { speaker: 'USER', turn_number: 6, user_guidance: { turn_goal_vi: 'Cảm ơn và hỏi ổ điện' } },
    ];
    const dialogueTask = currentSpeakingTask({
      exercise_type: 'SHORT_DIALOGUE',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Order a drink at a cafe',
      dialogue_scenario: { turns: scenarioTurns },
    });

    const assessment = validateSpeakingTaskAssessment(
      {
        outcome: 'PARTIAL',
        reason: 'Lượt 6 chưa thực hiện mục tiêu.',
        requirements: [
          { requirement_id: 'R0', status: 'PARTIAL', evidence: ['Can I have a latte please'] },
          { requirement_id: 'R1', status: 'MET', evidence: ['Can I have a latte please'] },
          { requirement_id: 'R2', status: 'PARTIAL', evidence: ['Wi-Fi please'] },
          { requirement_id: 'R3', status: 'MISSING', evidence: [] },
        ],
      },
      { ...dialogueTask, transcript: 'Can I have a latte please Wi-Fi please Thank you' },
      55,
    );

    const policy = applySpeakingScorePolicy(
      85,
      'PRACTICAL',
      dialogueTask,
      assessment,
      55,
      { transcript: 'Can I have a latte please Wi-Fi please Thank you', spoken_word_count: 10, turn_achievements: [90, 55, 10] },
      false,
    );
    expect(policy.final_score).toBeLessThanOrEqual(52);

    const heardEvasion = [
      { turn_number: 2, audio_evaluated: true, speech_status: 'SPEECH', transcript: "I don't know", pronunciation_observation: 'Clear.', fluency_observation: 'Short.' },
      { turn_number: 4, audio_evaluated: true, speech_status: 'SPEECH', transcript: 'Can you give me the Wi-Fi password please?', pronunciation_observation: 'Clear.', fluency_observation: 'Smooth.' },
      { turn_number: 6, audio_evaluated: true, speech_status: 'SPEECH', transcript: 'Is there a power socket near here?', pronunciation_observation: 'Clear.', fluency_observation: 'Smooth.' },
    ];
    const fakeEval = {
      turn_evaluations: [
        {
          turn_number: 2,
          audio_evaluated: true,
          user_transcript: "I don't know",
          goal_accomplished: 'PARTIAL',
          feedback: 'Cố gắng trả lời.',
          missing_content: ['Chưa gọi đồ uống.'],
          criteria_scores: { pronunciation: 80, fluency: 80, grammatical_accuracy: 70, lexical_resource: 70, task_achievement: 40, naturalness: 60 },
          criteria_feedback: {
            pronunciation: { comment: 'Rõ', evidence: ["I don't know"] },
            fluency: { comment: 'Ổn', evidence: ["I don't know"] },
            grammatical_accuracy: { comment: 'Đúng', evidence: ["I don't know"] },
            lexical_resource: { comment: 'Cơ bản', evidence: ["I don't know"] },
            task_achievement: { comment: 'Thiếu gọi món', evidence: ["I don't know"] },
            naturalness: { comment: 'Tự nhiên', evidence: ["I don't know"] },
          },
          better_alternative: 'Can I have a latte please?',
        },
        {
          turn_number: 4,
          audio_evaluated: true,
          user_transcript: 'Can you give me the Wi-Fi password please?',
          goal_accomplished: 'YES',
          feedback: 'Đúng yêu cầu.',
          missing_content: [],
          criteria_scores: { pronunciation: 85, fluency: 85, grammatical_accuracy: 85, lexical_resource: 82, task_achievement: 90, naturalness: 85 },
          criteria_feedback: {
            pronunciation: { comment: 'Rõ', evidence: ['Wi-Fi password'] },
            fluency: { comment: 'Trôi chảy', evidence: ['Can you give me'] },
            grammatical_accuracy: { comment: 'Đúng', evidence: ['Can you give me'] },
            lexical_resource: { comment: 'Phù hợp', evidence: ['Wi-Fi password'] },
            task_achievement: { comment: 'Đủ ý', evidence: ['Wi-Fi password please'] },
            naturalness: { comment: 'Tự nhiên', evidence: ['Can you give me'] },
          },
          better_alternative: 'Could I have the Wi-Fi password, please?',
        },
        {
          turn_number: 6,
          audio_evaluated: true,
          user_transcript: 'Is there a power socket near here?',
          goal_accomplished: 'YES',
          feedback: 'Đúng yêu cầu.',
          missing_content: [],
          criteria_scores: { pronunciation: 85, fluency: 85, grammatical_accuracy: 85, lexical_resource: 82, task_achievement: 90, naturalness: 85 },
          criteria_feedback: {
            pronunciation: { comment: 'Rõ', evidence: ['power socket'] },
            fluency: { comment: 'Trôi chảy', evidence: ['Is there a power'] },
            grammatical_accuracy: { comment: 'Đúng', evidence: ['Is there a power'] },
            lexical_resource: { comment: 'Phù hợp', evidence: ['power socket'] },
            task_achievement: { comment: 'Đủ ý', evidence: ['power socket near here'] },
            naturalness: { comment: 'Tự nhiên', evidence: ['near here'] },
          },
          better_alternative: 'Is there an outlet I can use nearby?',
        },
      ],
    };
    expect(() => validatedDialogueAssessment(fakeEval, [2, 4, 6], heardEvasion, scenarioTurns)).toThrow(
      'thoái thác hoặc quá ngắn',
    );
  });

  it('rejects [unintelligible]-dominated transcripts when building Speaking calibration anchors', () => {
    const badAnchor = buildSpeakingCalibrationAnchor({
      _id: 'att-bad-1',
      exercise_type: 'SHORT_DIALOGUE',
      transcription: '[unintelligible] [unintelligible] [unintelligible]',
      overall_score: 79,
      practice_review: {
        score: 79,
        feedback: 'Giáo viên nghe audio gốc và chấm đạt.',
        teacher_grading: { overall_score: 79, task_assessment: { outcome: 'ON_TASK' } },
      },
    });
    expect(badAnchor).toBeNull();

    const goodAnchor = buildSpeakingCalibrationAnchor({
      _id: 'att-good-1',
      exercise_type: 'DESCRIBE_PICTURE',
      transcription: 'In this picture, I can see two women waiting at a bus stop on a sunny morning.',
      overall_score: 78,
      practice_review: {
        score: 78,
        feedback: 'Mô tả rõ ràng bối cảnh và nhân vật chính.',
        teacher_grading: { overall_score: 78, task_assessment: { outcome: 'ON_TASK' } },
      },
    });
    expect(goodAnchor).not.toBeNull();
    expect(goodAnchor?.overall_score).toBe(78);
  });

  it('spares manual human teacher grades from automated AI word-count/compression caps', () => {
    const assessment = validateSpeakingTaskAssessment(
      {
        outcome: 'ON_TASK',
        reason: 'Giáo viên nghe audio xác nhận đủ ý.',
        requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['audio evidence'] }],
      },
      qaTask,
      90,
      'TEACHER_AUDIO_REVIEW',
    );
    const teacherPolicy = applySpeakingScorePolicy(
      92,
      'PRACTICAL',
      qaTask,
      assessment,
      90,
      { transcript: '[unintelligible]', spoken_word_count: 1 },
      true,
    );
    expect(teacherPolicy.final_score).toBe(92);
  });

  it('deterministically clamps inflated LLM scores via clampSpeakingInflation without requiring a slow repair pass', () => {
    const inflatedHawaii: any = {
      audio_evaluated: true,
      transcript: 'Hawaii.',
      goal_accomplished: 'YES',
      missing_content: [],
      language_control: {
        grammatical_accuracy: 'SUSTAINED_CONTROL',
        lexical_resource: 'SUSTAINED_CONTROL',
      },
      task_assessment: {
        outcome: 'ON_TASK',
        reason: 'Nêu địa danh.',
        requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['Hawaii'] }],
      },
      criteria_scores: {
        pronunciation: 80,
        fluency: 25,
        grammatical_accuracy: 98,
        lexical_resource: 96,
        task_achievement: 85,
        naturalness: 80,
      },
      criteria_feedback: {
        grammatical_accuracy: { comment: 'Ngắn.', evidence: ['Hawaii'] },
        lexical_resource: { comment: 'Ngắn.', evidence: ['Hawaii'] },
        task_achievement: { comment: 'Chỉ nêu 1 từ.', evidence: ['Hawaii'] },
        naturalness: { comment: 'Cụt.', evidence: ['Hawaii'] },
      },
      grammar_errors: [],
      vocabulary_errors: [],
    };
    clampSpeakingInflation(inflatedHawaii, qaTask);
    expect(inflatedHawaii.criteria_scores.grammatical_accuracy).toBeLessThanOrEqual(45);
    expect(inflatedHawaii.criteria_scores.lexical_resource).toBeLessThanOrEqual(45);
    expect(inflatedHawaii.criteria_scores.task_achievement).toBeLessThanOrEqual(29);
    expect(inflatedHawaii.language_control.grammatical_accuracy).toBe(bandForSpeakingScore(inflatedHawaii.criteria_scores.grammatical_accuracy));
    expect(inflatedHawaii.task_assessment.outcome).toBe('PARTIAL');
    expect(() => assertSpeakingCalibration(inflatedHawaii, qaTask)).not.toThrow();

    const inflatedEvasion: any = {
      ...JSON.parse(JSON.stringify(inflatedHawaii)),
      transcript: "I don't know.",
      criteria_feedback: {
        grammatical_accuracy: { comment: 'Ngắn.', evidence: ["I don't know"] },
        lexical_resource: { comment: 'Ngắn.', evidence: ["I don't know"] },
        task_achievement: { comment: 'Không trả lời.', evidence: [] },
        naturalness: { comment: 'Ngắn.', evidence: ["I don't know"] },
      },
    };
    clampSpeakingInflation(inflatedEvasion, qaTask);
    expect(inflatedEvasion.goal_accomplished).toBe('NO');
    expect(inflatedEvasion.task_assessment.outcome).toBe('OFF_TOPIC');
    expect(inflatedEvasion.criteria_scores.task_achievement).toBe(0);
    expect(inflatedEvasion.language_control.grammatical_accuracy).toBe('BREAKDOWN');
    expect(() => assertSpeakingCalibration(inflatedEvasion, qaTask)).not.toThrow();
  });

  it('forbids SUSTAINED_CONTROL on lexical_resource as well for short DESCRIBE_PICTURE samples', () => {
    const transcript = 'I see a man drinking hot coffee near a sunny window today.';
    const shortLex: any = {
      audio_evaluated: true,
      transcript,
      goal_accomplished: 'PARTIAL',
      missing_content: ['Thiếu chi tiết hậu cảnh.'],
      language_control: {
        grammatical_accuracy: 'RARE_SLIPS',
        lexical_resource: 'SUSTAINED_CONTROL',
      },
      task_assessment: {
        outcome: 'PARTIAL',
        reason: 'Mới mô tả sơ bộ.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['I see a man'] }],
      },
      criteria_scores: {
        pronunciation: 80,
        fluency: 80,
        grammatical_accuracy: 84,
        lexical_resource: 94,
        task_achievement: 60,
        naturalness: 75,
      },
      criteria_feedback: {
        grammatical_accuracy: { comment: 'Ổn.', evidence: ['I see a man'] },
        lexical_resource: { comment: 'Ổn.', evidence: ['hot coffee'] },
        task_achievement: { comment: 'Thiếu ý.', evidence: ['sunny window'] },
        naturalness: { comment: 'Ổn.', evidence: ['I see a man'] },
      },
      grammar_errors: [],
      vocabulary_errors: [],
    };
    expect(() => assertSpeakingCalibration(shortLex, pictureTask)).toThrow('SPEAKING_INSUFFICIENT_SAMPLE_FOR_TOP_BAND');
  });

  it('parallelizes multi-turn Azure dialogue grading instead of throttling to 1 turn and trims non-TOEIC prompt bloat', () => {
    const cap = speakingCapacity(() => undefined);
    expect(cap.turns).toBeGreaterThanOrEqual(3);
    const practicalSingle = speakingCalibrationPrompt({ standard: 'PRACTICAL', dialogue: false, controlled: false });
    const toeicDialogue = speakingCalibrationPrompt({ standard: 'TOEIC', dialogue: true, controlled: false });
    expect(practicalSingle).not.toContain('TOEIC raw_score');
    expect(practicalSingle).not.toContain('better_alternative');
    expect(toeicDialogue).toContain('TOEIC raw_score');
    expect(practicalSingle.length).toBeLessThan(toeicDialogue.length);
  });

  it('rejects legacy speaking-task-gate-v1 and enforces TOEIC partial/minimal caps and ON_TASK downgrade', () => {
    expect(usesSpeakingTaskPolicy({ task_policy_version: 'speaking-task-gate-v1' })).toBe(false);
    expect(usesSpeakingTaskPolicy({ task_policy_version: SPEAKING_TASK_POLICY })).toBe(true);
    expect(DIALOGUE_ASSESSMENT_VERSION).toBe('dialogue-evidence-v2-strict');

    const toeicOpinion = currentSpeakingTask({
      exercise_type: 'OPINION_RESPONSE',
      grading_standard: 'TOEIC',
      task_prompt: 'Do you agree that remote work improves employee productivity?',
    });
    const partialAssessment = validateSpeakingTaskAssessment(
      {
        outcome: 'PARTIAL',
        reason: 'Nêu quan điểm nhưng thiếu ví dụ minh họa.',
        requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['I agree with remote work'] }],
      },
      { ...toeicOpinion, transcript: 'I agree with remote work because it saves commuting time.' },
      62,
    );
    const toeicPolicy = applySpeakingScorePolicy(5, 'TOEIC', toeicOpinion, partialAssessment, 62, {
      transcript: 'I agree with remote work because it saves commuting time.',
      spoken_word_count: 10,
    });
    expect(toeicPolicy.final_score).toBeLessThanOrEqual(3);

    const contradictory: any = {
      transcript: 'I like apples and bananas very much today in my kitchen.',
      goal_accomplished: 'YES',
      missing_content: [],
      language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
      task_assessment: {
        outcome: 'ON_TASK',
        reason: 'Nói về trái cây.',
        requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['I like apples'] }],
      },
      criteria_scores: {
        pronunciation: 80,
        fluency: 80,
        grammatical_accuracy: 85,
        lexical_resource: 82,
        task_achievement: 15,
        naturalness: 80,
      },
      grammar_errors: [],
      vocabulary_errors: [],
    };
    clampSpeakingInflation(contradictory, qaTask);
    expect(contradictory.task_assessment.outcome).toBe('OFF_TOPIC');
    expect(contradictory.goal_accomplished).toBe('NO');
    expect(contradictory.criteria_scores.task_achievement).toBe(0);
    expect(contradictory.task_assessment.requirements[0].status).toBe('MISSING');
  });
});
