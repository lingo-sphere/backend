import { BadRequestException } from '@nestjs/common';
import { SpeakingPracticeService } from './speaking-practice.service';

describe('SpeakingPracticeService external Speaking SRS integration', () => {
  const userId = '507f1f77bcf86cd799439011';
  const practiceExerciseId = '507f1f77bcf86cd799439022';
  const examAttemptId = '507f1f77bcf86cd799439033';
  const courseSubmissionId = '507f1f77bcf86cd799439044';

  function createHarness() {
    const receiptsStore = new Map<string, any>();
    const externalMistakesStore: any[] = [];
    const srsStore: any[] = [];
    const speakingModelFindCalls: any[] = [];

    const publishedExercises = [
      {
        _id: practiceExerciseId,
        title: 'Describe a busy street',
        exercise_type: 'DESCRIBE_PICTURE',
        difficulty_level: 'MEDIUM',
        cefr_level: 'B1',
        prompt_text_en: 'Describe what you see in the picture.',
        status: 'PUBLISHED',
      },
    ];

    const speakingModel: any = {
      findOne: jest.fn((query: any) => ({
        select: jest.fn(() => ({
          lean: jest.fn(async () => {
            if (query.exercise_type) {
              return (
                publishedExercises.find(
                  (e) => e.exercise_type === query.exercise_type,
                ) || null
              );
            }
            return publishedExercises[0] || null;
          }),
        })),
      })),
      find: jest.fn((query: any) => {
        speakingModelFindCalls.push(query);
        const ids: string[] = query?._id?.$in || [];
        return {
          lean: jest.fn(async () =>
            publishedExercises.filter((e) => ids.includes(String(e._id))),
          ),
        };
      }),
    };

    const receiptsCollection = {
      findOne: jest.fn(async (q: any) => receiptsStore.get(q._id) || null),
      insertOne: jest.fn(async (doc: any) => {
        if (receiptsStore.has(doc._id)) {
          const err: any = new Error('duplicate key');
          err.code = 11000;
          throw err;
        }
        receiptsStore.set(doc._id, doc);
        return { insertedId: doc._id };
      }),
    };

    const externalMistakesCollection = {
      findOne: jest.fn(async (q: any) =>
        externalMistakesStore.find(
          (doc) =>
            doc.user_id === q.user_id && doc.submission_id === q.submission_id,
        ) || null,
      ),
      insertOne: jest.fn(async (doc: any) => {
        externalMistakesStore.push(doc);
        return { insertedId: doc.submission_id };
      }),
      find: jest.fn((q: any) => ({
        sort: jest.fn(() => ({
          limit: jest.fn(() => ({
            toArray: jest.fn(async () =>
              externalMistakesStore
                .filter((doc) => doc.user_id === q.user_id)
                .sort(
                  (a, b) =>
                    new Date(b.observed_at).getTime() -
                    new Date(a.observed_at).getTime(),
                ),
            ),
          })),
        })),
      })),
    };

    const speakingAttemptModel: any = {
      db: {
        collection: jest.fn((name: string) => {
          if (name === 'speaking_srs_external_receipts') return receiptsCollection;
          if (name === 'external_speaking_mistakes') return externalMistakesCollection;
          throw new Error(`Unexpected collection ${name}`);
        }),
      },
      find: jest.fn(() => ({
        sort: jest.fn(() => ({
          limit: jest.fn(() => ({
            lean: jest.fn(async () => []),
          })),
        })),
      })),
    };

    const speakingAnalysisModel: any = {
      find: jest.fn(() => ({
        sort: jest.fn(() => ({
          limit: jest.fn(() => ({
            lean: jest.fn(async () => []),
          })),
        })),
      })),
    };

    const srsService: any = {
      recordSpeakingReview: jest.fn(
        async (
          uid: string,
          exerciseId: string,
          score: number,
          contextId?: string,
          classificationSnapshot?: any,
        ) => {
          const existing = srsStore.find(
            (item) => item.user_id === uid && item.content_id === exerciseId,
          );
          const now = new Date(Date.now() - 1000);
          if (existing) {
            existing.classification_snapshot = classificationSnapshot;
            existing.due_at = now;
            existing.last_score = score;
            return existing;
          }
          const created = {
            _id: `srs-${srsStore.length + 1}`,
            user_id: uid,
            content_type: 'SPEAKING',
            content_id: exerciseId,
            context_id: contextId,
            due_at: now,
            due_type: 'REVIEW',
            interval_days: 1,
            repetitions: score >= 60 ? 1 : 0,
            status: 'PENDING',
            classification_snapshot: classificationSnapshot,
          };
          srsStore.push(created);
          return created;
        },
      ),
      getSpeakingSrsItems: jest.fn(async (uid: string) =>
        srsStore.filter((item) => item.user_id === uid),
      ),
    };

    const speakingProfileService: any = {
      getProfileByUserId: jest.fn(async () => null),
    };

    const service = new SpeakingPracticeService(
      speakingModel,
      speakingAttemptModel,
      speakingAnalysisModel,
      {} as any,
      {} as any,
      speakingProfileService,
      { get: jest.fn() } as any,
      {} as any,
      {} as any,
      srsService,
      {} as any,
      {} as any,
    );

    return {
      service,
      srsService,
      srsStore,
      speakingModelFindCalls,
      externalMistakesStore,
    };
  }

  it('rejects malformed external speaking SRS payloads', async () => {
    const { service } = createHarness();
    await expect(
      service.ingestExternalSpeakingSrs({
        event_id: 'bad-id',
        user_id: userId,
        source_type: 'EXAM',
        entries: [],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('ingests Exam Speaking idempotently and caps SRS score when issues exist', async () => {
    const { service, srsService } = createHarness();
    const payload = {
      event_id: `exam-speaking-srs:${examAttemptId}`,
      user_id: userId,
      source_type: 'EXAM' as const,
      entries: [
        {
          submission_id: `exam-speaking:${examAttemptId}:q:3`,
          exercise_id: `exam-speaking:exam123:q:3`,
          exercise_title: 'TOEIC Full Test 1 · Câu 3',
          exercise_type: 'DESCRIBE_PICTURE',
          cefr_level: 'B1',
          prompt_text_en: 'Describe the picture in as much detail as you can.',
          overall_score: 72,
          pronunciation_score: 65,
          learning_issues: [
            {
              kind: 'PRONUNCIATION',
              category: 'WORD_STRESS',
              original: 'schedule',
              corrected: '/ˈskedʒuːl/',
              explanation: 'Nhấn sai trọng âm',
              practice: 'Repeat schedule three times.',
              source: 'AZURE_SPEECH',
              turn_number: 0,
            },
          ],
          mispronounced_words: [
            {
              word: 'schedule',
              phonetic_expected: '/ˈskedʒuːl/',
              phonetic_actual: '/ˈʃedjuːl/',
            },
          ],
          grammar_errors: [
            {
              error_category: 'TENSE',
              original_phrase: 'He go to work yesterday',
              corrected_phrase: 'He went to work yesterday',
              rule_violated_vi: 'Dùng thì quá khứ đơn với yesterday',
            },
          ],
          source_meta: {
            exam_id: 'exam123',
            attempt_id: examAttemptId,
            question_number: 3,
          },
        },
      ],
    };

    const first = await service.ingestExternalSpeakingSrs(payload);
    expect(first).toEqual({
      accepted: true,
      event_id: payload.event_id,
      recorded: 1,
    });
    expect(srsService.recordSpeakingReview).toHaveBeenCalledTimes(1);
    expect(srsService.recordSpeakingReview.mock.calls[0][2]).toBe(59);
    expect(srsService.recordSpeakingReview.mock.calls[0][4]).toMatchObject({
      source_type: 'EXAM',
      recommended_exercise_id: practiceExerciseId,
      actual_overall_score: 72,
    });

    const second = await service.ingestExternalSpeakingSrs(payload);
    expect(second).toEqual({
      accepted: true,
      event_id: payload.event_id,
      recorded: 0,
    });
    expect(srsService.recordSpeakingReview).toHaveBeenCalledTimes(1);
  });

  it('merges Exam and Course Speaking items into getSpeakingMistakesAndRemedials without passing non-ObjectIds to speakingModel.find', async () => {
    const { service, srsStore, speakingModelFindCalls } = createHarness();

    // Seed one Practice SRS item alongside Exam & Course items
    srsStore.push({
      _id: 'srs-practice',
      user_id: userId,
      content_type: 'SPEAKING',
      content_id: practiceExerciseId,
      due_at: new Date(Date.now() - 1000),
      due_type: 'REVIEW',
      interval_days: 1,
      repetitions: 1,
      status: 'PENDING',
    });

    await service.ingestExternalSpeakingSrs({
      event_id: `exam-speaking-srs:${examAttemptId}`,
      user_id: userId,
      source_type: 'EXAM',
      entries: [
        {
          submission_id: `exam-speaking:${examAttemptId}:q:3`,
          exercise_id: `exam-speaking:exam123:q:3`,
          exercise_title: 'TOEIC Test · Câu 3',
          exercise_type: 'DESCRIBE_PICTURE',
          overall_score: 64,
          pronunciation_score: 60,
          mispronounced_words: ['comfortable'],
          grammar_errors: [
            {
              error_category: 'SUBJECT_VERB',
              original_phrase: 'People is walking',
              corrected_phrase: 'People are walking',
              rule_violated_vi: 'People là danh từ số nhiều',
            },
          ],
          learning_issues: [
            {
              kind: 'GRAMMAR',
              category: 'SUBJECT_VERB',
              original: 'People is walking',
              corrected: 'People are walking',
              explanation: 'Chia động từ số nhiều',
              practice: 'Say: People are walking.',
              source: 'AI_LANGUAGE',
              turn_number: 0,
            },
          ],
          source_meta: {
            exam_id: 'exam123',
            attempt_id: examAttemptId,
            question_number: 3,
          },
        },
      ],
    });

    await service.ingestExternalSpeakingSrs({
      event_id: `course-speaking-srs:${courseSubmissionId}`,
      user_id: userId,
      source_type: 'COURSE',
      entries: [
        {
          submission_id: `course-speaking:${courseSubmissionId}`,
          exercise_id: `course-speaking:course999:session888`,
          exercise_title: 'Kiểm tra sau chương · Office Talk',
          exercise_type: 'ANSWER_QUESTION',
          overall_score: 58,
          pronunciation_score: 55,
          mispronounced_words: [{ word: 'colleague', phonetic_expected: '/ˈkɒliːɡ/' }],
          source_meta: {
            course_id: 'course999',
            session_id: 'session888',
            test_type: 'chapter-test',
          },
        },
      ],
    });

    const result = await service.getSpeakingMistakesAndRemedials(userId);

    // Must filter speakingModel.find to valid 24-hex ObjectIds only
    expect(speakingModelFindCalls).toHaveLength(1);
    expect(speakingModelFindCalls[0]).toEqual({
      _id: { $in: [practiceExerciseId] },
    });

    // All 3 sources (PRACTICE, EXAM, COURSE) should appear in scheduled & due exercises
    expect(result.all_scheduled_exercises).toHaveLength(3);
    expect(result.due_exercises).toHaveLength(3);
    const bySource = new Map(
      result.all_scheduled_exercises.map((item) => [item.source_type, item]),
    );
    expect(bySource.get('PRACTICE')?.exercise_id).toBe(practiceExerciseId);
    expect(bySource.get('EXAM')).toMatchObject({
      title: 'TOEIC Test · Câu 3',
      recommended_exercise_id: practiceExerciseId,
      source_meta: { exam_id: 'exam123', attempt_id: examAttemptId, question_number: 3 },
    });
    expect(bySource.get('COURSE')).toMatchObject({
      title: 'Kiểm tra sau chương · Office Talk',
      recommended_exercise_id: practiceExerciseId,
      source_meta: { course_id: 'course999', session_id: 'session888', test_type: 'chapter-test' },
    });

    // Mistakes & issues merged with source metadata and no fake Practice attempt_id
    expect(result.mispronounced_words.map((w) => w.word).sort()).toEqual([
      'colleague',
      'comfortable',
    ]);
    expect(result.mispronounced_words.every((w) => w.last_attempt_id === undefined)).toBe(true);
    expect(result.grammar_errors).toHaveLength(1);
    expect(result.grammar_errors[0]).toMatchObject({
      source_type: 'EXAM',
      attempt_id: undefined,
      recommended_exercise_id: practiceExerciseId,
    });
    expect(result.learning_issues).toHaveLength(1);
    expect(result.learning_issues[0]).toMatchObject({
      source_type: 'EXAM',
      attempt_id: undefined,
      recommended_exercise_id: practiceExerciseId,
    });
  });
});
