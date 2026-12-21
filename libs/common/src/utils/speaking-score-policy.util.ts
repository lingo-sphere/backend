import { BadRequestException } from '@nestjs/common';
import type { WritingTaskAssessment } from './writing-score-policy.util';
import { dialogueRubric } from './speaking-dialogue-grading.util';
import { semanticSpeechEvidence } from './azure-speaking.util';
import { isSpeakingEvasion, SPEAKING_TASK_POLICY, spokenMeaningfulWords } from './speaking-calibration.util';

export { SPEAKING_TASK_POLICY };
export const controlledSpeaking = (type: string) => ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(type);
export const usesSpeakingTaskPolicy = (task: Record<string, any>) =>
  task?.task_policy_version === SPEAKING_TASK_POLICY;

export interface SpeakingCapReason {
  code: string;
  cap: number;
  detail: string;
}

export interface SpeakingPolicyDiagnostics {
  transcript?: string;
  spoken_word_count?: number;
  avg_turn_words?: number;
  duration_seconds?: number;
  azure_confidence?: number | null;
  grammar_error_count?: number;
  vocabulary_error_count?: number;
  turn_achievements?: number[];
  grammatical_accuracy?: number | null;
  lexical_resource?: number | null;
  naturalness?: number | null;
}
export function speakingTaskWeights(task: Record<string, any>) {
  // Thứ tự trọng số: [Phát âm, Lưu loát, Ngữ pháp, Từ vựng, Đáp ứng đề, Tự nhiên].
  const keys = ['pronunciation', 'fluency', 'grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness'];
  // Tên trường rubric trong học liệu; content tương ứng Đáp ứng đề,
  // coherence tương ứng Tự nhiên trong luồng Speaking hiện tại.
  const aliases = ['pronunciation', 'fluency', 'grammar', 'vocabulary', 'content', 'coherence'];
  const rubric = task.exercise_type === 'SHORT_DIALOGUE' ? dialogueRubric(task.rubric) : task.rubric || {};
  const configured = aliases.map(k => rubric[k] ?? 0);
  if (configured.some(v => typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100)) throw new BadRequestException('Trọng số Speaking không hợp lệ');
  const controlled = controlledSpeaking(task.exercise_type);
  // Đọc to / nhắc lại / nói đuổi theo mẫu: Phát âm 50%, Lưu loát 30%, Khớp mẫu 20%.
  // Nói tự do (tranh, câu hỏi, thông tin, quan điểm): 25%, 20%, 15%, 15%, 20%, 5%.
  // Hội thoại ngắn dùng mặc định riêng trong dialogueRubric(): 25%, 20%, 10%, 10%, 30%, 5%.
  const defaults = controlled ? [50, 30, 0, 0, 20, 0] : [25, 20, 15, 15, 20, 5];
  // Ưu tiên rubric của đề nếu có; bài theo mẫu luôn bỏ Ngữ pháp, Từ vựng và Tự nhiên.
  // Khi tính tổng, các trọng số còn áp dụng được chia cho tổng của chúng để chuẩn hóa.
  const weights = Object.fromEntries(keys.map((k, i) => [k, controlled && [2, 3, 5].includes(i) ? 0 : configured.some(Boolean) ? configured[i] : defaults[i]]));
  if (!Object.values(weights).some(Boolean)) throw new BadRequestException('Rubric Speaking không có tiêu chí áp dụng');
  return weights;
}
export function speakingWeightedScore(scores: Record<string, number | null>, task: Record<string, any>) {
  const weights = speakingTaskWeights(task), sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Object.entries(weights).some(([k, w]) => w > 0 && (typeof scores[k] !== 'number' || !Number.isFinite(scores[k]) || scores[k]! < 0 || scores[k]! > 100))) throw new BadRequestException('Thiếu điểm tiêu chí Speaking');
  return Math.round(Object.entries(weights).reduce((n, [k, w]) => n + Number(scores[k] || 0) * w, 0) / sum);
}
export function speakingRequirements(task: Record<string, any>) {
  const prompt = task.task_prompt || task.prompt_text_en || task.prompt_text || task.title;
  if (typeof prompt !== 'string' || !prompt.trim()) throw new BadRequestException('Thiếu nhiệm vụ nói gốc');
  const turns = task.exercise_type === 'SHORT_DIALOGUE' ? task.dialogue_scenario?.turns?.filter((t: any) => t.speaker === 'USER') : [];
  if (task.exercise_type === 'SHORT_DIALOGUE' && (!turns?.length || new Set(turns.map((t: any) => t.turn_number)).size !== turns.length)) throw new BadRequestException('Thiếu hoặc trùng mục tiêu lượt hội thoại');
  const extra = !controlledSpeaking(task.exercise_type) && task.exercise_type !== 'SHORT_DIALOGUE' ? task.task_requirements || [] : [];
  if (!Array.isArray(extra) || extra.length > 100 || extra.some(r => typeof r !== 'string' || !r.trim())) throw new BadRequestException('Yêu cầu Speaking không hợp lệ');
  return [{ id: 'R0', text: prompt }, ...(turns || []).map((t: any, index: number) => ({ id: `R${index + 1}`, text: `Lượt ${t.turn_number}: ${t.user_guidance?.turn_goal_vi || t.user_guidance?.goal_vi || t.text_en || 'Thực hiện mục tiêu giao tiếp của lượt.'}`, turn_number: t.turn_number })), ...extra.map((text: string, index: number) => ({ id: `R${index + 1}`, text }))];
}
const normalizePolicyEvidence = (value: string) =>
  value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function validateSpeakingTaskAssessment(value: unknown, task: Record<string, any>, achievement: number, source: 'AI_TRANSCRIPT' | 'TEACHER_AUDIO_REVIEW' = 'AI_TRANSCRIPT', minimumReasonLength = 10) {
  const fail = (): never => { throw new BadRequestException('Đánh giá đáp ứng nhiệm vụ Speaking chưa nhất quán'); };
  const row = value as WritingTaskAssessment;
  const definitions = speakingRequirements(task);
  if (!row || !['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE'].includes(row.outcome) || typeof row.reason !== 'string' || row.reason.trim().length < minimumReasonLength || row.reason.length > 3000 || !Array.isArray(row.requirements) || row.requirements.length !== definitions.length || !Number.isFinite(achievement)) return fail();
  const seen = new Set<string>();
  const requirements = row.requirements.map(r => {
    const definition = definitions.find(d => d.id === r?.requirement_id);
    if (!definition || seen.has(r.requirement_id) || !['MET', 'PARTIAL', 'MISSING'].includes(r.status) || !Array.isArray(r.evidence) || r.evidence.length > 3) return fail();
    seen.add(r.requirement_id);
    const normalizedTranscript = normalizePolicyEvidence(String(task.transcript || ''));
    const evidence = r.evidence.map(q => {
      if (typeof q !== 'string' || !q.trim() || q.length > 1200) return fail();
      if (source === 'AI_TRANSCRIPT') {
        const normalizedQuote = normalizePolicyEvidence(q);
        if (!normalizedQuote || !normalizedTranscript.includes(normalizedQuote)) return fail();
      }
      return q.normalize('NFC');
    });
    if (r.status !== 'MISSING' && !evidence.length) return fail();
    return { requirement_id: r.requirement_id, text: definition.text, status: r.status, evidence };
  });
  const core = requirements.find(r => r.requirement_id === 'R0')!;
  const units = task.exercise_type === 'SHORT_DIALOGUE' ? requirements.filter(r => r.requirement_id !== 'R0') : requirements;
  if (row.outcome === 'OFF_TOPIC' || row.outcome === 'UNGRADABLE') {
    if (achievement > 29 || requirements.some(r => r.status !== 'MISSING')) return fail();
  } else if (row.outcome === 'ON_TASK') {
    if (achievement < 80 || requirements.some(r => r.status !== 'MET')) return fail();
  } else if (achievement <= 0 || achievement >= 80 || core.status === 'MISSING' || units.every(r => r.status === 'MISSING') || units.every(r => r.status === 'MET')) return fail();
  return { outcome: row.outcome, reason: row.reason.trim(), requirements, evidence_source: source };
}
/** Derive the summary from validated structured turn goals, never from prose keywords. */
export function speakingTaskAssessment(result: Record<string, any>, task: Record<string, any>) {
  const definitions = speakingRequirements(task);
  const dialogue = task.exercise_type === 'SHORT_DIALOGUE';
  if (!dialogue && !controlledSpeaking(task.exercise_type)) {
    if (result.task_assessment?.outcome === 'UNCERTAIN' || result.goal_accomplished === 'UNCERTAIN') throw new Error('COURSE_TASK_REVIEW_REQUIRED');
    const evidence = result.azure_assessments?.length ? result.azure_assessments.map(row => semanticSpeechEvidence(row.assessment)).join(' ') : result.transcript;
    const checked = validateSpeakingTaskAssessment(result.task_assessment, { ...task, transcript: evidence }, result.criteria_scores?.task_achievement);
    const goal = checked.outcome === 'ON_TASK' ? 'YES' : checked.outcome === 'PARTIAL' ? 'PARTIAL' : 'NO';
    if (result.goal_accomplished !== goal) throw new BadRequestException('Kết luận Speaking mâu thuẫn đối chiếu từng yêu cầu');
    return checked;
  }
  const rows = dialogue ? definitions.slice(1).map((d: any) => result.turn_evaluations?.find((t: any) => t.turn_number === d.turn_number)) : [result];
  if (rows.some((r: any) => !r || !['YES', 'PARTIAL', 'NO'].includes(r.goal_accomplished))) throw new BadRequestException('Thiếu đánh giá mục tiêu nói');
  const units = rows.map((r: any, index: number) => {
    if (!Array.isArray(r.missing_content) || (r.goal_accomplished === 'YES' ? r.missing_content.length > 0 : !r.missing_content.length)) throw new BadRequestException('Thiếu căn cứ mục tiêu Speaking');
    const content = r.criteria_scores?.task_achievement;
    if (!Number.isFinite(content) || (r.goal_accomplished === 'YES' && content < 80) || (r.goal_accomplished === 'NO' && content > 29) || (r.goal_accomplished === 'PARTIAL' && (content <= 0 || content >= 80))) throw new BadRequestException('Điểm nội dung Speaking mâu thuẫn mục tiêu');
    const transcript = dialogue ? r.user_transcript : result.transcript;
    if (dialogue && (isSpeakingEvasion(String(transcript || '')) || spokenMeaningfulWords(String(transcript || '')).length <= 1) && r.goal_accomplished !== 'NO') {
      throw new BadRequestException('Lượt nói thoái thác hoặc quá ngắn không đạt mục tiêu');
    }
    return { requirement_id: dialogue ? `R${index + 1}` : 'R0', status: (r.goal_accomplished === 'YES' ? 'MET' : r.goal_accomplished === 'PARTIAL' ? 'PARTIAL' : 'MISSING') as 'MET' | 'PARTIAL' | 'MISSING', evidence: r.goal_accomplished === 'NO' ? [] : [String(transcript).slice(0, 1200)] };
  });
  const allMet = units.every(r => r.status === 'MET'), none = units.every(r => r.status === 'MISSING');
  const hasSpeech = Array.isArray(result.acoustic_transcripts)
    ? result.acoustic_transcripts.some((r: any) => r.speech_status === 'SPEECH' && String(r.transcript || '').trim())
    : !['NO_SPEECH', 'UNINTELLIGIBLE'].includes(result.speech_status) && String(result.transcript || '').replace(/\[(unintelligible|unclear)\]/gi, '').trim().length > 0;
  const outcome = none ? hasSpeech ? 'OFF_TOPIC' : 'UNGRADABLE' : allMet ? 'ON_TASK' : 'PARTIAL';
  const reason = dialogue ? `Đáp ứng đầy đủ ${units.filter(r => r.status === 'MET').length}/${units.length} lượt; ${units.filter(r => r.status === 'PARTIAL').length} lượt một phần; ${units.filter(r => r.status === 'MISSING').length} lượt chưa thực hiện mục tiêu. ${rows.flatMap((r: any) => r.missing_content).join('; ')}` : `${result.criteria_feedback?.task_achievement?.comment || result.detailed_feedback || 'Đánh giá nhiệm vụ nói.'} ${result.missing_content.join('; ')}`;
  const core = { requirement_id: 'R0', status: (none ? 'MISSING' : allMet ? 'MET' : 'PARTIAL') as 'MET' | 'PARTIAL' | 'MISSING', evidence: none ? [] : [String(result.transcript).slice(0, 1200)] };
  return validateSpeakingTaskAssessment({ outcome, reason: reason.slice(0, 3000), requirements: dialogue ? [core, ...units] : units }, { ...task, transcript: result.transcript }, result.criteria_scores.task_achievement);
}
function spokenLengthCap(exerciseType: string, words: number): { cap: number; reason: SpeakingCapReason } | null {
  switch (exerciseType) {
    case 'ANSWER_QUESTION':
      if (words <= 2) return { cap: 29, reason: { code: 'MINIMAL_SPEECH', cap: 29, detail: `Câu trả lời quá ngắn (${words} từ); cần câu hoàn chỉnh có ý hỗ trợ.` } };
      if (words <= 5) return { cap: 55, reason: { code: 'UNDERDEVELOPED_SPEECH', cap: 55, detail: `Câu trả lời ngắn (${words} từ), thiếu mở rộng ý cần thiết.` } };
      if (words < 10) return { cap: 72, reason: { code: 'BRIEF_SPEECH', cap: 72, detail: `Câu trả lời còn ngắn (${words} từ); chưa phát triển đầy đủ lý do/ngữ cảnh.` } };
      return null;
    case 'RESPOND_USING_INFORMATION':
      if (words <= 6) return { cap: 29, reason: { code: 'MINIMAL_SPEECH', cap: 29, detail: `Câu trả lời quá ngắn (${words} từ) so với lượng thông tin cần truyền đạt.` } };
      if (words <= 12) return { cap: 58, reason: { code: 'UNDERDEVELOPED_SPEECH', cap: 58, detail: `Câu trả lời mới đạt ${words} từ, thiếu nhiều chi tiết thông tin.` } };
      if (words < 20) return { cap: 74, reason: { code: 'BRIEF_SPEECH', cap: 74, detail: `Phát ngôn còn ngắn (${words} từ), cần giải thích thông tin đầy đủ hơn.` } };
      return null;
    case 'DESCRIBE_PICTURE':
      if (words <= 8) return { cap: 29, reason: { code: 'MINIMAL_SPEECH', cap: 29, detail: `Mô tả tranh quá ngắn (${words} từ), chưa đủ căn cứ miêu tả bức ảnh.` } };
      if (words <= 15) return { cap: 55, reason: { code: 'UNDERDEVELOPED_SPEECH', cap: 55, detail: `Mô tả tranh còn sơ sài (${words} từ), thiếu hành động và bối cảnh.` } };
      if (words < 25) return { cap: 74, reason: { code: 'BRIEF_SPEECH', cap: 74, detail: `Mô tả tranh còn ngắn (${words} từ), cần bổ sung chi tiết nổi bật và bối cảnh.` } };
      return null;
    case 'OPINION_RESPONSE':
      if (words <= 8) return { cap: 29, reason: { code: 'MINIMAL_SPEECH', cap: 29, detail: `Câu trả lời quan điểm quá ngắn (${words} từ), chưa thể hiện lập luận.` } };
      if (words <= 18) return { cap: 58, reason: { code: 'UNDERDEVELOPED_SPEECH', cap: 58, detail: `Bài nói quan điểm ngắn (${words} từ), thiếu lý do và ví dụ minh họa.` } };
      if (words < 30) return { cap: 75, reason: { code: 'BRIEF_SPEECH', cap: 75, detail: `Bài nói quan điểm dưới mức phát triển đầy đủ (${words} từ).` } };
      return null;
    default:
      return null;
  }
}

export function applySpeakingScorePolicy(
  raw: number,
  standard: string,
  task: Record<string, any>,
  assessment: WritingTaskAssessment,
  achievement: number,
  diagnostics?: SpeakingPolicyDiagnostics,
  isHumanTeacherReview = false,
) {
  if (!Number.isFinite(raw)) throw new BadRequestException('Thiếu điểm Speaking trước điều kiện');
  const units = assessment.requirements.filter(r => r.requirement_id !== 'R0');
  const capReasons: SpeakingCapReason[] = [];
  let cap: number | null = null;
  const pushCap = (nextCap: number, reason: SpeakingCapReason) => {
    capReasons.push(reason);
    cap = cap === null ? nextCap : Math.min(cap, nextCap);
  };

  const controlled = controlledSpeaking(task.exercise_type);
  const dialogue = task.exercise_type === 'SHORT_DIALOGUE';
  const transcriptText = String(diagnostics?.transcript || '');
  const spokenWords = typeof diagnostics?.spoken_word_count === 'number'
    ? diagnostics.spoken_word_count
    : transcriptText
      ? spokenMeaningfulWords(transcriptText).length
      : null;

  if (assessment.outcome === 'OFF_TOPIC' || assessment.outcome === 'UNGRADABLE') {
    pushCap(0, {
      code: assessment.outcome,
      cap: 0,
      detail: assessment.outcome === 'OFF_TOPIC'
        ? 'Nội dung nói lạc trọng tâm hoặc không thực hiện nhiệm vụ chính.'
        : 'Bản thu không đủ lời nói hiểu được để chấm.',
    });
  } else if (!isHumanTeacherReview && !controlled && !dialogue && transcriptText && isSpeakingEvasion(transcriptText)) {
    pushCap(0, {
      code: 'EVASION_OR_REFUSAL',
      cap: 0,
      detail: 'Phát ngôn chỉ mang tính thoái thác/từ chối trả lời (ví dụ "I don\'t know"), không tính điểm hoàn thành.',
    });
  } else if (standard === 'PRACTICAL' && controlled) {
    const refCap = achievement < 30 ? Math.min(Math.round(achievement), 25) : Math.round(achievement);
    pushCap(refCap, {
      code: 'REFERENCE_COVERAGE',
      cap: refCap,
      detail: `Điểm tối đa bị giới hạn theo mức khớp văn bản mẫu (${Math.round(achievement)}%).`,
    });
  } else if (standard === 'PRACTICAL' && dialogue && units.length) {
    const turnAch = diagnostics?.turn_achievements || [];
    const avgWords = diagnostics?.avg_turn_words;
    const perTurnCeilings = units.map((r, index) => {
      if (r.status === 'MISSING') return 0;
      if (r.status === 'PARTIAL') {
        const ach = turnAch[index];
        return typeof ach === 'number' && Number.isFinite(ach) ? Math.min(74, Math.max(30, Math.round(ach))) : 72;
      }
      if (!isHumanTeacherReview && typeof avgWords === 'number' && avgWords > 0 && avgWords < 4) return 82;
      return 100;
    });
    const dialogueCap = Math.round(perTurnCeilings.reduce((s, x) => s + x, 0) / units.length);
    const missingTurns = units.filter(r => r.status === 'MISSING').length;
    pushCap(dialogueCap, {
      code: 'TURN_COVERAGE',
      cap: dialogueCap,
      detail: `Trần điểm theo mức hoàn thành từng lượt hội thoại (${units.filter(r => r.status === 'MET').length}/${units.length} lượt đạt).`,
    });
    if (missingTurns >= 2) {
      pushCap(49, { code: 'MULTIPLE_MISSING_TURNS', cap: 49, detail: `Có ${missingTurns} lượt chưa thực hiện mục tiêu giao tiếp.` });
    } else if (missingTurns === 1) {
      pushCap(72, { code: 'MISSING_TURN_CAP', cap: 72, detail: 'Có lượt hội thoại chưa thực hiện mục tiêu chính nên tổng điểm không vượt quá 72.' });
    }
    if (!isHumanTeacherReview && spokenWords !== null && spokenWords <= 4) {
      pushCap(35, { code: 'MINIMAL_DIALOGUE_SPEECH', cap: 35, detail: `Tổng lượng lời nói quá ít (${spokenWords} từ) cho cả hội thoại.` });
    }
  } else if (standard === 'PRACTICAL') {
    if (assessment.outcome === 'PARTIAL') {
      const missingCount = assessment.requirements.filter(r => r.status === 'MISSING').length;
      let partialCap = 75;
      if (achievement <= 20) partialCap = 29;
      else if (achievement < 35) partialCap = 45;
      else if (achievement < 50) partialCap = 59;
      else if (achievement < 65 || missingCount >= 2) partialCap = 69;
      pushCap(partialCap, {
        code: 'PARTIAL_TASK',
        cap: partialCap,
        detail: `Bài chỉ đáp ứng một phần yêu cầu đề (mức hoàn thành ${Math.round(achievement)}%), trần tối đa ${partialCap}/100.`,
      });
    }
    if (!isHumanTeacherReview && spokenWords !== null) {
      const lengthGate = spokenLengthCap(String(task.exercise_type || ''), spokenWords);
      if (lengthGate) pushCap(lengthGate.cap, lengthGate.reason);
    }
    if (!isHumanTeacherReview && diagnostics) {
      const errCount = (diagnostics.grammar_error_count || 0) + (diagnostics.vocabulary_error_count || 0);
      const gram = diagnostics.grammatical_accuracy;
      const nat = diagnostics.naturalness;
      if ((typeof gram === 'number' && gram < 45) || errCount >= 7) {
        pushCap(59, { code: 'LANGUAGE_DEFECT_CAP', cap: 59, detail: 'Nhiều lỗi ngôn ngữ hệ thống ảnh hưởng khả năng diễn đạt.' });
      } else if ((typeof gram === 'number' && gram < 60) || errCount >= 4) {
        pushCap(72, { code: 'LANGUAGE_DEFECT_CAP', cap: 72, detail: 'Còn nhiều lỗi ngữ pháp/từ vựng cần khắc phục.' });
      }
      if (typeof nat === 'number' && nat < 50) {
        pushCap(69, { code: 'LOW_NATURALNESS_CAP', cap: 69, detail: 'Diễn đạt còn rời rạc hoặc thiếu tự nhiên trong ngữ cảnh.' });
      }
    }
  } else if (standard === 'TOEIC') {
    const toeicMax = task.exercise_type === 'OPINION_RESPONSE' ? 5 : 3;
    if (assessment.outcome === 'PARTIAL') {
      const partialToeicCap = toeicMax === 5 ? 3 : 2;
      pushCap(partialToeicCap, {
        code: 'PARTIAL_TASK',
        cap: partialToeicCap,
        detail: `Bài chỉ đáp ứng một phần yêu cầu đề nên điểm TOEIC tối đa ${partialToeicCap}/${toeicMax}.`,
      });
    }
    if (!isHumanTeacherReview && !controlled && spokenWords !== null && spokenWords <= 3) {
      pushCap(1, {
        code: 'MINIMAL_SPEECH',
        cap: 1,
        detail: `Câu trả lời quá ngắn (${spokenWords} từ), điểm TOEIC tối đa 1/${toeicMax}.`,
      });
    }
  }

  if (standard === 'TOEIC' && cap === 0 && raw !== 0) {
    throw new BadRequestException('Điểm tác vụ Speaking không khớp kết luận chưa thực hiện nhiệm vụ');
  }

  let finalScore = cap === null ? raw : Math.min(raw, cap);
  if (standard === 'PRACTICAL' && !isHumanTeacherReview && !controlled && finalScore > 86) {
    finalScore = Math.round(86 + (finalScore - 86) * 0.72);
  }

  const primary = capReasons.find(r => r.cap === cap) || capReasons[0];
  return {
    version: SPEAKING_TASK_POLICY,
    pre_policy_score: raw,
    final_score: finalScore,
    applied_cap: cap,
    cap_reasons: capReasons,
    reason_code: cap === 0
      ? (primary?.code || assessment.outcome)
      : controlled
        ? 'REFERENCE_COVERAGE'
        : dialogue
          ? (primary?.code || 'TURN_COVERAGE')
          : primary?.code || (cap !== null ? 'POLICY_CAP' : 'RUBRIC'),
  };
}
