import { WritingSrsService } from './writing-srs.service';

function createHarness() {
  const receipts = new Map<string, any>();
  const schedules = new Map<string, any>();
  const evidences: any[] = [];
  const publishedExercises = [
    {
      _id: '507f1f77bcf86cd799439011',
      title: 'Remote Work Opinion Essay',
      title_vi: 'Bài luận làm việc từ xa',
      exercise_type: 'EXPRESS_OPINION',
      grading_standard: 'PRACTICAL',
      cefr_level: 'B1',
      prompt_text: 'Discuss the advantages and disadvantages of remote work.',
      rubric: {},
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
    },
  ];

  const receiptsCollection = {
    findOne: jest.fn(async (q: any) => receipts.get(q._id) || null),
    insertOne: jest.fn(async (doc: any) => {
      if (receipts.has(doc._id)) {
        const err: any = new Error('dup');
        err.code = 11000;
        throw err;
      }
      receipts.set(doc._id, doc);
    }),
  };

  const schedulesModel: any = {
    findOne: jest.fn((q: any) => ({
      session: () => ({
        lean: async () => {
          if (q._id) {
            return [...schedules.values()].find((r) => String(r._id) === String(q._id)) || null;
          }
          return schedules.get(`${q.user_id}:${q.content_id}`) || null;
        },
      }),
      lean: async () => {
        if (q._id) {
          return [...schedules.values()].find((r) => String(r._id) === String(q._id)) || null;
        }
        return schedules.get(`${q.user_id}:${q.content_id}`) || null;
      },
    })),
    updateOne: jest.fn(async (q: any, update: any) => {
      const key = `${q.user_id}:${q.content_id}`;
      const existing = schedules.get(key);
      const _id = existing?._id || '507f1f77bcf86cd799439022';
      schedules.set(key, { _id, ...update.$set });
    }),
  };

  const evidenceModel: any = {
    findOne: jest.fn((q: any) => ({
      session: () => ({
        lean: async () => evidences.find((e) => e.submission_id === q.submission_id) || null,
      }),
    })),
    create: jest.fn(async (docs: any[]) => {
      evidences.push(...docs);
    }),
    find: jest.fn((q: any) => ({
      sort: () => ({
        limit: () => ({
          lean: async () =>
            evidences.filter(
              (e) =>
                e.user_id === q.user_id &&
                e.observations.some((ob: any) => ob.key === q['observations.key']),
            ),
        }),
      }),
    })),
  };

  const submissionsModel: any = {
    db: {
      collection: jest.fn(() => receiptsCollection),
      transaction: jest.fn(async (fn: (session: any) => Promise<void>) => fn({})),
    },
  };

  const exercisesModel: any = {
    find: jest.fn(() => ({
      sort: () => ({
        limit: () => ({
          lean: async () => publishedExercises,
        }),
      }),
    })),
    findOne: jest.fn(() => ({ lean: async () => null })),
  };

  const contextsService: any = {
    getContextById: jest.fn().mockResolvedValue(null),
  };

  const grammarModel: any = {
    find: jest.fn(() => ({
      select: () => ({
        lean: async () => [{ _id: '507f1f77bcf86cd799439033', code: 'SUBJECT_VERB_AGREEMENT' }],
      }),
    })),
  };

  const service = new WritingSrsService(
    schedulesModel,
    evidenceModel,
    {} as any,
    submissionsModel,
    exercisesModel,
    contextsService,
    grammarModel,
  );

  return { service, schedules, evidences, receipts, exercisesModel };
}

describe('WritingSrsService external Exam & Course ingestion', () => {
  it('ingests Exam Writing errors idempotently and builds detail with TRANSFER candidates and can_rewrite=false', async () => {
    const h = createHarness();
    const attemptId = '507f1f77bcf86cd799439099';
    const payload = {
      event_id: `exam-writing-srs:${attemptId}`,
      user_id: 'learner-1',
      source_type: 'EXAM' as const,
      entries: [
        {
          submission_id: `exam-writing:${attemptId}:q:8`,
          exercise_id: `exam:507f1f77bcf86cd799439088:q:8`,
          exercise_title: 'TOEIC SW Full Test 1 · Câu 8',
          exercise_type: 'EXPRESS_OPINION',
          grading_standard: 'PRACTICAL',
          cefr_level: 'B1',
          context_id: null,
          observed_at: '2026-12-12T10:00:00.000Z',
          ai_evaluation: {
            grammar_errors: [
              {
                category: 'GRAMMAR',
                rule_code: 'SUBJECT_VERB_AGREEMENT',
                original: 'She go to work early',
                corrected: 'She goes to work early',
                explanation: 'Chủ ngữ số ít ngôi thứ ba cần chia động từ thêm -es.',
              },
            ],
            criteria_scores: { task_achievement: 75, coherence: 72, register: 74 },
          },
          source_meta: { exam_id: '507f1f77bcf86cd799439088', attempt_id: attemptId, question_number: 8 },
        },
      ],
    };

    const first = await h.service.ingestExternal(payload);
    expect(first).toEqual({ accepted: true, event_id: payload.event_id, recorded: 1 });

    // Duplicate event_id must be ignored idempotently without incrementing error_count again.
    const second = await h.service.ingestExternal(payload);
    expect(second).toEqual({ accepted: true, event_id: payload.event_id, recorded: 0 });

    const stored = h.schedules.get('learner-1:GRAMMAR:SUBJECT_VERB_AGREEMENT');
    expect(stored).toBeDefined();
    expect(stored.writing.error_count).toBe(1);
    expect(stored.writing.last_error_source_type).toBe('EXAM');
    expect(stored.writing.last_error_source_meta).toEqual({
      exam_id: '507f1f77bcf86cd799439088',
      attempt_id: attemptId,
      question_number: 8,
    });

    const detail = await h.service.detail('learner-1', String(stored._id));
    expect(detail.can_rewrite).toBe(false);
    expect(detail.candidates.length).toBeGreaterThan(0);
    expect(detail.history).toHaveLength(1);
    expect(detail.history[0].source_type).toBe('EXAM');
    expect(h.exercisesModel.findOne).not.toHaveBeenCalled();
  });

  it('ingests Course Test Writing errors and preserves COURSE source metadata', async () => {
    const h = createHarness();
    const subId = '507f1f77bcf86cd799439077';
    const res = await h.service.ingestExternal({
      event_id: `course-writing-srs:${subId}`,
      user_id: 'learner-2',
      source_type: 'COURSE',
      entries: [
        {
          submission_id: `course-writing:${subId}`,
          exercise_id: `course:course-1:session-1`,
          exercise_title: 'Kiểm tra cuối khóa · Reply to customer email',
          exercise_type: 'WRITE_EMAIL',
          grading_standard: 'PRACTICAL',
          cefr_level: 'B1',
          context_id: null,
          observed_at: '2026-12-12T11:00:00.000Z',
          ai_evaluation: {
            grammar_errors: [
              {
                category: 'VOCABULARY',
                target_phrase: 'apologize for',
                original: 'sorry about the delay',
                corrected: 'apologize for the delay',
                explanation: 'Trong email trang trọng nên dùng apologize for.',
              },
            ],
            criteria_scores: { task_achievement: 55, coherence: 70, register: 68 },
            criteria_feedback: {
              task_achievement: { comment: 'Thiếu một ý phản hồi bắt buộc.', evidence: [] },
            },
          },
          source_meta: { course_id: 'course-1', session_id: 'session-1', test_type: 'final-test' },
        },
      ],
    });

    expect(res.accepted).toBe(true);
    expect(res.recorded).toBe(2); // 1 vocabulary + 1 communication (< 60)
    expect(h.evidences).toHaveLength(1);
    expect(h.evidences[0].source_type).toBe('COURSE');
    expect(h.evidences[0].source_meta).toEqual({
      course_id: 'course-1',
      session_id: 'session-1',
      test_type: 'final-test',
    });
  });
});
