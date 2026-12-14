import { createHash } from 'crypto';
import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { SkillSubmissionService } from './skill-submission.service';
import { CourseProgressService } from './course-progress.service';
import { skillTaskScores } from './course-assessment.util';

// Exercise submission storage without starting workers or connecting to a database.
function submissionFixture() {
  const rows: any[] = [];
  const recordings = new Map<string, any>();
  const task = { task_prompt: 'Describe your day.', exercise_type: 'ANSWER_QUESTION' };
  const session: any = {
    _id: new ObjectId(), module_id: 'module-1', test_type: 'post-mini',
    status: 'IN_PROGRESS', expires_at: new Date(Date.now() + 60000),
    assessment_snapshot: {
      speaking_tasks: [{ ...task, task_key: 'speaking-1' }, { ...task, task_key: 'speaking-2' }],
      writing_tasks: [
        { task_prompt: 'Describe your day.', exercise_type: 'EXPRESS_OPINION', task_key: 'writing-1' },
        { task_prompt: 'Describe your town.', exercise_type: 'EXPRESS_OPINION', task_key: 'writing-2' },
      ],
    },
  };
  const findOne = jest.fn(async (filter: any) => rows.find(row =>
    ['user_id', 'course_id', 'session_id', 'skill'].every(key => row[key] === filter[key]) &&
    (typeof filter.task_index === 'object'
      ? filter.task_index.$in.includes(row.task_index ?? null)
      : row.task_index === filter.task_index),
  ) || null);
  const model: any = {
    findOne,
    create: jest.fn(async (input: any) => { rows.push(input); return input; }),
  };
  const discovery: any = {
    callService: jest.fn(async (_service: string, path: string, { body }: any) => {
      if (!path.endsWith('/submitted-recordings/store')) throw new Error(`Unexpected call: ${path}`);
      const key = `${body.user_id}:${body.source_id}:${body.turn_number}`;
      const saved = recordings.get(key);
      if (saved && saved.data !== body.audio_data) throw new ConflictException('Recording content changed');
      if (!saved) recordings.set(key, {
        data: body.audio_data,
        ref: { media_id: new ObjectId().toHexString(), storage_key: `users/${body.user_id}/${body.source_id}.webm`,
          mime_type: body.mime_type, turn_number: body.turn_number },
      });
      return recordings.get(key).ref;
    }),
  };
  const service = new SkillSubmissionService(model, {} as any, {} as any, {} as any, discovery,
    { getSession: jest.fn(async () => session) } as any,
    { resolveCourseIdForUser: jest.fn(async (_user, course) => course) } as any);
  jest.spyOn(service as any, 'readAudio').mockImplementation(async (data: string) => ({ data, mime: 'audio/webm' }));
  jest.spyOn(service as any, 'enqueue').mockImplementation(() => undefined);
  const submit = (taskIndex?: number, data = 'original-audio', userId = 'user-1', courseId = 'course-1') =>
    service.submitSpeakingSubmission(userId, courseId, {
      session_id: String(session._id), task_index: taskIndex, audio_url: data, async_grading: true,
    });
  return { service, session, rows, recordings, model, discovery, submit };
}

describe('course skill submission storage', () => {
  it('keeps same-prompt tasks separate, including their media and frozen task keys', async () => {
    const f = submissionFixture();
    await f.submit(0, 'first-audio');
    await f.submit(1, 'second-audio');
    expect(f.rows).toHaveLength(2);
    expect(f.recordings.size).toBe(2);
    expect(String(f.rows[0]._id)).not.toBe(String(f.rows[1]._id));
    expect(f.rows.map(row => row.task_key)).toEqual(['speaking-1', 'speaking-2']);
    for (const row of f.rows) {
      expect(row.audio_url).toBe(row.recording_refs[0].storage_key);
      expect(row.audio_url).not.toMatch(/^data:|^\/media\/stream\//);
      expect(row.task_snapshot.audio_mime_type).toBe('audio/webm');
      expect(row.audio_archived_at).toBeInstanceOf(Date);
    }
  });

  it('reuses the media reservation after a source database failure', async () => {
    const f = submissionFixture();
    f.model.create.mockRejectedValueOnce(new Error('DB unavailable'));
    await expect(f.submit(1)).rejects.toThrow('DB unavailable');
    expect(f.rows).toHaveLength(0);
    expect(f.recordings.size).toBe(1);
    await f.submit(1);
    expect(f.rows).toHaveLength(1);
    expect(f.recordings.size).toBe(1);
    const calls = f.discovery.callService.mock.calls;
    expect(calls[0][2].body.source_id).toBe(calls[1][2].body.source_id);
    expect(calls[1][2].body.source_id).toBe(String(f.rows[0]._id));
  });

  it('preserves the former single-task reservation ID for task zero', async () => {
    const f = submissionFixture();
    const legacyIdentity = { user_id: 'user-1', course_id: 'course-1', session_id: String(f.session._id), skill: 'SPEAKING' };
    const legacyId = createHash('sha256').update(JSON.stringify(legacyIdentity)).digest('hex').slice(0, 24);
    await f.submit();
    expect(String(f.rows[0]._id)).toBe(legacyId);
    await f.submit(0, 'replacement-audio');
    expect(f.model.create).toHaveBeenCalledTimes(1);
    expect(f.recordings.size).toBe(1);
  });

  it('does not replace legacy graded submissions missing task_index or alter their score', async () => {
    const f = submissionFixture();
    const existing = { _id: new ObjectId(), user_id: 'user-1', course_id: 'course-1',
      session_id: String(f.session._id), skill: 'SPEAKING', status: 'TEACHER_REVIEWED', final_score: 87,
      audio_url: 'legacy-recording', task_snapshot: { task_prompt: 'Original frozen prompt' } };
    f.rows.push(existing);
    const result = await f.submit(0, 'replacement-audio');
    expect(result.final_score).toBe(87);
    expect(existing.audio_url).toBe('legacy-recording');
    expect(existing.task_snapshot.task_prompt).toBe('Original frozen prompt');
    expect(f.model.create).not.toHaveBeenCalled();
    expect(f.discovery.callService).not.toHaveBeenCalled();
  });

  it('does not overwrite an existing task when it is submitted again', async () => {
    const f = submissionFixture();
    await f.submit(1);
    const original = { ...f.rows[0] };
    f.session.assessment_snapshot.speaking_tasks[1].task_prompt = 'Changed prompt';
    await f.submit(1, 'replacement-audio');
    expect(f.rows[0]).toEqual(original);
    expect(f.discovery.callService).toHaveBeenCalledTimes(1);
  });

  it('does not create a submission when archiving fails', async () => {
    const f = submissionFixture();
    f.discovery.callService.mockRejectedValueOnce(new ServiceUnavailableException('Media unavailable'));
    await expect(f.submit(0)).rejects.toThrow('Media unavailable');
    expect(f.model.create).not.toHaveBeenCalled();
    expect((f.service as any).enqueue).not.toHaveBeenCalled();
  });

  it('retains the original reservation if a failed database write is retried with different audio', async () => {
    const f = submissionFixture();
    f.model.create.mockRejectedValueOnce(new Error('DB unavailable'));
    await expect(f.submit(1)).rejects.toThrow('DB unavailable');
    await expect(f.submit(1, 'different-audio')).rejects.toBeInstanceOf(ConflictException);
    expect(f.recordings.size).toBe(1);
    expect([...f.recordings.values()][0].data).toBe('original-audio');
    expect(f.rows).toHaveLength(0);
  });

  it('separates reservations for different users and sessions', async () => {
    const f = submissionFixture();
    await f.submit(1);
    await f.submit(1, 'other-user-audio', 'user-2');
    f.session._id = new ObjectId();
    await f.submit(1, 'other-session-audio');
    expect(new Set(f.rows.map(row => String(row._id))).size).toBe(3);
    expect(f.recordings.size).toBe(3);
  });

  it('keeps writing tasks and their frozen essays separate without uploading media', async () => {
    const f = submissionFixture();
    for (const taskIndex of [0, 1]) {
      await f.service.submitWritingSubmission('user-1', 'course-1', {
        session_id: String(f.session._id), task_index: taskIndex,
        essay_text: `This is my answer for question ${taskIndex}.`, async_grading: true,
      });
    }
    expect(f.rows.map(row => row.task_key)).toEqual(['writing-1', 'writing-2']);
    expect(f.rows.map(row => row.essay_text)).toEqual([
      'This is my answer for question 0.', 'This is my answer for question 1.',
    ]);
    expect(f.rows.every(row => row.task_snapshot.grading_version === 'writing-v4')).toBe(true);
    expect(f.discovery.callService).not.toHaveBeenCalled();
  });

  it('averages task scores only after all required tasks have grades', () => {
    const f = submissionFixture();
    const graded = [{ skill: 'SPEAKING', final_score: 80 }];
    expect(skillTaskScores(f.session.assessment_snapshot, graded)).toEqual({});
    expect(skillTaskScores(f.session.assessment_snapshot, [
      ...graded, { skill: 'SPEAKING', task_index: 1, final_score: 60 },
    ])).toEqual({ SPEAKING: 70 });
  });
});

describe('course attempt threshold lookup', () => {
  it('uses only matching user/course/module/test snapshots and preserves stored scores and thresholds', async () => {
    const ids = Array.from({ length: 7 }, () => new ObjectId().toHexString());
    const attempts = ids.map((attempt_id, i) => ({ attempt_id, test_type: 'post-mini', score: 55,
      is_passed: false, submitted_at: new Date(), ...(i === 1 ? { passing_score: 65 } : {}) }));
    const source = JSON.parse(JSON.stringify(attempts));
    const chain = (data: any) => ({ lean: () => ({ exec: async () => data }) });
    const sessions = ids.map((_id, i) => ({ _id, course_id: 'course-1', module_id: 'module-1',
      test_type: 'post-mini', passing_score: 70,
      assessment_snapshot: { passing_score: i === 6 ? 101 : 75 },
      ...(i === 2 ? { course_id: 'different-course' } : {}),
      ...(i === 3 ? { module_id: 'different-module' } : {}),
      ...(i === 4 ? { test_type: 'final-test' } : {}),
      ...(i === 5 ? { assessment_snapshot: {} } : {}),
    }));
    const sessionModel: any = { find: jest.fn(() => ({ select: () => chain(sessions) })) };
    const service = new CourseProgressService(
      { find: () => chain([]) } as any,
      { find: () => chain([{ course_id: 'course-1', module_id: 'module-1', attempts }]) } as any,
      {} as any, {} as any, sessionModel, {} as any, {} as any, {} as any,
    );
    const result = await service.getAllUserTestAttempts('user-1');
    expect(sessionModel.find).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', isDeleted: { $ne: true } }));
    const byId = new Map(result.map(row => [row.attempt_id, row]));
    expect(ids.map(id => byId.get(id)?.passing_score)).toEqual([75, 65, undefined, undefined, undefined, 70, undefined]);
    expect(result.every(row => row.score === 55 && row.is_passed === false)).toBe(true);
    expect(JSON.parse(JSON.stringify(attempts))).toEqual(source);
  });
});
