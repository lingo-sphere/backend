import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, Connection, Model } from 'mongoose';
import { AiPerformanceSchema } from '../schemas/ai-performance.schema';
import { AiPerformanceService, performanceSummary } from './ai-performance.service';
import { createAiTrace } from '@libs/common/src/utils/ai-telemetry.util';
import { AiPerformanceInterceptor, performanceMetadata } from './ai-performance.interceptor';
import { of, throwError, lastValueFrom } from 'rxjs';

describe('Research performance evidence (isolated Mongo, no provider calls)',()=>{
  let mongo:MongoMemoryServer,db:Connection,logs:Model<any>,service:AiPerformanceService;
  beforeAll(async()=>{mongo=await MongoMemoryServer.create();db=await createConnection(mongo.getUri()).asPromise();logs=db.model('PerformanceTest',AiPerformanceSchema);await logs.init();service=new AiPerformanceService(logs,{get:()=> 'research-test-salt',getOrThrow:()=> 'research-test-salt'} as any)});
  afterAll(async()=>{await db.close();await mongo.stop()});beforeEach(async()=>{await logs.deleteMany({})});
  const trace=(patch:any={})=>({...createAiTrace({skill:'WRITING',source_service:'PRACTICE',user_id:'learner-private',source_id:'submission-private'}),completed_at:new Date(),duration_ms:120,status:'SUCCESS',quality:{score:80,prompt_version:'writing-test'},...patch});
  it('persists per execution id, not a mutable quota slot; repeat delivery is idempotent',async()=>{
    const a=trace(),b=trace();await service.save(a);await service.save({...a,duration_ms:999});await service.save(b);
    expect(await logs.countDocuments()).toBe(2);expect((await logs.findOne({execution_id:a.execution_id}).lean() as any).duration_ms).toBe(120);
  });
  it('keeps interrupted starts visible and completes only the matching execution',async()=>{
    const a=trace(),b=trace();await service.start(a);await service.start(b);
    let result=await service.list({});expect(result.summary.running).toBe(2);expect(result.summary.mean_ms).toBeNull();
    await service.save(a);result=await service.list({});expect(result.summary.running).toBe(1);expect(result.summary.measured_duration_n).toBe(1);expect(result.summary.success_rate).toBe(1);
    await service.start(a);expect((await logs.findOne({execution_id:a.execution_id}).lean() as any).status).toBe('SUCCESS');
  });
  it('rejects negative durations, bad scopes and impossible dates',async()=>{
    for(const patch of [{duration_ms:-1},{scope:'OTHER'},{completed_at:'invalid'}])await expect(service.save(trace(patch))).rejects.toThrow();
  });
  it('whitelists metadata and never copies submitted content, arbitrary confidence or unsafe errors',async()=>{
    await service.save(trace({audio_data:'SECRET_AUDIO',prompt:'SECRET_PROMPT',error_code:'URL key=SECRET',quality:{confidence:{grading_probability:.99,asr_mean:1.2},student_submission:'SECRET_ESSAY'},stages:[{stage_id:'s',name:'PROVIDER',kind:'COMPLETION',duration_ms:5,request_body:'SECRET_BODY'}]}));
    const stored=JSON.stringify(await logs.findOne().lean());expect(stored).not.toMatch(/SECRET|student_submission|request_body|audio_data/);expect(stored).toContain('NOT_CALIBRATED_AGAINST_TEACHERS');
  });
  it('exports the entire matching sample, pseudonymizes identifiers and redacts search terms',async()=>{
    for(let i=0;i<3;i++)await service.save(trace());
    const result=await service.list({scope:'AI_REQUEST',q:'learner-private',page:'2',page_size:'1',export:'1'});
    expect(result.items).toHaveLength(3);expect(result.manifest.statistics_n).toBe(3);expect(JSON.stringify(result)).not.toContain('learner-private');expect(JSON.stringify(result)).not.toContain('submission-private');
    expect(result.items[0].user_pseudonym).toHaveLength(64);expect(result.manifest.truncated).toBe(false);
  });
  it('filters source, skill, operation and scope without mixing workflows with API requests',async()=>{
    await service.save(trace());await service.save(trace({scope:'WORKFLOW',skill:'SPEAKING',operation:'TEACHER_REVIEW'}));
    expect((await service.list({})).total).toBe(1);expect((await service.list({scope:'WORKFLOW',skill:'SPEAKING',operation:'TEACHER_REVIEW'})).total).toBe(1);
    await expect(service.list({scope:'UNSUPPORTED'})).rejects.toThrow();await expect(service.list({from:'2026-12-01'})).rejects.toThrow();
  });
  it('stores declared independent teacher evidence separately and blocks accidental overwrites',async()=>{
    const original=trace({operation:'GRADING'});await service.save(original);
    const input={teacher_score:70,independent:true,reviewer_id:'teacher-1'};
    await service.teacherReview(original.execution_id,input);await service.teacherReview(original.execution_id,input);
    await expect(service.teacherReview(original.execution_id,{...input,teacher_score:75})).rejects.toThrow();
    const result=await service.list({scope:'WORKFLOW',operation:'TEACHER_REVIEW',export:'1'});
    expect(result.total).toBe(1);expect(result.summary.teacher_agreement).toMatchObject({independent_pairs:1,mae:10,rmse:10,ai_minus_teacher_bias:10});
    expect(JSON.stringify(result)).not.toContain('teacher-1');expect((await logs.findOne({execution_id:original.execution_id}).lean() as any).quality.score).toBe(80);
  });
  it('never treats routine approval/adjustment as an independent teacher experiment',()=>{
    const summary=performanceSummary([{duration_ms:10,status:'SUCCESS',quality:{teacher_pair:{ai_score:90,teacher_score:90,independent:false}}}]);
    expect(summary.teacher_agreement.reviewed_pairs).toBe(1);expect(summary.teacher_agreement.independent_pairs).toBe(0);expect(summary.teacher_agreement.mae).toBeNull();
  });
  it('computes interpolated latency percentiles and a t interval; missing values stay missing',()=>{
    const summary=performanceSummary([100,200,300,400].map(duration_ms=>({duration_ms,status:'SUCCESS'})));
    expect(summary.mean_ms).toBe(250);expect(summary.median_ms).toBe(250);expect(summary.p95_ms).toBe(385);expect(summary.mean_ci95_ms[0]).toBeLessThan(250);expect(summary.mean_ci95_ms[1]).toBeGreaterThan(250);
    expect(performanceSummary([]).mean_ms).toBeNull();expect(performanceSummary([{duration_ms:1}]).mean_ci95_ms).toBeNull();
  });
  it('maps reading explanations and source headers without persisting question content',()=>{
    expect(performanceMetadata({body:{test_type:'Reading - Article',wrong_questions:[{question_text:'PRIVATE'}]},url:'/ai/evaluations/explain-test-errors/u',headers:{'x-ai-source-service':'PRACTICE'},params:{userId:'u'}})).toMatchObject({source_service:'PRACTICE',skill:'READING',operation:'EXPLANATION'});
  });
  it('records success, failed results and exceptions without changing the original response',async()=>{
    const interceptor=new AiPerformanceInterceptor(service);const req={method:'POST',url:'/ai/evaluations/evaluate/learner',body:{evaluation_type:'WRITING'},params:{userId:'learner'}};
    const context:any={switchToHttp:()=>({getRequest:()=>req})};
    const response={status:'COMPLETED',output_data:{overall_score:80}};expect(await lastValueFrom(interceptor.intercept(context,{handle:()=>of(response)}))).toEqual(response);
    await lastValueFrom(interceptor.intercept(context,{handle:()=>of({status:'FAILED',error_message:'INVALID_EVIDENCE'})}));
    await expect(lastValueFrom(interceptor.intercept(context,{handle:()=>throwError(()=>Error('MODEL_TIMEOUT'))}))).rejects.toThrow('MODEL_TIMEOUT');
    expect(await logs.countDocuments()).toBe(3);expect(await logs.countDocuments({status:'FAILED'})).toBe(2);
  });
});
