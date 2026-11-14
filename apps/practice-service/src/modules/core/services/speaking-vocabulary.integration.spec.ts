import 'reflect-metadata';
import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { SpeakingVocabularyService } from './speaking-vocabulary.service';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysisSchema } from '../schemas/speaking-analysis.schema';
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { UserVocabularyItemSchema } from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
import { VocabularySchema } from '@apps/vocabulary-service/src/schemas/vocabulary.schema';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { FlashcardSchema } from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import { FlashcardDeckSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { FlashcardDeckEnrollmentSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';

jest.setTimeout(120000);
describe('Speaking → dictionary meaning → saved notebook → existing flashcard/SRS', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    writings: any,
    attempts: any,
    analyses: any,
    vocab: any,
    bookmarks: any,
    decks: any,
    cards: any,
    enrollments: any;
  let service: SpeakingVocabularyService,
    saving: UserVocabularyItemService,
    flash: FlashcardService;
  const user = 'learner-one',
    exercise = 'a'.repeat(24),
    lexical = 'b'.repeat(24),
    otherLexical = 'c'.repeat(24);
  const discovery = { callService: jest.fn() };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    writings = db.model('WritingWordSubmission', WritingSubmissionSchema);
    attempts = db.model('SpeakingWordAttempt', SpeakingAttemptSchema);
    analyses = db.model('SpeakingWordAnalysis', SpeakingAnalysisSchema);
    vocab = db.model('SpeakingWordVocabulary', VocabularySchema);
    bookmarks = db.model('SpeakingWordBookmark', UserVocabularyItemSchema);
    decks = db.model('SpeakingWordDeck', FlashcardDeckSchema);
    cards = db.model('SpeakingWordCard', FlashcardSchema);
    enrollments = db.model(
      'SpeakingWordEnrollment',
      FlashcardDeckEnrollmentSchema,
    );
    await Promise.all(
      [writings, attempts, analyses, vocab, bookmarks, decks, cards, enrollments].map(
        (model) => model.init(),
      ),
    );
    saving = new UserVocabularyItemService(bookmarks, vocab);
    flash = new FlashcardService(decks, cards, enrollments);
    service = new SpeakingVocabularyService(
      attempts,
      analyses,
      discovery as any,
      writings,
    );
    discovery.callService.mockImplementation(async (_service, _path, options) =>
      saving.saveFromSpeaking(user, options.body),
    );
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(
      [writings, attempts, analyses, vocab, bookmarks, decks, cards, enrollments].map(
        (model) => model.deleteMany({}),
      ),
    );
    await db.collection('user_vocabulary_progress').deleteMany({});
    discovery.callService.mockClear();
    await vocab.create([
      {
        _id: lexical,
        w: 'bank',
        wl: 'bank',
        m: [
          { d: 'Ngân hàng', p: 'noun' },
          { d: 'Bờ sông', p: 'noun' },
        ],
      },
      {
        _id: otherLexical,
        w: 'think',
        wl: 'think',
        m: [{ d: 'Suy nghĩ', p: 'verb' }],
      },
    ]);
  });
  async function attempt(accuracy = 55) {
    return attempts.create({
      user_id: user,
      exercise_id: exercise,
      task_snapshot: { title: 'Speaking source fixture' },
      transcription: 'I sat by the bank.',
      status: 'COMPLETED',
      completed_at: new Date('2026-11-14T02:30:00Z'),
      dialogue_turns_results: [
        { turn_number: 4, user_transcription: 'I sat by the bank.' },
      ],
      ai_evaluation: {
        learning_issues: [
          {
            kind: 'PRONUNCIATION',
            turn_number: 4,
            original: 'bank',
            accuracy,
            offset_seconds: 1.25,
            duration_seconds: 0.5,
          },
        ],
      },
    });
  }
  const choice = () => ({
    word: 'bank',
    turn_number: 4,
    lexical_item_id: lexical,
    meaning_index: 1,
    confirm_word: false,
  });

  it('resolves source evidence from the owners recorded attempt and rejects foreign/forged sources before saving', async () => {
    const row = await attempt();
    await expect(
      service.source('stranger', String(row._id), choice()),
    ).rejects.toThrow('Không tìm thấy');
    await expect(
      service.save(user, String(row._id), { ...choice(), word: 'invented' }),
    ).rejects.toThrow();
    const source = await service.source(user, String(row._id), choice());
    expect(source).toMatchObject({
      original_word: 'bank',
      accuracy: 55,
      offset_seconds: 1.25,
      turn_number: 4,
      exercise_title: 'Speaking source fixture',
    });
    expect(discovery.callService).not.toHaveBeenCalled();
  });
  it('saves the selected meaning with canonical provenance, deduplicates concurrent clicks and exposes the source in the notebook', async () => {
    const row = await attempt();
    await Promise.all(
      Array.from({ length: 5 }, () =>
        service.save(user, String(row._id), {
          ...choice(),
          source: { accuracy: 100 },
        } as any),
      ),
    );
    expect(await bookmarks.countDocuments()).toBe(1);
    const saved = await bookmarks.findOne().lean();
    expect(saved.meaning_index).toBe(1);
    expect(saved.speaking_sources).toHaveLength(1);
    expect(saved.speaking_sources[0].accuracy).toBe(55);
    const notebook = await saving.getSavedVocabulary(user);
    expect(notebook.items[0]).toMatchObject({
      word: 'bank',
      meaning: 'Bờ sông',
      speaking_sources: [
        expect.objectContaining({
          attempt_id: String(row._id),
          offset_seconds: 1.25,
        }),
      ],
    });
    expect(
      (
        await saving.speakingSavedStatus(user, [
          saved.speaking_sources[0].source_key,
        ])
      )[0],
    ).toMatchObject({ lexical_item_id: lexical, meaning_index: 1 });
    expect(
      await saving.speakingSavedStatus('stranger', [
        saved.speaking_sources[0].source_key,
      ]),
    ).toEqual([]);
  });
  it('requires explicit confirmation for weak STT or a different dictionary word', async () => {
    const row = await attempt(31);
    await expect(service.save(user, String(row._id), choice())).rejects.toThrow(
      'xác nhận',
    );
    expect(await bookmarks.countDocuments()).toBe(0);
    await service.save(user, String(row._id), {
      ...choice(),
      confirm_word: true,
    });
    await expect(
      service.save(user, String(row._id), {
        ...choice(),
        lexical_item_id: otherLexical,
        meaning_index: 0,
      }),
    ).rejects.toThrow('xác nhận');
    await service.save(user, String(row._id), {
      ...choice(),
      lexical_item_id: otherLexical,
      meaning_index: 0,
      confirm_word: true,
    });
    expect(
      (await bookmarks.findOne({ lexical_item_id: otherLexical }).lean())
        .speaking_sources[0],
    ).toMatchObject({
      original_word: 'bank',
      confirmed_word: 'think',
      accuracy: 31,
    });
  });
  it('validates dictionary meaning indices instead of silently saving meaning zero or creating unknown entries', async () => {
    const row = await attempt();
    await expect(
      service.save(user, String(row._id), { ...choice(), meaning_index: 2 }),
    ).rejects.toThrow('Meaning index');
    await expect(
      service.save(user, String(row._id), {
        ...choice(),
        lexical_item_id: 'missing',
      }),
    ).rejects.toThrow('Không tìm thấy');
    expect(await bookmarks.countDocuments()).toBe(0);
    expect(await vocab.countDocuments()).toBe(2);
  });
  it('adds a single word to an owned deck idempotently without resetting existing SRS progress or sharing private audio context', async () => {
    const row = await attempt();
    const state = {
      user_id: user,
      lexical_item_id: lexical,
      meaning_index: 1,
      repetitions: 8,
      interval_days: 30,
      due_at: new Date('2026-12-01T00:00:00Z'),
    };
    await db.collection('user_vocabulary_progress').insertOne(state);
    await service.save(user, String(row._id), choice());
    const deck = await flash.createFlashcardDeck(
      { name: 'Owned fixture', visibility: 'PRIVATE' },
      user,
      'USER',
    );
    const first = await flash.addCardToDeck(
      String(deck._id),
      { lexical_item_id: lexical, meaning_index: 1 },
      user,
      'USER',
    );
    const second = await flash.addCardToDeck(
      String(deck._id),
      { lexical_item_id: lexical, meaning_index: 1 },
      user,
      'USER',
    );
    expect(String(first._id)).toBe(String(second._id));
    expect(await cards.countDocuments()).toBe(1);
    expect(
      await db
        .collection('user_vocabulary_progress')
        .findOne({ user_id: user }),
    ).toMatchObject(state);
    const card = await cards.findOne().lean();
    expect(card).not.toHaveProperty('speaking_sources');
    expect(card).not.toHaveProperty('transcript');
    await expect(
      flash.addCardToDeck(
        String(deck._id),
        { lexical_item_id: lexical, meaning_index: 1 },
        'stranger',
        'USER',
      ),
    ).rejects.toThrow();
  });
  it('supports old analysis word lists but always asks the learner to verify the word', async () => {
    const row = await attempt();
    await attempts.updateOne({ _id: row._id }, { $set: { ai_evaluation: {} } });
    await analyses.create({
      attempt_id: row._id,
      user_id: user,
      exercise_id: exercise,
      exercise_type: 'ANSWER_QUESTION',
      transcript_clean: 'I sat by the bank.',
      pronunciation_analysis: { mispronounced_words: ['bank'] },
    });
    expect(
      await service.source(user, String(row._id), {
        word: 'bank',
        turn_number: 0,
      }),
    ).toMatchObject({
      requires_confirmation: true,
      accuracy: null,
      offset_seconds: null,
    });
  });
  async function writing() {
    const id = new Types.ObjectId();
    await writings.collection.insertOne({ _id: id, user_id: user, exercise_id: exercise, status: 'COMPLETED', content: 'I sat by the banck.',
      submitted_at: new Date('2026-11-14T01:02:03Z'), writing_source: { title: 'A walk' },
      ai_evaluation: { grammar_errors: [{ category: 'SPELLING', original: 'banck', corrected: 'bank', target_phrase: 'bank', explanation: 'Spelling' }] } });
    return String(id);
  }
  it('Writing: saves the corrected dictionary meaning with canonical Writing source and private dated context', async () => {
    const id = await writing(), dto = { ...choice(), turn_number: 0 };
    const source = await service.source(user, id, dto, 'WRITING');
    expect(source).toMatchObject({ source_kind: 'WRITING', original_word: 'bank', source_key: `writing:${id}:0:bank`, accuracy: null, requires_confirmation: false, transcript: 'banck → bank', recorded_at: '2026-11-14T01:02:03.000Z' });
    await Promise.all([1,2,3].map(() => service.save(user, id, dto, 'WRITING')));
    expect(await bookmarks.countDocuments()).toBe(1);
    const saved = await bookmarks.findOne().lean();
    expect(saved.speaking_sources).toHaveLength(1); expect(saved.speaking_sources[0].source_kind).toBe('WRITING');
    expect((await saving.speakingSavedStatus(user, [source.source_key]))[0]).toMatchObject({ word: 'bank', meaning_index: 1 });
    expect(await saving.speakingSavedStatus('stranger', [source.source_key])).toEqual([]);
    expect((await saving.getSavedVocabulary(user)).items[0].speaking_sources[0].source_kind).toBe('WRITING');
    expect(await db.collection('user_vocabulary_progress').countDocuments()).toBe(0);
  });
  it('Writing: rejects foreign submissions, invented words, misspelled learning targets and wrong error indices', async () => {
    const id = await writing(), dto = { ...choice(), turn_number: 0 };
    await expect(service.source('stranger', id, dto, 'WRITING')).rejects.toMatchObject({ status: 404 });
    for (const overrides of [{ word: 'invented' }, { word: 'banck' }, { turn_number: 1 }])
      await expect(service.save(user, id, { ...dto, ...overrides }, 'WRITING')).rejects.toMatchObject({ status: 404 });
    expect(await bookmarks.countDocuments()).toBe(0);
  });
  it('Writing: revalidates content on save and refuses non-dictionary meanings', async () => {
    const id = await writing(), dto = { ...choice(), turn_number: 0 };
    await expect(service.save(user, id, { ...dto, meaning_index: 99 }, 'WRITING')).rejects.toThrow();
    await writings.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { content: 'No error here.' } });
    await expect(service.save(user, id, dto, 'WRITING')).rejects.toMatchObject({ status: 404 });
    expect(await bookmarks.countDocuments()).toBe(0);
  });

});
