import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION } from '@libs/common/src/utils/speaking-calibration.util';
jest.mock('./assessment-progress.service', () => ({ AssessmentProgressService: class {} }));
import { SkillSubmissionService } from './skill-submission.service';
import { speakingAudio } from '@libs/common/src/utils/speaking-audio.util';
import {
  publicCourseSkillProfile,
  aggregateCourseScores,
  courseAssessmentSnapshot,
} from './course-assessment.util';

jest.mock('./course-progress.service', () => ({
  CourseProgressService: class {},
}));
jest.mock('./course-assessment.service', () => ({
  CourseAssessmentService: class {},
}));
jest.mock('@libs/common/src/utils/speaking-grading.util', () => ({
  ...jest.requireActual('@libs/common/src/utils/speaking-grading.util'),
  validatedSpeakingResult: jest.fn((value) => value),
}));
jest.mock('@libs/common/src/utils/writing-grading.util', () => ({
  ...jest.requireActual('@libs/common/src/utils/writing-grading.util'),
  validatedWritingResult: jest.fn((value) => value),
}));

const audio = `data:audio/webm;base64,${Buffer.alloc(300, 1).toString(
  'base64',
)}`;
function fixture() {
  let row: any = null;
  const output = {
    overall_score: 78,
    criteria_scores: {
      pronunciation: 75,
      fluency: 80,
      grammatical_accuracy: 78,
      lexical_resource: 80,
    },
    course_task_verification: { verified: true, version: 'course-task-review-v1' },
    grading_version: SPEAKING_CALIBRATED_GRADING_VERSION,
    speaking_prompt_version: SPEAKING_PROMPT_VERSION,
    acoustic_provider_version: 'azure-speaking-v1',
    azure_assessments: [{ result_id: 'azure-result' }],
    transcript: 'My answer.',
  };
  const model = {
    findOne: jest.fn(async () => row),
    findById: jest.fn(async () => row),
    create: jest.fn(async (value) => {
      row = { ...value, _id: 'submission' };
      return row;
    }),
    findOneAndUpdate: jest.fn(async (filter, update) => {
      if (
        !row ||
        (filter.status && (typeof filter.status === 'string' ? row.status !== filter.status : !filter.status.$in.includes(row.status))) ||
        (filter.grading_token && row.grading_token !== filter.grading_token)
      )
        return null;
      if (
        filter.$or &&
        !['PENDING', 'GRADING_FAILED'].includes(row.status) &&
        !(
          row.status === 'PROCESSING' &&
          row.grading_started_at < new Date(Date.now() - 120000)
        )
      )
        return null;
      row = { ...row, ...update.$set };
      return row;
    }),
    updateMany: jest.fn(async () => ({ modifiedCount: 0 })),
    updateOne: jest.fn(async (filter, update) => {
      if (
        row &&
        (!filter.status || (typeof filter.status === 'string' ? row.status === filter.status : filter.status.$in.includes(row.status))) &&
        (!filter.grading_token || row.grading_token === filter.grading_token)
      )
        row = { ...row, ...update.$set };
      return { modifiedCount: 1 };
    }),
  };
  const session = {
    _id: 'session',
    user_id: 'learner',
    status: 'IN_PROGRESS',
    expires_at: new Date(Date.now() + 100000),
    assessment_snapshot: {
      speaking: {
        exercise_type: 'READ_ALOUD',
        grading_standard: 'PRACTICAL',
        task_prompt: 'Read this text.',
        reference_text: 'Frozen reference.',
        rubric: { pronunciation: 60, fluency: 40 },
      },
      writing: {
        exercise_type: 'EXPRESS_OPINION',
        grading_standard: 'PRACTICAL',
        task_prompt: 'Discuss teamwork.',
      },
    },
  };
  const discovery = {
    callService: jest.fn(async (..._args: any[]): Promise<any> => ({
      _id: 'evaluation',
      status: 'COMPLETED',
      model_id: 'azure-and-ai',
      prompt_id: require('@libs/common/src/utils/writing-grading.util').WRITING_PROMPT_VERSION,
      output_data: output,
    })),
  };
  (model as any).collection = { updateOne: model.updateOne };
  let storedAudio = audio.split(',')[1];
  const recordingKey = 'users/learner/speaking/recordings/course/submission/turn_0.webm';
  const routedDiscovery = { callService: (target: string, path: string, options?: any) => {
    if (path === '/ai/internal/telemetry/workflow') return Promise.resolve({ saved: true });
    if (path === '/media/internal/submitted-recordings/store') {
      if (options.body.audio_data) storedAudio = options.body.audio_data.replace(/^data:[^,]+,/, '');
      return Promise.resolve({ media_id: 'recording', storage_key: recordingKey, mime_type: 'audio/webm', turn_number: 0 });
    }
    if (path === '/media/internal/submitted-recordings/read') return Promise.resolve({ data: storedAudio, mime_type: 'audio/webm' });
    if (path === '/ai/internal/submitted-recordings/compact') return Promise.resolve({ compacted: true });
    return discovery.callService(target, path, options);
  } };
  const outbox = { createEvent: jest.fn(async () => {}) };
  const assessment = { getSession: jest.fn(async () => session) };
  const progress = { resolveCourseIdForUser: jest.fn(async () => 'course') };
  const service = new SkillSubmissionService(
    model as any,
    {} as any,
    {} as any,
    outbox as any,
    routedDiscovery as any,
    assessment as any,
    progress as any,
  );
  return {
    service,
    model,
    session,
    discovery,
    output,
    assessment,
    outbox,
    get: () => row,
    set: (value) => {
      row = value;
    },
  };
}

describe('course grading uses the practice assessment contract while preserving exam rules', () => {
  it('passes frozen audio, reference, rubric and task policy to the Azure/AI pipeline', async () => {
    const f = fixture();
    const result = await f.service.submitSpeakingSubmission(
      'learner',
      'course',
      { session_id: 'session', audio_url: audio },
    );
    expect(result.status).toBe('AI_GRADED');
    expect(result.ai_evaluation.azure_assessments).toEqual(
      f.output.azure_assessments,
    );
    const request = f.discovery.callService.mock.calls[0] as any;
    expect(request[2].body).toMatchObject({
      source_service: 'COURSE',
      evaluation_type: 'SPEAKING',
      input_data: {
        reference_text: 'Frozen reference.',
        task_policy_version: 'speaking-task-gate-v1',
        audio_mime_type: 'audio/webm',
        rubric: { pronunciation: 60, fluency: 40 },
      },
    });
    expect(request[2].timeout).toBeLessThanOrEqual(300000);
    expect(request[2].timeout).toBeGreaterThan(290000);
    expect(result.final_score).toBe(78);
  });
  it('rejects a new submission after the course deadline', async () => {
    const f = fixture();
    f.session.expires_at = new Date(0);
    await expect(
      f.service.submitSpeakingSubmission('learner', 'course', {
        session_id: 'session',
        audio_url: audio,
      }),
    ).rejects.toThrow('Đã hết thời gian');
    expect(f.model.create).not.toHaveBeenCalled();
  });
  it('retries the saved input after the deadline, ignoring replacement audio', async () => {
    const f = fixture();
    f.discovery.callService.mockRejectedValueOnce(
      new Error('provider unavailable'),
    );
    const failed = await f.service.submitSpeakingSubmission(
      'learner',
      'course',
      { session_id: 'session', audio_url: audio },
    );
    expect(failed.status).toBe('PENDING');
    f.set({...f.get(),next_grading_at:new Date(0)});
    expect(failed.final_score).toBeNull();
    f.session.expires_at = new Date(0);
    const retry = await f.service.submitSpeakingSubmission(
      'learner',
      'course',
      { session_id: 'session', audio_url: 'replacement is ignored' },
    );
    expect(retry.audio_url).toMatch(/^\/media\/stream\/users\//);
    expect(retry.status).toBe('AI_GRADED');
    expect(f.model.create).toHaveBeenCalledTimes(1);
  });
  it('returns a pending submission before slow grading completes', async () => {
    const f = fixture();
    let finish: (value: any) => void;
    f.discovery.callService.mockImplementationOnce(
      () =>
        new Promise<any>((resolve) => {
          finish = resolve;
        }),
    );
    const response = await f.service.submitSpeakingSubmission(
      'learner',
      'course',
      { session_id: 'session', audio_url: audio, async_grading: true },
    );
    expect(response.status).toBe('PENDING');
    expect(response.audio_url).toBeUndefined();
    expect(response.task_snapshot).toBeUndefined();
    await new Promise((resolve) => setImmediate(resolve));
    expect(f.get().status).toBe('PROCESSING');
    finish!({ _id: 'evaluation', status: 'COMPLETED', output_data: f.output });
    await new Promise((resolve) => setImmediate(resolve));
    expect(f.get().status).toBe('AI_GRADED');
    f.service.onModuleDestroy();
  });
  it('does not overwrite a newer lease or teacher grade', async () => {
    const f = fixture();
    f.discovery.callService.mockImplementationOnce(async () => {
      f.set({
        ...f.get(),
        status: 'TEACHER_REVIEWED',
        grading_token: 'new-owner',
        final_score: 91,
      });
      return {
        _id: 'evaluation',
        status: 'COMPLETED',
        model_id: 'ai',
        output_data: f.output,
      };
    });
    const result = await f.service.submitSpeakingSubmission(
      'learner',
      'course',
      { session_id: 'session', audio_url: audio },
    );
    expect(result.final_score).toBe(91);
    expect(result.status).toBe('TEACHER_REVIEWED');
    expect(f.outbox.createEvent).not.toHaveBeenCalled();
  });
  it('checks ownership before exposing a submission status', async () => {
    const f = fixture();
    f.assessment.getSession.mockRejectedValueOnce(
      new Error('Not your session'),
    );
    await expect(
      f.service.getSkillSubmission(
        'other-user',
        'course',
        'session',
        'SPEAKING',
      ),
    ).rejects.toThrow('Not your session');
    expect(f.model.findOne).not.toHaveBeenCalled();
  });
  it('normalizes Safari audio MIME while rejecting a mismatched declaration', () => {
    const mp4 = audio.replace('audio/webm', 'audio/mp4');
    expect(
      speakingAudio({
        audio_data: mp4,
        mime_type: 'audio/mp4;codecs=mp4a.40.2',
      }).mime,
    ).toBe('audio/mp4');
    expect(() =>
      speakingAudio({ audio_data: mp4, mime_type: 'audio/webm' }),
    ).toThrow('không khớp');
    expect(() =>
      speakingAudio({ audio_data: 'data:audio/webm;base64,not-valid!' }),
    ).toThrow();
  });
  it('exposes task instructions without reference answers or the marking rubric', () => {
    expect(
      publicCourseSkillProfile({
        task_prompt: 'Prompt',
        source_text: 'Source',
        task_requirements: ['One'],
        reference_answer: 'Secret',
        rubric: { grammar: 1 },
      }),
    ).toEqual({
      task_prompt: 'Prompt',
      source_text: 'Source',
      task_requirements: ['One'],
    });
  });
  it('keeps Writing on writing-v4 with the frozen essay when a failed job is retried', async () => {
    const f = fixture();
    f.discovery.callService.mockRejectedValueOnce(
      new Error('temporary failure'),
    );
    await f.service.submitWritingSubmission('learner', 'course', {
      session_id: 'session',
      essay_text: 'Teamwork helps us learn.',
    });
    f.set({...f.get(),next_grading_at:new Date(0)});
    const retried = await f.service.submitWritingSubmission(
      'learner',
      'course',
      { session_id: 'session', essay_text: 'A replacement essay.' },
    );
    expect(retried.essay_text).toBe('Teamwork helps us learn.');
    const request = f.discovery.callService.mock.calls[1] as any;
    expect(request[2].body.input_data).toMatchObject({
      grading_version: 'writing-v4',
      student_submission: 'Teamwork helps us learn.',
    });
    expect(retried.task_snapshot).toBeUndefined();
    expect(retried.grading_token).toBeUndefined();
  });
  it('recovers a pending job left by a previous process', async () => {
    const f = fixture();
    f.set({
      _id: 'pending',
      user_id: 'learner',
      course_id: 'course',
      session_id: 'session',
      skill: 'SPEAKING',
      status: 'PENDING',
      submitted_at: new Date(),
      audio_url: audio,
      task_snapshot: {
        ...f.session.assessment_snapshot.speaking,
        task_policy_version: 'speaking-task-gate-v1',
      },
    });
    const query = {
      select: () => query,
      limit: () => query,
      lean: async () => [{ _id: 'pending' }],
    };
    (f.model as any).find = () => query;
    await (f.service as any).recoverPending();
    await new Promise((resolve) => setImmediate(resolve));
    expect(f.get().status).toBe('AI_GRADED');
    f.service.onModuleDestroy();
  });
  it('keeps the course weights, passing threshold and minimum skill scores', () => {
    const snapshot: any = {
      required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
      weights: { LISTENING: 1, READING: 1, SPEAKING: 2, WRITING: 2 },
      passing_score: 70,
      minimum_scores: { SPEAKING: 60 },
    };
    expect(
      aggregateCourseScores(snapshot, {
        LISTENING: 100,
        READING: 100,
        SPEAKING: 50,
        WRITING: 100,
      }),
    ).toEqual({ score: 83, is_passed: false, missing_skills: [] });
    expect(
      aggregateCourseScores(snapshot, {
        LISTENING: 100,
        READING: 100,
        SPEAKING: 80,
      }),
    ).toMatchObject({
      score: null,
      is_passed: null,
      missing_skills: ['WRITING'],
    });
  });
  it('supplies the authoritative course picture to the same multimodal grader', async () => {
    const f = fixture();
    Object.assign(f.session.assessment_snapshot.speaking, {
      exercise_type: 'DESCRIBE_PICTURE',
      prompt_media_id: 'picture-id',
    });
    f.discovery.callService.mockImplementationOnce(
      async () => ({ data: 'aW1hZ2U=', mime_type: 'image/png' }) as any,
    );
    await f.service.submitSpeakingSubmission('learner', 'course', {
      session_id: 'session',
      audio_url: audio,
    });
    expect(f.discovery.callService.mock.calls[0].slice(0, 2)).toEqual([
      'media',
      '/media/files/picture-id/assessment-image',
    ]);
    expect(
      (f.discovery.callService.mock.calls[1][2] as any).body.input_data
        .task_image,
    ).toEqual({ data: 'aW1hZ2U=', mime_type: 'image/png' });
  });
  it('rejects incomplete Writing task context before the course exam begins', () => {
    expect(() => courseAssessmentSnapshot({
      skills: ['SPEAKING','WRITING'], final_test_speaking_prompt:'Give an opinion.',final_test_writing_prompt:'Reply to an email.',
      final_test_questions:[{skill_type:'LISTENING'},{skill_type:'READING'}],
      assessment_config:{writing:{exercise_type:'WRITE_EMAIL'}},
    },'final','final-test')).toThrow('email nguồn');
  });
  it('automatically recovers a delayed failed job without another student submission', async () => {
    const f=fixture(); f.discovery.callService.mockRejectedValueOnce(new Error('provider outage'));
    const response=await f.service.submitSpeakingSubmission('learner','course',{session_id:'session',audio_url:audio});
    expect(response.status).toBe('PENDING');expect(response.final_score).toBeNull();
    f.session.expires_at=new Date(0);
    const query={select:()=>query,limit:()=>query,lean:async()=>f.get().next_grading_at <= new Date() ? [{_id:'submission'}] : []};
    (f.model as any).find=()=>query;
    await (f.service as any).recoverPending();expect(f.discovery.callService).toHaveBeenCalledTimes(1);
    f.set({...f.get(),next_grading_at:new Date(0)});
    await (f.service as any).recoverPending();await new Promise(resolve=>setImmediate(resolve));
    expect(f.get().status).toBe('AI_GRADED');expect(f.get().audio_url).toMatch(/^\/media\/stream\/users\//);expect(f.model.create).toHaveBeenCalledTimes(1);
    f.service.onModuleDestroy();
  });
});


describe('five-minute AI budget and teacher handoff', () => {
  afterEach(() => jest.useRealTimers());

  it('keeps the original five-minute deadline across retries', async () => {
    const f = fixture();
    f.discovery.callService.mockRejectedValueOnce(new Error('temporary'));
    await f.service.submitWritingSubmission('learner', 'course', { session_id: 'session', essay_text: 'Teamwork is useful.' });
    const original = f.get().ai_deadline_at;
    f.set({ ...f.get(), next_grading_at: new Date(0) });
    await f.service.submitWritingSubmission('learner', 'course', { session_id: 'session', essay_text: 'Replacement ignored.' });
    expect(f.get().ai_deadline_at).toEqual(original);
    expect(f.get().essay_text).toBe('Teamwork is useful.');
  });

  it('hands off exactly at five minutes while the provider is still running; late AI is advisory', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T00:00:00Z') });
    const f = fixture();
    let finish!: (value: any) => void;
    f.discovery.callService.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = f.service.submitSpeakingSubmission('learner', 'course', { session_id: 'session', audio_url: audio });
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(299999);
    expect(f.get().status).toBe('PROCESSING');
    await jest.advanceTimersByTimeAsync(1);
    expect(f.get()).toMatchObject({ status: 'WAITING_TEACHER', grading_owner: 'TEACHER', ai_score: null, final_score: null });
    finish({ _id: 'late', status: 'COMPLETED', model_id: 'ai', output_data: f.output });
    await pending;
    expect(f.get()).toMatchObject({ status: 'WAITING_TEACHER', ai_score: null, final_score: null });
    expect(f.get().late_ai_evaluation.overall_score).toBe(78);
  });

  it('does not overwrite a teacher grade when a late provider response arrives', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T00:00:00Z') });
    const f = fixture();
    f.discovery.callService.mockImplementationOnce(async () => {
      f.set({ ...f.get(), status: 'TEACHER_REVIEWED', grading_owner: 'TEACHER', grading_token: 'teacher', final_score: 91 });
      jest.setSystemTime(Date.now() + 300001);
      return { _id: 'late', status: 'COMPLETED', model_id: 'ai', output_data: f.output };
    });
    await f.service.submitSpeakingSubmission('learner', 'course', { session_id: 'session', audio_url: audio });
    expect(f.get()).toMatchObject({ status: 'TEACHER_REVIEWED', final_score: 91, grading_owner: 'TEACHER' });
    expect(f.get().late_ai_evaluation).toBeDefined();
  });

  it('routes unverifiable evidence to the teacher immediately, without assigning zero', async () => {
    const f = fixture();
    f.discovery.callService.mockRejectedValueOnce(new Error('COURSE_AUDIO_REVIEW_REQUIRED'));
    await f.service.submitSpeakingSubmission('learner', 'course', { session_id: 'session', audio_url: audio });
    expect(f.get()).toMatchObject({ status: 'WAITING_TEACHER', teacher_handoff_reason: 'COURSE_AUDIO_REVIEW_REQUIRED', final_score: null });
    expect(f.get().audio_url).toMatch(/^\/media\/stream\/users\//);
  });

  it('does not restart AI or replace input after teacher handoff', async () => {
    const f = fixture();
    f.set({ _id: 'submission', status: 'WAITING_TEACHER', grading_owner: 'TEACHER', essay_text: 'Original.', final_score: null });
    const result = await f.service.submitWritingSubmission('learner', 'course', { session_id: 'session', essay_text: 'Replacement.' });
    expect(result.status).toBe('WAITING_TEACHER');
    expect(f.get().essay_text).toBe('Original.');
    expect(f.discovery.callService.mock.calls.filter(call => String(call[1]).includes('/evaluations/evaluate/'))).toHaveLength(0);
  });

  it('revokes expired work during recovery even if every AI worker is busy', async () => {
    const f = fixture();
    (f.service as any).running.add('one'); (f.service as any).running.add('two'); (f.service as any).running.add('three');
    await (f.service as any).recoverPending();
    expect(f.model.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      status: { $in: ['PENDING', 'PROCESSING', 'GRADING_FAILED', 'REVIEW_REQUIRED'] },
    }), expect.objectContaining({ $set: expect.objectContaining({ status: 'WAITING_TEACHER', final_score: null }) }));
  });

  it('expires a restored submission from its original submission time, before another AI request', async () => {
    const f = fixture();
    f.set({ _id: 'old', status: 'PENDING', submitted_at: new Date(Date.now() - 300000),
      skill: 'WRITING', essay_text: 'Original.', user_id: 'learner' });
    const result = await (f.service as any).gradeSubmission('old');
    expect(result.status).toBe('WAITING_TEACHER');
    expect(f.discovery.callService).not.toHaveBeenCalled();
  });
});
