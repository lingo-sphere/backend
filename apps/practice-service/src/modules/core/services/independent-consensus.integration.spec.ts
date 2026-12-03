import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { PracticeSubmissionReviewService } from './practice-submission-review.service';
import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import { independentAssessmentSchema, independentCaseSchema } from '@libs/common/src/independent-grading/independent-grading.module';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { independentContext, independentSkillSource } from '@libs/common/src/independent-grading/independent-grading.util';
jest.mock('./speaking-practice.service', () => ({ SpeakingPracticeService: class {} }));
jest.mock('./writing-practice.service', () => ({ WritingPracticeService: class {} }));
jest.setTimeout(120000);

describe('practice consensus transaction and failed-submission handoff', () => {
  let mongo: MongoMemoryReplSet, connection: Connection, writing: Model<any>, requests: Model<any>, cases: Model<any>, audits: Model<any>;
  let independent: IndependentGradingService, reviews: PracticeSubmissionReviewService, outbox: any;
  const exerciseId = new Types.ObjectId(), task = { task_prompt:'Describe the room.', exercise_type:'DESCRIBE_PICTURE' };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet:{count:1} }); connection = await createConnection(mongo.getUri()).asPromise();
    writing=connection.model('PracticeConsensusWriting',WritingSubmissionSchema); requests=connection.model('PracticeConsensusRequest',WritingGradingRequestSchema);
    cases=connection.model('PracticeConsensusCase',independentCaseSchema); audits=connection.model('PracticeConsensusAudit',independentAssessmentSchema);
    await Promise.all([writing.init(),requests.init(),cases.init(),audits.init()]);
  });
  afterAll(async()=>{await connection?.close();await mongo?.stop()});
  beforeEach(async()=>{
    await Promise.all([writing.deleteMany({}),requests.deleteMany({}),cases.deleteMany({}),audits.deleteMany({})]);
    independent=new IndependentGradingService(audits,cases);outbox={createEvent:jest.fn(async()=>undefined)};
    const projection={updateOne:jest.fn(async()=>undefined)};
    reviews=new PracticeSubmissionReviewService({} as any,writing,{} as any,{} as any,{} as any,requests,projection as any,projection as any,projection as any,
      outbox,{} as any,{} as any,undefined,independent);
    independent.registerDelivery('PRACTICE:',j=>reviews.applyIndependentConsensus(j));
  });
  async function rate(source:any,key:string,context:any,reviewer:string,score:number,outcome='ON_TASK') {
    const form=await independent.open(key,reviewer,source,context);
    return independent.submit(key,reviewer,source,task,{source_hash:form.source_hash,lease_token:form.lease_token,evidence_confirmed:true,prior_ai_exposure:false,feedback:'Independent teacher evidence.',
      teacher_grading:{criteria_scores:Object.fromEntries(source.fixed_rubric.criteria.map(c=>[c.key,score])),task_assessment:{outcome,reason:'Checked the original submission.',
        requirements:source.fixed_rubric.task_policy.requirements.map(r=>({requirement_id:r.id,status:outcome==='UNGRADABLE'?'MISSING':'MET',evidence:outcome==='UNGRADABLE'?[]:[source.content]}))}}},context);
  }
  it('preserves the exact AI evaluation, updates only after consensus and delivers once',async()=>{
    const ai={overall_score:55,detailed_feedback:'Original AI baseline'};
    const row=await writing.create({user_id:'learner',exercise_id:exerciseId,content:'The room has a bed.',task_snapshot:task,overall_score:55,ai_evaluation:ai,grading_version:'writing-v4',grading_standard:'PRACTICAL'});
    const data={...row.toObject(),skill:'WRITING'},source=independentSkillSource(data),key=`PRACTICE:WRITING:${row._id}`,context=independentContext(data,'PRACTICE_RESULT',String(row._id));
    await rate(source,key,context,'one',80);expect((await writing.findById(row._id)).overall_score).toBe(55);
    await rate(source,key,context,'two',90);
    const saved=await writing.findById(row._id);expect(saved.overall_score).toBe(85);expect(saved.original_ai_score).toBe(55);expect(saved.toObject().ai_evaluation).toEqual(ai);
    expect(saved.score_source).toBe('TEACHER_CONSENSUS');expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    await independent.retryDeliveries();expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    await expect(reviews.decide('WRITING',String(row._id),{role:'ADMIN',user_id:'one'} as any,{} as any)).rejects.toThrow('khóa');
  });
  it('finalizes an intentionally empty failed Writing request without inventing AI output or duplicate attempts',async()=>{
    const request=await requests.create({user_id:'learner',exercise_id:String(exerciseId),request_id:'empty-request',status:'FAILED',input:{user_content:''},context:{task}});
    const data={skill:'WRITING',user_id:'learner',task_snapshot:task,content:'',grading_origin:'UNGRADED'},source=independentSkillSource(data),key=`PRACTICE:WRITING:${request._id}`,context=independentContext(data,'PRACTICE_REQUEST',String(request._id));
    await rate(source,key,context,'one',0,'UNGRADABLE');await rate(source,key,context,'two',0,'UNGRADABLE');
    const saved=await writing.findOne(),completed=await requests.findById(request._id);
    expect(saved.content).toBe('');expect(saved.final_score).toBe(0);expect(saved.is_empty_submission).toBe(true);expect(saved.original_ai_score).toBeNull();expect(saved.toObject().ai_evaluation || {}).toEqual({});
    expect(completed.status).toBe('COMPLETED');expect(completed.submission_id).toBe(String(saved._id));
    expect(saved.teacher_consensus_summary.source_key).toBe(key);
    await reviews.applyIndependentConsensus(await cases.findOne().lean());expect(await writing.countDocuments()).toBe(1);expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
});
