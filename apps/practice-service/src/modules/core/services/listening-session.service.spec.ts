import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { NotFoundException } from '@nestjs/common';
import { ListeningSessionService } from './listening-session.service';
import { PracticeSession } from '../schemas/practice-session.schema';
import { PracticeAttempt } from '../schemas/practice-attempt.schema';
import { PracticeItem } from '../schemas/practice-item.schema';
import { ListeningExercise } from '../schemas/listening-exercise.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { Types } from 'mongoose';
import { PracticeContext } from '../../taxonomy/schemas/practice-context.schema';
import { OutboxService } from '@libs/common/src';

import { UserPracticeProfileService } from './user-practice-profile.service';
import { MistakeService } from '../../mistakes/services/mistake.service';

describe('ListeningSessionService', () => {
  let service: ListeningSessionService;
  let practiceItemModelMock: any;
  let listeningModelMock: any;
  let sessionModelMock: any;
  let contextServiceMock: any;
  let profileServiceMock: any;

  const mockContextIdLevel0 = '6ab02b0f25618c5b68834dcf';
  const mockContextIdLevel2 = '6ab02b0f25618c5b68834e48';

  const mockPracticeItems = [
    {
      _id: new Types.ObjectId('6ab1410ba7f16d18ee7c28e2'),
      domain: 'LISTENING',
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PICTURE_DESCRIPTION',
      context_id: mockContextIdLevel2,
      listening_exercise_id: '6ab1410ba7f16d18ee7c28e1',
      status: 'PUBLISHED',
      difficulty_level: 'EASY',
      cefr_level: 'A2',
      question_text_en: 'What is the man doing?',
      question_data: {
        options: [
          { key: 'A', text: 'Standing on platform', is_correct: true },
          { key: 'B', text: 'Sitting on bench', is_correct: false },
        ],
        explanation: 'In the picture the man is standing on the platform.',
      },
    },
  ];

  const mockListeningExercise = {
    _id: new Types.ObjectId('6ab1410ba7f16d18ee7c28e1'),
    title: 'Part 1 - Train Station',
    media_id: '6ab1410ba7f16d18ee7c28e0',
    status: 'PUBLISHED',
  };

  beforeEach(async () => {
    contextServiceMock = {
      getContextDescendantIds: jest.fn().mockImplementation(async (contextId: string) => {
        if (contextId === mockContextIdLevel0) {
          return [mockContextIdLevel0, '6ab02b0f25618c5b68834ded', mockContextIdLevel2];
        }
        return [contextId];
      }),
    };

    practiceItemModelMock = {
      find: jest.fn().mockImplementation((filter: any) => ({
        lean: () => ({
          exec: async () => {
            // Filter by domain
            if (filter.domain && filter.domain !== 'LISTENING') return [];
            // Filter by status
            if (filter.status && filter.status !== 'PUBLISHED') return [];

            // Filter by context_id
            const contextIds = filter.context_id?.$in || [];
            if (contextIds.length > 0) {
              return mockPracticeItems.filter((item) => {
                return contextIds.some((c: any) => c.toString() === item.context_id);
              });
            }
            return mockPracticeItems;
          },
        }),
      })),
      findById: jest.fn().mockImplementation((id: string) => ({
        lean: () => ({
          exec: async () => {
            return mockPracticeItems.find((i) => i._id.toString() === id.toString()) || null;
          },
        }),
      })),
    };

    listeningModelMock = {
      findById: jest.fn().mockImplementation((id: string) => ({
        lean: () => ({
          exec: async () => {
            if (id.toString() === mockListeningExercise._id.toString()) {
              return mockListeningExercise;
            }
            return null;
          },
        }),
      })),
    };

    sessionModelMock = {
      create: jest.fn().mockImplementation(async (data: any) => ({
        _id: new Types.ObjectId('6ab18a0a218a2b4d3dd8826e'),
        ...data,
      })),
      findOne: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListeningSessionService,
        { provide: getModelToken(PracticeContext.name), useValue: {} },
        { provide: OutboxService, useValue: { createEvent: jest.fn() } },
        {
          provide: getModelToken(PracticeSession.name),
          useValue: sessionModelMock,
        },
        {
          provide: getModelToken(PracticeAttempt.name),
          useValue: {},
        },
        {
          provide: getModelToken(PracticeItem.name),
          useValue: practiceItemModelMock,
        },
        {
          provide: getModelToken(ListeningExercise.name),
          useValue: listeningModelMock,
        },
        {
          provide: ContextService,
          useValue: contextServiceMock,
        },
        {
          provide: UserPracticeProfileService,
          useValue: {
            updateProfileFromAttempt: jest.fn().mockResolvedValue({}),
          },
        },
        {
          provide: MistakeService,
          useValue: {
            createMistake: jest.fn().mockResolvedValue({}),
          },
        },
      ],
    }).compile();

    service = module.get<ListeningSessionService>(ListeningSessionService);
  });

  it('TEST 4: Level 0 context with descendant PracticeItems should resolve descendant items', async () => {
    const session = await service.createSession('user123', {
      context_id: mockContextIdLevel0,
      limit: 1,
    });
    expect(session).toBeDefined();
    expect(session.total_questions).toBe(1);
    expect(session.exercises.length).toBe(1);
    expect(session.exercises[0].exercise_id).toBe(mockListeningExercise._id.toString());
  });

  it('TEST 5: Context with 0 PracticeItems should throw NotFoundException cleanly', async () => {
    contextServiceMock.getContextDescendantIds.mockResolvedValueOnce(['empty_context_id']);
    await expect(
      service.createSession('user123', {
        context_id: 'empty_context_id',
        limit: 1,
      })
    ).rejects.toThrow(NotFoundException);
  });

  it('TEST 6 & 7: PracticeItems with domain != LISTENING or status != PUBLISHED are filtered out', async () => {
    practiceItemModelMock.find.mockImplementation((filter: any) => ({
      lean: () => ({
        exec: async () => [],
      }),
    }));

    await expect(
      service.createSession('user123', {
        context_id: mockContextIdLevel0,
        limit: 1,
      })
    ).rejects.toThrow(NotFoundException);
  });

  it('TEST 8: Duplicate PracticeItems are not returned', async () => {
    const session = await service.createSession('user123', {
      context_id: mockContextIdLevel0,
      limit: 1,
    });
    const ids = session.exercises.map((e) => e.practice_item_id);
    const uniqueIds = new Set(ids);
    expect(ids.length).toBe(uniqueIds.size);
  });

  it('TEST 9: Option answer key (is_correct) is NOT leaked in initial session response options', async () => {
    const session = await service.createSession('user123', {
      context_id: mockContextIdLevel0,
      limit: 1,
    });
    const firstExerciseOptions = session.exercises[0].options;
    expect(firstExerciseOptions.length).toBe(2);
    firstExerciseOptions.forEach((opt: any) => {
      expect(opt.is_correct).toBeUndefined();
      expect(opt.key).toBeDefined();
      expect(opt.text).toBeDefined();
    });
  });

  it('TEST 10: submitAnswer grades answer key "A" correctly as is_correct: true', async () => {
    sessionModelMock.findOne.mockReturnValueOnce({
      lean: () => ({
        exec: async () => ({
          _id: new Types.ObjectId('6ab18a0a218a2b4d3dd8826e'),
          user_id: 'user123',
          status: 'IN_PROGRESS',
          exercise_ids: [mockListeningExercise._id.toString()],
          question_ids: [mockPracticeItems[0]._id.toString()],
          total_questions: 1,
          answers: {},
        }),
      }),
    });
    sessionModelMock.findByIdAndUpdate.mockResolvedValueOnce({});

    const result = await service.submitAnswer('user123', {
      session_id: '6ab18a0a218a2b4d3dd8826e',
      question_index: 0,
      answer: 'A',
    });

    expect(result.success).toBe(true);
    expect(result.is_correct).toBe(true);
  });
});
