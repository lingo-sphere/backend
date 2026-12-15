import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID, createHash } from 'crypto';
import { performance } from 'perf_hooks';
import { runWithRequestBudget } from './request-budget.util';

export const AI_TELEMETRY_VERSION = 'ai-evidence-v1';
export type AiTrace = {
  execution_id: string; trace_id: string; scope: string; source_service: string; skill: string; operation: string;
  user_id?: string; source_id?: string; exercise_id?: string; created_at: Date; completed_at?: Date;
  duration_ms?: number; status?: string; error_code?: string; stages: any[]; quality?: any; result?: any;
  instrumentation_version: string; clock: string; ai_called: boolean; stages_dropped: number;
  input_metrics?: any;
};
type Context = { trace: AiTrace; start: number; parent?: string; active: Set<string> };
const storage = new AsyncLocalStorage<Context>();
export const currentAiTrace = () => { const trace = storage.getStore()?.trace; return trace?.completed_at ? undefined : trace; };
export function markAiTraceFailure(error: any) { const trace = currentAiTrace(); if (trace) { trace.status = 'FAILED'; trace.error_code = symbolicError(error); } }
export const symbolicError = (e: any) => {
  const code = e?.code || e?.error_code || (typeof e?.getResponse === 'function' ? e.getResponse()?.error_code : undefined) || e?.message;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_:.-]{1,119}$/.test(code) ? code : e?.name === 'AbortError' ? 'ABORTED' : 'EXECUTION_FAILED';
};
export function createAiTrace(meta: Partial<AiTrace>): AiTrace {
  return { execution_id: randomUUID(), trace_id: randomUUID(), scope: 'AI_REQUEST', source_service: 'DIRECT', skill: 'UNKNOWN', operation: 'GRADING',
    created_at: new Date(), stages: [], instrumentation_version: AI_TELEMETRY_VERSION, clock: 'PROCESS_MONOTONIC', ai_called: false, stages_dropped: 0, ...meta };
}
export function aiInputEvidence(body: any) {
  const task = body?.input_data || {}, submission = task.student_submission;
  const definition = { type: task.exercise_type, standard: task.grading_standard, prompt: task.task_prompt, instruction: task.instruction,
    source_text: task.source_text, reference_text: task.reference_text, requirements: task.task_requirements, rubric: task.rubric,
    scenario: task.dialogue_scenario, level: task.cefr_level || task.writing_level,
    test_type: body?.test_type, reading_context: body?.reading_context,
    questions: body?.wrong_questions?.map((q: any) => ({ question_number: q.question_number, question_text: q.question_text, correct_answer: q.correct_answer })) };
  const recordings = task.dialogue_turns_audio?.filter((r: any) => r.speaker === 'USER') || (task.audio_data ? [task] : []);
  const bytes = recordings.map((r: any) => {
    const b64 = typeof r.audio_data === 'string' ? r.audio_data.replace(/^data:[^,]+,/, '').replace(/\s/g, '') : '';
    return b64 && /^[A-Za-z0-9+/]+={0,2}$/.test(b64) ? Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0) : null;
  });
  const canonical = (v: any): any => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
  return { task_definition_sha256: createHash('sha256').update(JSON.stringify(canonical(definition))).digest('hex'),
    text_word_count: typeof submission === 'string' && submission.trim() ? submission.trim().split(/\s+/u).length : null,
    audio_bytes: bytes.length && bytes.every((b: number | null) => b !== null) ? bytes.reduce((a: number, b: number) => a + b, 0) : null,
    submitted_audio_count: recordings.length || null, question_count: Array.isArray(body?.wrong_questions) ? body.wrong_questions.length : null,
    exercise_type: task.exercise_type || null, grading_standard: task.grading_standard || null, level: task.cefr_level || task.writing_level || null };
}
export const inAiTrace = <T>(trace: AiTrace, fn: () => T) => storage.run({ trace, start: performance.now(), active: new Set() }, fn);
export function completeAiTrace(trace: AiTrace, started: number, status: string, error?: any) {
  trace.duration_ms = Math.round(Math.max(0, performance.now() - started) * 100) / 100;
  trace.completed_at = new Date(); trace.status = status;
  if (error) trace.error_code = symbolicError(error);
}
export function noteAiResult(result: any) { const ctx = storage.getStore(); if (ctx) ctx.trace.result = result; }
export function noteAiTeacherPair(pair: { ai_score: number | null; teacher_score: number; independent: boolean }, skill?: string, userId?: string) {
  const trace = currentAiTrace(); if (!trace) return;
  trace.quality = { ...trace.quality, teacher_pair: pair };
  if (skill) trace.skill = skill; if (userId) trace.user_id = userId;
}
export async function measureAiStage<T>(name: string, fn: () => Promise<T>, kind = 'PROCESSING', metadata: any = {}): Promise<T> {
  const ctx = storage.getStore();
  if (!ctx || ctx.trace.completed_at || ctx.active.has(name)) return fn();
  if (ctx.trace.stages.length >= 160) { ctx.trace.stages_dropped++; return fn(); }
  const start = performance.now();
  if (name === 'AZURE_RECOGNITION') ctx.trace.ai_called = true;
  const span: any = { stage_id: randomUUID(), parent_id: ctx.parent || null, name, kind,
    offset_ms: Math.max(0, start - ctx.start), status: 'RUNNING', ...metadata };
  ctx.trace.stages.push(span);
  try {
    const result: any = await storage.run({ ...ctx, parent: span.stage_id, active: new Set([...ctx.active, name]) }, fn);
    const failedHttp = kind === 'PROVIDER_HTTP' && typeof result?.status === 'number' && (result.status < 200 || result.status >= 300);
    span.status = failedHttp || result?.success === false || result?.status === 'FAILED' || (kind === 'AI_CLIENT' && result == null) || (typeof result?.ok === 'boolean' && !result.ok) ? 'FAILED' : 'SUCCESS';
    if (kind === 'PROVIDER_HTTP') { ctx.trace.ai_called = true; span.http_status = result?.status ?? null; }
    if (kind === 'COMPLETION' && result) {
      ctx.trace.ai_called = true;
      for (const key of ['model', 'provider_model_version', 'input_tokens', 'output_tokens', 'cost_usd', 'tokens_estimated', 'cost_estimated', 'finish_reason']) span[key] = result[key] ?? null;
      span.tokens_estimated = result.tokens_estimated ?? true; span.cost_estimated = result.cost_estimated ?? true;
      if (!result.success) span.error_code = symbolicError({ message: result.error });
    }
    if (kind === 'AI_CLIENT') { ctx.trace.ai_called = true; noteAiResult(result); }
    return result;
  } catch (error) { span.status = 'FAILED'; span.error_code = symbolicError(error); throw error; }
  finally { span.duration_ms = Math.round(Math.max(0, performance.now() - start) * 100) / 100; }
}
export function AiStage(name: string | ((args: any[]) => string), kind = 'PROCESSING') {
  return (_target: any, _key: string, descriptor: PropertyDescriptor) => {
    const original = descriptor.value;
    descriptor.value = function (...args: any[]) { return measureAiStage(typeof name === 'function' ? name(args) : name, () => original.apply(this, args), kind); };
  };
}

/** Metadata only; never persist learner text, audio, prompts, credentials or model response bodies. */
export function aiResultEvidence(raw: any) {
  const unwrapped = raw?.data && (raw.data.output_data || raw.data.explanations) ? raw.data : raw;
  const value = unwrapped?.toObject ? unwrapped.toObject() : unwrapped || {};
  const output = value.output_data || value.ai_evaluation || value.ai_result || value;
  const assessments = output.azure_assessments || [];
  const confidences = assessments.map((r: any) => r.assessment?.confidence).filter((n: any) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1);
  const finite = (n: any) => typeof n === 'number' && Number.isFinite(n) ? n : null;
  return { evaluation_id: value._id ? String(value._id) : null, cache_hit: value.is_cached === true || value.provider_metrics?.cache_hit === true,
    prompt_version: output.speaking_prompt_version || value.prompt_id || value.input_data?.speaking_prompt_version || value.input_data?.prompt_version || null,
    grading_version: output.grading_version || null, score: finite(output.overall_score), raw_score: finite(output.raw_score), max_score: finite(output.max_score),
    assessment_method: output.assessment_method || value.provider_metrics?.assessment_method || null,
    reused_language_turn_count: Array.isArray(output.language_checkpoint?.reused_turns) ? output.language_checkpoint.reused_turns.length : null,
    speaking_progress: value.provider_metrics?.speaking_progress || null,
    criteria_scores: output.criteria_scores || null, task_outcome: output.task_assessment?.outcome || null,
    image_input: value.provider_metrics?.picture_input || (value.input_data?.task_image?.data && /^image\/(jpeg|png|webp)$/.test(value.input_data.task_image.mime_type) ? 'IMAGE' : null),
    audio_duration_seconds: assessments.length ? assessments.reduce((n: number, r: any) => n + (finite(r.assessment?.duration_seconds) || 0), 0) : null,
    rubric_weights: value.input_data?.rubric || null,
    confidence: { grading_probability: null, grading_probability_reason: 'NOT_CALIBRATED_AGAINST_TEACHERS',
      asr_mean: confidences.length ? confidences.reduce((a: number, b: number) => a + b, 0) / confidences.length : null,
      asr_min: confidences.length ? Math.min(...confidences) : null, asr_samples: confidences.length,
      asr_source: confidences.length ? 'AZURE_RECOGNITION_CONFIDENCE' : null,
      task_verified: output.course_task_verification?.verified === true ? true : null,
      transcription_warning_count: Array.isArray(output.transcription_warnings) ? output.transcription_warnings.length : null },
    validation_failure: value.provider_metrics?.failure_code || value.error_message ? symbolicError({ message: value.provider_metrics?.failure_code || value.error_message }) : null };
}

export function AiWorkflow(source: string, skill: string, operation: string, metadata: (args: any[]) => any = () => ({})) {
  return (_target: any, _key: string, descriptor: PropertyDescriptor) => {
    const original = descriptor.value;
    descriptor.value = async function (...args: any[]) {
      const details = metadata(args);
      if (details.skip) return original.apply(this, args);
      if (currentAiTrace()) return original.apply(this, args);
      const trace = createAiTrace({ scope: 'WORKFLOW', source_service: source, skill, operation, ...details });
      const start = performance.now(); let result: any, failure: any;
      const write = (discovery: any, body: any) => runWithRequestBudget(Date.now() + 2500, () => discovery.callService('ai-service', '/ai/internal/telemetry/workflow', { method: 'POST', timeout: 2500, body }));
      try {
        const discovery = (this as any).discoveryClientService || (this as any).discoveryClient;
        if (discovery) void write(discovery, { ...trace, status: 'RUNNING' }).catch(() => (this as any).logger?.warn('AI_TELEMETRY_START_FAILED'));
      } catch { (this as any).logger?.warn('AI_TELEMETRY_START_FAILED'); }
      try { result = await inAiTrace(trace, () => original.apply(this, args)); return result; }
      catch (error) { failure = error; throw error; }
      finally {
        completeAiTrace(trace, start, failure || trace.status === 'FAILED' ? 'FAILED' : trace.stages.some(s => s.kind === 'AI_CLIENT' && s.status === 'FAILED') || ['GRADING_FAILED','REVIEW_REQUIRED','WAITING_TEACHER'].includes(result?.status) ? 'PARTIAL' : 'SUCCESS', failure);
        trace.quality = { ...aiResultEvidence(trace.result || result), ...trace.quality }; delete trace.result;
        try {
          const discovery = (this as any).discoveryClientService || (this as any).discoveryClient;
          if (discovery) void write(discovery, trace)
            .then((saved: any) => { if (!saved) (this as any).logger?.warn('AI_TELEMETRY_WRITE_FAILED'); })
            .catch(() => (this as any).logger?.warn('AI_TELEMETRY_WRITE_FAILED'));
        } catch { (this as any).logger?.warn('AI_TELEMETRY_WRITE_FAILED'); }
      }
    };
  };
}
