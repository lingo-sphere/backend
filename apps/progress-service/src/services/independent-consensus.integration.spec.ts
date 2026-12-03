import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, createConnection, Model } from 'mongoose';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { independentAssessmentSchema, independentCaseSchema } from '@libs/common/src/independent-grading/independent-grading.module';
import { independentContext, independentSessionSource, independentSkillSource } from '@libs/common/src/independent-grading/independent-grading.util';
import { UserSkillSubmissionSchema } from '../schemas/user-skill-submission.schema';
import { CourseTestSessionSchema } from '../schemas/course-test-session.schema';
import { CourseAssessmentService } from './course-assessment.service';
import { SkillSubmissionService } from './skill-submission.service';
jest.mock('./assessment-progress.service', () => ({ AssessmentProgressService: class {} }));
jest.mock('./course-progress.service', () => ({ CourseProgressService: class {} }));
jest.setTimeout(120000);

describe('consensus updates official course scores without changing AI evidence', () => {
  let mongo: MongoMemoryServer, connection: Connection, cases: Model<any>, audits: Model<any>, skills: Model<any>, sessions: Model<any>;
  let independent: IndependentGradingService, assessment: CourseAssessmentService, service: SkillSubmissionService, progress: any;
  const task = { task_prompt: 'Describe your room.', exercise_type: 'DESCRIBE_PICTURE' }, content = 'My room has a desk and a bed.';
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); connection = await createConnection(mongo.getUri()).asPromise();
    cases = connection.model('ConsensusCase', independentCaseSchema); audits = connection.model('ConsensusAudit', independentAssessmentSchema);
    skills = connection.model('ConsensusSkill', UserSkillSubmissionSchema); sessions = connection.model('ConsensusSession', CourseTestSessionSchema);
    await Promise.all([cases.init(), audits.init(), skills.init(), sessions.init()]);
  });
  afterAll(async () => { await connection?.close(); await mongo?.stop() });
  beforeEach(async () => {
    await Promise.all([cases.deleteMany({}), audits.deleteMany({}), skills.deleteMany({}), sessions.deleteMany({})]);
    independent = new IndependentGradingService(audits, cases);
    progress = { status: 'IN_PROGRESS', final_test_attempts: [], final_test_attempt_id: '', completed_lessons_count: 10, total_lessons_count: 10, save: jest.fn(async () => undefined) };
    assessment = new CourseAssessmentService(sessions as any, skills as any, { findOne: async () => progress } as any, {} as any, independent);
    service = new SkillSubmissionService(skills as any, {} as any, {} as any, {} as any, {} as any, assessment, {} as any,
      { finalizeReadySession: jest.fn(async () => undefined) } as any, independent);
    independent.registerDelivery('COURSE_SKILL:', j => service.applyIndependentConsensus(j));
    independent.registerDelivery('COURSE_SESSION:', j => assessment.applyObjectiveConsensus(j));
  });
  async function fixture() {
    const session = await sessions.create({ user_id: 'learner', course_id: 'course', status: 'SUBMITTED', test_type: 'final-test',
      expires_at: new Date(Date.now() + 60000), score: 60, is_passed: false, raw_questions: [{ question_text: 'Q1', skill_type: 'READING' }, { question_text: 'Q2', skill_type: 'LISTENING' }],
      assessment_snapshot: { required: ['LISTENING','READING','SPEAKING','WRITING'], weights: { LISTENING:25, READING:25, SPEAKING:25, WRITING:25 }, passing_score:80, minimum_scores:{}, version:'course-test-v1' },
      result: { skill_scores: { LISTENING:80, READING:80, SPEAKING:80, WRITING:0 }, score:60, is_passed:false } });
    progress.final_test_attempt_id = String(session._id); progress.final_test_attempts = [{ attempt_id:String(session._id), score:60, is_passed:false }];
    await skills.create({ user_id:'learner',course_id:'course',session_id:String(session._id),skill:'SPEAKING',test_type:'final-test',status:'AI_GRADED',ai_score:80,final_score:80,grading_version:'speaking-v4' });
    const ai = { overall_score:0, detailed_feedback:'AI baseline must stay unchanged', criteria_scores:{task_achievement:0} };
    const writing = await skills.create({ user_id:'learner',course_id:'course',session_id:String(session._id),skill:'WRITING',test_type:'final-test',status:'AI_GRADED',
      ai_score:0,final_score:0,ai_evaluation:ai,essay_text:content,task_snapshot:task,grading_version:'writing-v4' });
    return { session, writing, ai };
  }
  async function rateWriting(row: any, reviewer: string, score: number) {
    const source=independentSkillSource(row.toObject()), key=`COURSE_SKILL:${row._id}`, context=independentContext(row,'COURSE_SKILL',String(row._id));
    const form=await independent.open(key,reviewer,source,context), r=source.fixed_rubric;
    return independent.submit(key,reviewer,source,task,{source_hash:form.source_hash,lease_token:form.lease_token,evidence_confirmed:true,prior_ai_exposure:false,feedback:`Review ${reviewer}`,
      teacher_grading:{criteria_scores:Object.fromEntries(r.criteria.map(c=>[c.key,score])),task_assessment:{outcome:'ON_TASK',reason:'The room is described.',requirements:r.task_policy.requirements.map(q=>({requirement_id:q.id,status:'MET',evidence:[content]}))}}},context);
  }
  it('does not change a learner score after GV1; GV2 finalizes and refreshes pass/fail and progress', async () => {
    const {session,writing,ai}=await fixture();
    await rateWriting(writing,'one',80);
    expect((await skills.findById(writing._id)).final_score).toBe(0);
    expect((await sessions.findById(session._id)).score).toBe(60);
    await rateWriting(writing,'two',90);
    const result=await skills.findById(writing._id), updated=await sessions.findById(session._id);
    expect(result.final_score).toBe(85);expect(result.score_source).toBe('TEACHER_CONSENSUS');
    expect(result.ai_score).toBe(0); expect(result.original_ai_score).toBe(0);
    expect(result.toObject().ai_evaluation).toEqual(ai);
    expect(updated.score).toBe(81);expect(updated.is_passed).toBe(true);expect(progress.status).toBe('COMPLETED');expect(progress.save).toHaveBeenCalled();
    await expect(service.teacherReviewSubmission(String(writing._id),'one','One',{teacher_score:10,teacher_feedback:'Override'} as any,'ADMIN')).rejects.toThrow('khóa');
    await independent.retryDeliveries();expect((await skills.findById(writing._id)).review_history).toHaveLength(1);
  });
  it('objective consensus changes Reading/Listening only and keeps Speaking/Writing scores', async () => {
    const {session}=await fixture(), data=session.toObject(), source=independentSessionSource(data), key=`COURSE_SESSION:${session._id}`;
    const context={...independentContext({...data,skill:'OBJECTIVE'},'COURSE_SESSION',String(session._id)),session_id:String(session._id),question_skills:source.questions.map(q=>({index:q.index,skill:q.skill_type}))};
    for(const reviewer of ['one','two']) {
      const form=await independent.open(key,reviewer,source,context);
      await independent.submit(key,reviewer,source,null,{source_hash:form.source_hash,lease_token:form.lease_token,evidence_confirmed:true,prior_ai_exposure:false,
        feedback:'Checked the options.',question_grades:source.questions.map(q=>({index:q.index,is_correct:true}))},context);
    }
    const updated=await sessions.findById(session._id);
    expect(updated.result.skill_scores).toEqual({LISTENING:100,READING:100,SPEAKING:80,WRITING:0});
    expect(updated.original_auto_result.skill_scores.READING).toBe(80);
    expect(updated.score).toBe(70);
    await expect(assessment.assertSessionReviewOwner(String(session._id),'one')).rejects.toThrow('chốt');
  });
  it('permits any instructor to receive independent work while retaining original course-edit/review authorization',async()=>{
    const {writing}=await fixture();const teacher={user_id:'unrelated-instructor',role:'INSTRUCTOR'};
    await expect(service.independentSubmission(String(writing._id),teacher)).resolves.toBeTruthy();
    await expect(service.independentSubmission(String(writing._id),{user_id:'student',role:'STUDENT'})).rejects.toThrow('giáo viên');
  });
});
