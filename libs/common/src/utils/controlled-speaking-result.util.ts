import { AzureAssessment, AZURE_SPEAKING_VERSION } from './azure-speaking.util';
import { SPEAKING_CRITERIA } from './speaking-criteria.constant';
import { speakingTaskAssessment, speakingWeightedScore, applySpeakingScorePolicy } from './speaking-score-policy.util';
import { SPEAKING_PROMPT_VERSION, SPEAKING_TASK_POLICY } from './speaking-calibration.util';

/** Reading/repetition measures reference coverage and acoustics, not authored grammar or vocabulary. */
export function controlledSpeakingResult(input: Record<string, any>, a: AzureAssessment) {
  if (a.speech_status !== 'SPEECH' || !a.transcript.trim() || !a.words.length ||
    (a.confidence !== null && (!Number.isFinite(a.confidence) || a.confidence < 0.3 || a.confidence > 1))) throw new Error('SPEAKING_AUDIO_REVIEW_REQUIRED');
  if (typeof a.completeness !== 'number' || !Number.isFinite(a.completeness) || a.completeness < 0 || a.completeness > 100)
    throw new Error('AZURE_RESULT_INVALID');
  const coverage = a.completeness;
  const scores = { pronunciation: a.accuracy, fluency: a.fluency, grammatical_accuracy: null,
    lexical_resource: null, task_achievement: coverage, naturalness: null };
  const issues = a.words.filter(w => w.accuracy !== null && (w.error_type === 'Mispronunciation' || w.accuracy < 60))
    .map(w => ({ kind: 'PRONUNCIATION', turn_number: 0, original: w.word, corrected: w.word,
      category: 'WORD_ACCURACY', source: 'AZURE_SPEECH', accuracy: w.accuracy,
      offset_seconds: w.offset_seconds, duration_seconds: w.duration_seconds,
      explanation: `Azure ghi nhận độ chính xác ${w.accuracy}/100 ở từ này; cần nghe lại để xác nhận, không suy ra âm thay thế.`,
      practice: `Nghe mẫu và thu lại cả cụm chứa “${w.word}”.` }));
  const result: Record<string, any> = {
    audio_evaluated: true, transcript: a.transcript, acoustic_provider_version: AZURE_SPEAKING_VERSION,
    azure_assessments: [{ turn_number: 0, assessment: a }],
    reference_alignment: { matched_percentage: coverage, unmatched_reference_words: a.omitted_words, extra_recognized_words: a.inserted_words },
    criteria_scores: scores, criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, {
      comment: key === 'pronunciation' ? `Azure: độ chính xác phát âm ${a.accuracy}/100 trên phần nhận diện được.`
        : key === 'fluency' ? `Azure: độ lưu loát ${a.fluency}/100; cần xem cùng mức hoàn thành bài đọc.`
          : key === 'task_achievement' ? `Đối chiếu văn bản gốc: nhận diện khớp ${coverage}% số từ; đây là chỉ số đối chiếu tự động, không chứng minh toàn bộ từ còn lại chưa được đọc.`
            : 'Không áp dụng: người học đọc/nhại văn bản có sẵn; không chấm năng lực tự tạo câu ở tiêu chí này.',
      evidence: key === 'task_achievement' ? [`Mức khớp văn bản tham chiếu: ${coverage}%.`]
        : ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) ? [] : [a.transcript.slice(0, 200)],
    }])),
    goal_accomplished: coverage >= 80 ? 'YES' : coverage > 0 ? 'PARTIAL' : 'NO',
    missing_content: coverage >= 80 ? [] : ['Chưa xác nhận đầy đủ nội dung văn bản gốc; xem phần đối chiếu và nghe lại bản thu.'],
    detailed_feedback: `Mức khớp văn bản gốc ${coverage}%. Phát âm và lưu loát được đo trên phần audio nhận diện được; điểm bài vẫn bị giới hạn theo mức hoàn thành văn bản.`,
    strengths: coverage >= 80 ? ['Phần lời nhận diện đáp ứng phần lớn văn bản cần đọc.'] : [],
    weaknesses: coverage < 80 ? ['Chưa xác nhận người học thực hiện đầy đủ văn bản cần đọc.'] : [],
    actionable_tips: ['Nghe lại bản thu, đối chiếu từng cụm với văn bản gốc và luyện lại những phần chưa rõ.'],
    covered_ideas: [], missing_ideas: coverage >= 80 ? [] : ['Chưa hoàn thành đầy đủ văn bản tham chiếu.'],
    grammar_errors: [], vocabulary_errors: [], learning_issues: issues,
    mispronounced_words: issues.map(i => i.original), phoneme_errors: [], stress_errors: [],
    score_sources: { pronunciation: 'AZURE_ACCURACY', fluency: 'AZURE_FLUENCY', content: 'REFERENCE_ALIGNMENT',
      grammar: 'NOT_APPLICABLE', vocabulary: 'NOT_APPLICABLE', naturalness: 'NOT_APPLICABLE' },
    speaking_prompt_version: SPEAKING_PROMPT_VERSION, task_policy_version: SPEAKING_TASK_POLICY,
    assessment_method: 'REFERENCE_AND_ACOUSTICS',
    transcription_warnings: a.confidence === null || a.confidence < 0.5
      ? [{ turn_number: 0, uncertain_words: [], message: 'Độ tin cậy nhận dạng thấp; cần nghe lại audio để kiểm tra phần đối chiếu văn bản và các từ bị gắn cờ.' }] : [],
  };
  result.task_assessment = speakingTaskAssessment(result, input);
  const raw = speakingWeightedScore(scores, input);
  result.score_policy = applySpeakingScorePolicy(raw, input.grading_standard || 'PRACTICAL', input, result.task_assessment, coverage);
  result.raw_score = result.overall_score = result.score_policy.final_score;
  return result;
}
