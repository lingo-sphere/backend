import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ContextService } from './context.service';
import { PracticeContext } from '../schemas/practice-context.schema';
import { GrammarKnowledge } from '../schemas/grammar-knowledge.schema';
import { PhoneticsKnowledge } from '../schemas/phonetics-knowledge.schema';
import { Types } from 'mongoose';

describe('ContextService', () => {
  let service: ContextService;
  let contextModelMock: any;

  const mockContexts = [
    {
      _id: new Types.ObjectId('6ab02b0f25618c5b68834dcf'),
      code: 'TRANSPORTATION',
      name_en: 'Transportation',
      level: 0,
      parent_id: null,
      status: 'ACTIVE',
    },
    {
      _id: new Types.ObjectId('6ab02b0f25618c5b68834ded'),
      code: 'PUBLIC_TRANSIT',
      name_en: 'Public Transit',
      level: 1,
      parent_id: '6ab02b0f25618c5b68834dcf',
      status: 'ACTIVE',
    },
    {
      _id: new Types.ObjectId('6ab02b0f25618c5b68834e48'),
      code: 'TRAIN_STATION',
      name_en: 'Train Station',
      level: 2,
      parent_id: '6ab02b0f25618c5b68834ded',
      status: 'ACTIVE',
    },
    {
      _id: new Types.ObjectId('6ab02b0f25618c5b68834e49'),
      code: 'SUBWAY_STATION',
      name_en: 'Subway Station',
      level: 2,
      parent_id: '6ab02b0f25618c5b68834ded',
      status: 'ACTIVE',
    },
  ];

  beforeEach(async () => {
    contextModelMock = {
      findOne: jest.fn().mockImplementation((filter) => ({
        lean: () => ({
          exec: async () => {
            if (filter.code === 'TRANSPORTATION' || filter.$or?.some((o: any) => o._id?.toString() === '6ab02b0f25618c5b68834dcf' || o.code === 'TRANSPORTATION')) {
              return mockContexts[0];
            }
            if (filter.code === 'PUBLIC_TRANSIT' || filter.$or?.some((o: any) => o._id?.toString() === '6ab02b0f25618c5b68834ded' || o.code === 'PUBLIC_TRANSIT')) {
              return mockContexts[1];
            }
            if (filter.code === 'TRAIN_STATION' || filter.$or?.some((o: any) => o._id?.toString() === '6ab02b0f25618c5b68834e48' || o.code === 'TRAIN_STATION')) {
              return mockContexts[2];
            }
            return null;
          },
        }),
      })),
      find: jest.fn().mockImplementation((filter) => ({
        lean: () => ({
          exec: async () => {
            const parents = filter.$or?.flatMap((o: any) => o.parent_id?.$in || []) || [];
            const results = mockContexts.filter(c => c.parent_id && parents.includes(c.parent_id));
            return results;
          },
        }),
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContextService,
        {
          provide: getModelToken(PracticeContext.name),
          useValue: contextModelMock,
        },
        {
          provide: getModelToken(GrammarKnowledge.name),
          useValue: {},
        },
        {
          provide: getModelToken(PhoneticsKnowledge.name),
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<ContextService>(ContextService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('TEST 1: Level 0 context should resolve all Level 1 and Level 2 descendant IDs', async () => {
    const ids = await service.getContextDescendantIds('6ab02b0f25618c5b68834dcf');
    expect(ids).toContain('6ab02b0f25618c5b68834dcf'); // Root
    expect(ids).toContain('6ab02b0f25618c5b68834ded'); // Level 1 PUBLIC_TRANSIT
    expect(ids).toContain('6ab02b0f25618c5b68834e48'); // Level 2 TRAIN_STATION
    expect(ids).toContain('6ab02b0f25618c5b68834e49'); // Level 2 SUBWAY_STATION
    expect(ids.length).toBe(4);
  });

  it('TEST 2: Level 1 context should resolve itself and its Level 2 children', async () => {
    const ids = await service.getContextDescendantIds('6ab02b0f25618c5b68834ded');
    expect(ids).toContain('6ab02b0f25618c5b68834ded'); // Level 1 PUBLIC_TRANSIT
    expect(ids).toContain('6ab02b0f25618c5b68834e48'); // Level 2 TRAIN_STATION
    expect(ids).toContain('6ab02b0f25618c5b68834e49'); // Level 2 SUBWAY_STATION
    expect(ids.length).toBe(3);
  });

  it('TEST 3: Level 2 leaf context should resolve only itself', async () => {
    const ids = await service.getContextDescendantIds('6ab02b0f25618c5b68834e48');
    expect(ids).toContain('6ab02b0f25618c5b68834e48'); // Level 2 TRAIN_STATION
    expect(ids.length).toBe(1);
  });
});
