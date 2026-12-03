import { AiStage, AiWorkflow, aiInputEvidence, aiResultEvidence, createAiTrace, inAiTrace, currentAiTrace, measureAiStage, noteAiTeacherPair, markAiTraceFailure } from './ai-telemetry.util';

describe('AI telemetry clocks, isolation and evidence', () => {
  it('isolates concurrent requests and records nested stages without summing them', async () => {
    const a=createAiTrace({skill:'WRITING'}),b=createAiTrace({skill:'SPEAKING'});
    await Promise.all([a,b].map(t=>inAiTrace(t,()=>measureAiStage('outer',async()=>measureAiStage('inner',async()=>{await new Promise(r=>setTimeout(r,5));return currentAiTrace()?.execution_id})))));
    expect(a.stages).toHaveLength(2);expect(b.stages).toHaveLength(2);expect(a.stages[1].parent_id).toBe(a.stages[0].stage_id);
    expect(a.stages[0].duration_ms).toBeGreaterThanOrEqual(a.stages[1].duration_ms);expect(currentAiTrace()).toBeUndefined();
  });
  it('uses a monotonic clock even if wall time moves backwards',async()=>{
    const trace=createAiTrace({});const date=jest.spyOn(Date,'now').mockReturnValue(-100000);
    try{await inAiTrace(trace,()=>measureAiStage('test',async()=>true));expect(trace.stages[0].duration_ms).toBeGreaterThanOrEqual(0)}finally{date.mockRestore()}
  });
  it('records HTTP failures and redacts unsafe exception messages',async()=>{
    const trace=createAiTrace({});await inAiTrace(trace,async()=>{
      await measureAiStage('HTTP',async()=>({status:503,ok:false}),'PROVIDER_HTTP');
      await expect(measureAiStage('bad',async()=>{throw Error('url https://provider?key=SECRET')})).rejects.toThrow();
    });expect(trace.ai_called).toBe(true);expect(trace.stages[0].status).toBe('FAILED');expect(trace.stages[0].http_status).toBe(503);
    expect(JSON.stringify(trace)).not.toContain('SECRET');
  });
  it('bounds stage storage while retaining a dropped-stage count',async()=>{
    const trace=createAiTrace({});await inAiTrace(trace,async()=>{for(let i=0;i<165;i++)await measureAiStage('test',async()=>true)});
    expect(trace.stages).toHaveLength(160);expect(trace.stages_dropped).toBe(5);
  });
  it('does not manufacture grading confidence from ASR confidence or a model score',()=>{
    const evidence=aiResultEvidence({output_data:{overall_score:99,confidence:.99,azure_assessments:[{assessment:{confidence:.8}},{assessment:{confidence:.6}}]}});
    expect(evidence.confidence.grading_probability).toBeNull();expect(evidence.confidence.asr_mean).toBe(.7);expect(evidence.confidence.asr_min).toBe(.6);expect(evidence.confidence.asr_samples).toBe(2);
  });
  it('never stores audio, student text, prompts or response bodies in extracted evidence',()=>{
    const evidence=aiResultEvidence({input_data:{audio_data:'RAW_AUDIO',student_submission:'PRIVATE_TEXT'},output_data:{transcript:'SECRET_TRANSCRIPT'},request_prompt:'PRIVATE_PROMPT'});
    expect(JSON.stringify(evidence)).not.toMatch(/RAW_AUDIO|PRIVATE_TEXT|SECRET_TRANSCRIPT|PRIVATE_PROMPT/);
  });
  it('records picture input without copying the image payload',()=>{
    const evidence=aiResultEvidence({input_data:{task_image:{data:'PRIVATE_IMAGE_BYTES',mime_type:'image/png'}}});
    expect(evidence.image_input).toBe('IMAGE');expect(JSON.stringify(evidence)).not.toContain('PRIVATE_IMAGE_BYTES');
  });
  it('hashes the task independently of learner text and measures workload without storing content',()=>{
    const a=aiInputEvidence({input_data:{task_prompt:'Private task',exercise_type:'OPINION_RESPONSE',student_submission:'He goes to work.',audio_data:Buffer.from('test').toString('base64'),rubric:{grammar:40,content:60}}});
    const b=aiInputEvidence({input_data:{task_prompt:'Private task',exercise_type:'OPINION_RESPONSE',student_submission:'A different private answer.',rubric:{content:60,grammar:40}}});
    expect(a.task_definition_sha256).toBe(b.task_definition_sha256);expect(a.text_word_count).toBe(4);expect(a.audio_bytes).toBe(4);
    expect(JSON.stringify(a)).not.toContain('Private task');expect(JSON.stringify(a)).not.toContain('He goes');
  });
  it('avoids duplicate completion accounting caused by recursive budget setup',async()=>{
    class Engine { @AiStage('LLM','COMPLETION') async call(depth=0):Promise<any>{if(!depth)return this.call(1);return{success:true,input_tokens:10,output_tokens:4,cost_usd:.01,tokens_estimated:false}} }
    const trace=createAiTrace({});await inAiTrace(trace,()=>new Engine().call());expect(trace.stages).toHaveLength(1);expect(trace.stages[0].input_tokens).toBe(10);
  });
  it('logs each workflow retry separately and preserves teacher-pair provenance',async()=>{
    class Service {discoveryClientService={callService:jest.fn(async()=>({saved:true}))};
      @AiWorkflow('PRACTICE','WRITING','TEACHER_REVIEW') async run(){noteAiTeacherPair({ai_score:80,teacher_score:70,independent:false});return{status:'COMPLETED'}}}
    const service=new Service();await service.run();await service.run();const a=(service.discoveryClientService.callService.mock.calls as any).filter(call=>call[2].body.status!=='RUNNING');
    expect(a).toHaveLength(2);expect(a[0][2].body.execution_id).not.toBe(a[1][2].body.execution_id);expect(a[0][2].body.quality.teacher_pair.teacher_score).toBe(70);
  });
  it('records swallowed domain failures rather than reporting a successful workflow',async()=>{
    class Service {discoveryClientService={callService:jest.fn(async()=>({saved:true}))};@AiWorkflow('PRACTICE','READING','EXPLANATION') async run(){markAiTraceFailure(Error('INVALID_EVIDENCE'));return undefined}}
    const service=new Service();await service.run();const call:any=(service.discoveryClientService.callService.mock.calls as any).find(c=>c[2].body.status!=='RUNNING');expect(call[2].body.status).toBe('FAILED');expect(call[2].body.error_code).toBe('INVALID_EVIDENCE');
  });
});
