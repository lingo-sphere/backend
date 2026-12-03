import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { defer, lastValueFrom } from 'rxjs';
import { performance } from 'perf_hooks';
import { AiPerformanceService } from './ai-performance.service';
import { createAiTrace, inAiTrace, completeAiTrace, aiResultEvidence, aiInputEvidence, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';

export function performanceMetadata(req: any) {
  const body = req.body || {}, input = body.input_data || {};
  const origin = req.headers?.['x-ai-source-service'] || body.source_service;
  const source_service = ['PRACTICE','COURSE','EXAM','DIRECT'].includes(origin) ? origin : 'DIRECT';
  const type = String(body.evaluation_type || body.skill_type || body.test_type || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi,'d').toUpperCase();
  const questionSkills = [...new Set((body.wrong_questions || []).map((q: any) => String(q.skill_type || q.domain || '').toUpperCase()).filter(Boolean))];
  const aliases = { GRAMMAR:'NGU PHAP',WRITING:'VIET',READING:'DOC',SPEAKING:'NOI',LISTENING:'NGHE' };
  const skill = Object.keys(aliases).find(k => type.includes(k) || type.includes(aliases[k])) || (questionSkills.length === 1 ? String(questionSkills[0]).toUpperCase() : questionSkills.length > 1 ? 'MIXED' : 'UNKNOWN');
  const correlation = req.headers?.['x-ai-trace-id'];
  return { ...(typeof correlation === 'string' && /^[\w-]{8,100}$/.test(correlation) ? { trace_id: correlation } : {}), source_service,
    skill: ['GRAMMAR','WRITING','READING','SPEAKING','LISTENING','MIXED'].includes(skill) ? skill : 'UNKNOWN',
    user_id: req.params?.userId, source_id: body.source_id || body.attempt_id, exercise_id: body.exercise_id || body.course_id,
    input_metrics: aiInputEvidence(body),
    operation: String(req.url).includes('explain-test-errors') ? 'EXPLANATION' : 'GRADING' };
}
@Injectable()
export class AiPerformanceInterceptor implements NestInterceptor {
  constructor(private readonly logs: AiPerformanceService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest();
    if (req.method !== 'POST' || !/\/ai\/evaluations\/(evaluate|explain-test-errors)\//.test(req.originalUrl || req.url)) return next.handle();
    return defer(() => {
      const trace = createAiTrace(performanceMetadata(req)), started = performance.now();
      return inAiTrace(trace, async () => {
        await measureAiStage('TELEMETRY_START_WRITE', () => this.logs.startBestEffort(trace), 'INSTRUMENTATION');
        try {
          const value: any = await lastValueFrom(next.handle());
          trace.quality = aiResultEvidence(value);
          const result = value?.data && typeof value.data === 'object' ? value.data : value;
          const invalidExplanation = trace.operation === 'EXPLANATION' && (!result || typeof result.summary !== 'string' || !result.summary.trim() || !Array.isArray(result.explanations) || result.explanations.length !== (req.body?.wrong_questions || []).length || result.explanations.some((r: any) => typeof r?.why_wrong !== 'string' || !r.why_wrong.trim() || typeof r?.why_correct !== 'string' || !r.why_correct.trim()));
          const failed = result == null || result.status === 'FAILED' || result.status === 'GRADING_FAILED' || invalidExplanation;
          completeAiTrace(trace, started, failed ? 'FAILED' : 'SUCCESS');
          if (failed) trace.error_code = invalidExplanation ? 'AI_EXPLANATION_SCHEMA_INVALID' : trace.quality.validation_failure || 'AI_EMPTY_OR_INVALID_RESULT';
          await this.logs.bestEffort(trace);
          return value;
        } catch (error) {
          completeAiTrace(trace, started, error?.status === 403 ? 'DENIED' : req.aborted ? 'CANCELLED' : 'FAILED', error);
          await this.logs.bestEffort(trace); throw error;
        }
      });
    });
  }
}
