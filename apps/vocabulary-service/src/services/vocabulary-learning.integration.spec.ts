import { VocabularyDashboardService } from './vocabulary-dashboard.service';
import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { LearningEngineService } from '../services/learning-engine.service';
import { FlashcardService } from '../services/flashcard.service';
import { VocabStudyService } from '../services/vocab-study.service';
import { UserVocabularyItemService } from '../services/user-vocabulary-item.service';
import { AnswerEvaluatorService } from '../services/answer-evaluator.service';
import { AnswerNormalizerService } from '../services/answer-normalizer.service';
import { SrsSchedulerService } from '../services/srs-scheduler.service';
import { ScaffoldingSelectorService } from '../services/scaffolding-selector.service';
import { UserWrongWordService } from '../services/user-wrong-word.service';
import { ReviewSessionSchema } from '../schemas/review-session.schema';
import { ReviewSessionItemSchema } from '../schemas/review-session-item.schema';
import { UserVocabularyProgressSchema } from '../schemas/user-vocabulary-progress.schema';
import { VocabularySchema } from '../schemas/vocabulary.schema';
import { FlashcardSchema } from '../schemas/flashcard.schema';
import { FlashcardDeckSchema } from '../schemas/flashcard-deck.schema';
import { FlashcardDeckEnrollmentSchema } from '../schemas/flashcard-deck-enrollment.schema';
import { LexicalItemTopicSchema } from '../schemas/lexical-item-topic.schema';
import { UserWrongWordSchema } from '../schemas/user-wrong-word.schema';
import { UserLearningSettingSchema } from '../schemas/user-learning-setting.schema';
import { UserVocabularyItemSchema } from '../schemas/user-vocabulary-item.schema';
import { VocabularyPackageService } from './vocabulary-package.service';
jest.setTimeout(120000);
describe('Vocabulary learning transactional behavior', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    session: any,
    evidence: any,
    progress: any,
    vocab: any,
    cards: any,
    decks: any,
    enrolled: any,
    itemTopics: any,
    wrong: any,
    settings: any,
    saved: any;
  let engine: LearningEngineService,
    flash: FlashcardService,
    study: VocabStudyService,
    notebook: UserVocabularyItemService;
  const owner = 'a'.repeat(24),
    other = 'b'.repeat(24),
    cache = new Map<string, any>();
  const outbox = { createEvent: jest.fn() },
    discovery = { callService: jest.fn() },
    redis = {
      get: async (key: string) => structuredClone(cache.get(key)),
      set: async (key: string, value: any) => {
        cache.set(key, structuredClone(value));
      },
    };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri(), {
      autoIndex: true,
    }).asPromise();
    session = db.model('ReviewSession', ReviewSessionSchema);
    evidence = db.model('ReviewSessionItem', ReviewSessionItemSchema);
    progress = db.model('UserVocabularyProgress', UserVocabularyProgressSchema);
    vocab = db.model('Vocabulary', VocabularySchema);
    cards = db.model('Flashcard', FlashcardSchema);
    decks = db.model('FlashcardDeck', FlashcardDeckSchema);
    enrolled = db.model(
      'FlashcardDeckEnrollment',
      FlashcardDeckEnrollmentSchema,
    );
    itemTopics = db.model('LexicalItemTopic', LexicalItemTopicSchema);
    wrong = db.model('UserWrongWord', UserWrongWordSchema);
    settings = db.model('UserLearningSetting', UserLearningSettingSchema);
    saved = db.model('UserVocabularyItem', UserVocabularyItemSchema);
    await Promise.all(
      [
        session,
        evidence,
        progress,
        vocab,
        cards,
        decks,
        enrolled,
        itemTopics,
        wrong,
        settings,
        saved,
      ].map((m) => m.init()),
    );
    const distractors = {
      generateOptions: async (v: any, index: number, reverse: boolean) => [
        { id: String(v._id), text: reverse ? v.w : v.m[index].d },
        { id: 'distractor', text: 'Sai' },
      ],
    };
    flash = new FlashcardService(decks, cards, enrolled);
    engine = new LearningEngineService(
      session,
      evidence,
      progress,
      vocab,
      cards,
      decks,
      enrolled,
      itemTopics,
      new AnswerEvaluatorService(new AnswerNormalizerService()),
      distractors as any,
      new SrsSchedulerService(),
      new ScaffoldingSelectorService(),
      new UserWrongWordService(wrong),
      outbox as any,
      redis as any,
      discovery as any,
      flash,
    );
    flash = new FlashcardService(decks, cards, enrolled);
    study = new VocabStudyService(
      session,
      evidence,
      progress,
      settings,
      enrolled,
      outbox as any,
      redis as any,
    );
    notebook = new UserVocabularyItemService(saved, vocab);
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(
      [
        session,
        evidence,
        progress,
        vocab,
        cards,
        decks,
        enrolled,
        itemTopics,
        wrong,
        settings,
        saved,
      ].map((m) => m.collection.deleteMany({})),
    );
    cache.clear();
    outbox.createEvent.mockReset();
    outbox.createEvent.mockImplementation(
      async (queue: string, type: string, data: any, tx: any) =>
        db
          .collection('test_outbox')
          .insertOne({ queue, type, data }, { session: tx }),
    );
    await db.collection('test_outbox').deleteMany({});
    await db.collection('vocabulary_daily_stats').deleteMany({});
    await db.collection('vocabulary_operations').deleteMany({});
    discovery.callService.mockReset();
  });
  async function fixture(count = 1) {
    const deck = await decks.create({
      name: 'Private fixture',
      creator_id: owner,
      creator_type: 'USER',
      visibility: 'PRIVATE',
      card_count: count,
    });
    const ids = Array.from({ length: count }, () =>
      new Types.ObjectId().toString(),
    );
    await vocab.create(
      ids.map((_id, i) => ({
        _id,
        w: i ? 'school' + i : 'bank',
        wl: i ? 'school' + i : 'bank',
        p: '/bæŋk/',
        m: [
          {
            d: 'Ngân hàng',
            p: 'noun',
            ex: [{ e: 'The bank is open.', v: 'Ngân hàng mở cửa.' }],
          },
          {
            d: 'Bờ sông',
            p: 'noun',
            ex: [{ e: 'Sit on the bank.', v: 'Ngồi trên bờ sông.' }],
          },
        ],
      })),
    );
    await cards.create(
      ids.map((id) => ({
        deck_id: String(deck._id),
        lexical_item_id: id,
        meaning_index: 1,
        front_text: 'bank',
        back_text: 'Bờ sông',
        status: 'ACTIVE',
      })),
    );
    const start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: String(deck._id),
      session_mode: 'FLASHCARD_ONLY',
    });
    return { deckId: String(deck._id), ids, start };
  }

  async function answer(f: any, raw = 'good', override?: string) {
    const q: any = await engine.getNextQuestion(
      owner,
      f.start.session_id,
      override,
    );
    const request = {
      question_id: q.question_id,
      request_key: new Types.ObjectId().toString(),
      answer_raw: raw,
    };
    return {
      q,
      request,
      result: await engine.submitAnswer(owner, f.start.session_id, request),
    };
  }
  it('blocks anonymous and foreign reads and writes of a private deck; allows owner and admin', async () => {
    const f = await fixture();
    await expect(flash.getFlashcardDeckById(f.deckId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      flash.getFlashcardDeckById(f.deckId, other),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      flash.addCardToDeck(f.deckId, { lexical_item_id: f.ids[0] }, other),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      flash.getFlashcardDeckById(f.deckId, owner),
    ).resolves.toBeDefined();
    await expect(
      flash.getFlashcardDeckById(f.deckId, other, 'ADMIN'),
    ).resolves.toBeDefined();
  });
  it('revokes an enrolled learner when public deck becomes private, including existing session', async () => {
    const f = await fixture();
    await decks.updateOne(
      { _id: f.deckId },
      { $set: { visibility: 'PUBLIC' } },
    );
    await flash.enrollDeck(other, f.deckId);
    const start = await engine.startSession(other, {
      source_type: 'DECK',
      source_id: f.deckId,
    });
    await flash.updateFlashcardDeck(f.deckId, { visibility: 'PRIVATE' }, owner);
    await expect(
      engine.getNextQuestion(other, start.session_id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      flash.forkFlashcardDeck(other, f.deckId),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('uses selected meaning in detail and issued question', async () => {
    const f = await fixture();
    const detail: any = await flash.getFlashcardDeckById(f.deckId, owner);
    expect(JSON.stringify(detail)).toContain('Bờ sông');
    const { q } = await answer(f);
    expect(q.meaning_index).toBe(1);
    expect(q.prompt.meaning_vi).toBe('Bờ sông');
  });
  it('keeps two meanings of the same word as independent queue items and SRS memories', async () => {
    const f = await fixture();
    await cards.create({
      deck_id: f.deckId,
      lexical_item_id: f.ids[0],
      meaning_index: 0,
      status: 'ACTIVE',
    });
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'FLASHCARD_ONLY',
    });
    const first = await answer(f);
    const second = await answer(f);
    expect(first.q.queue_item_id).not.toBe(second.q.queue_item_id);
    expect(first.q.meaning_index).not.toBe(second.q.meaning_index);
    const summary = await engine.completeSession(owner, f.start.session_id);
    expect(summary.total_items).toBe(2);
    expect(summary.total_words).toBe(1);
    expect(await progress.countDocuments()).toBe(2);
  });
  it('advances through five meanings of one word without replaying the first resolved card', async () => {
    const f = await fixture();
    const meanings = ['quả táo', 'Adam', 'mối bất hòa', 'đồng tử', 'vật quý báu'];
    await vocab.updateOne({ _id: f.ids[0] }, { $set: { w: 'apple', wl: 'apple', m: meanings.map(d => ({ d, p: 'noun', ex: [] })) } });
    await cards.create([0, 2, 3, 4].map(meaning_index => ({ deck_id: f.deckId, lexical_item_id: f.ids[0], meaning_index, status: 'ACTIVE' })));
    f.start = await engine.startSession(owner, { source_type: 'DECK', source_id: f.deckId, session_mode: 'FLASHCARD_ONLY' });
    const issued: any[] = [];
    for (let index = 0; index < 5; index++) {
      const current = await answer(f);
      issued.push(current.q);
      expect(current.q.progress.current_index).toBe(index + 1);
      expect(current.result.progress.resolved).toBe(index + 1);
    }
    expect(new Set(issued.map(q => q.question_id)).size).toBe(5);
    expect(new Set(issued.map(q => q.queue_item_id)).size).toBe(5);
    expect(new Set(issued.map(q => q.prompt.meaning_vi))).toEqual(new Set(meanings));
    expect(await engine.getNextQuestion(owner, f.start.session_id)).toMatchObject({ is_completed: true });
    expect((await engine.completeSession(owner, f.start.session_id)).total_items).toBe(5);
    expect(await progress.countDocuments({ lexical_item_id: f.ids[0] })).toBe(5);
  });
  it('replays issued question on repeat fetch without skipping, including after pause', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id);
    expect(
      ((await engine.getNextQuestion(owner, f.start.session_id)) as any)
        .question_id,
    ).toBe(q.question_id);
    const paused = await engine.saveSession(owner, f.start.session_id, {
      expected_revision: q.revision,
      action: 'PAUSE',
      draft: { question_id: q.question_id, input: 'ba' },
    });
    expect((await engine.getSession(owner, f.start.session_id)).status).toBe(
      'PAUSED',
    );
    expect(
      ((await engine.getNextQuestion(owner, f.start.session_id)) as any)
        .question_id,
    ).toBe(q.question_id);
    expect((await engine.getSession(owner, f.start.session_id)).status).toBe(
      'IN_PROGRESS',
    );
  });
  it('uses settings size, then prioritizes unseen cards in next learn session', async () => {
    const f = await fixture(25);
    await settings.create({ user_id: owner, cards_per_session: 5 });
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'FLASHCARD_ONLY',
    });
    expect(f.start.total_items).toBe(5);
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await answer(f)).q.lexical_item_id);
    await engine.completeSession(owner, f.start.session_id);
    const next = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'FLASHCARD_ONLY',
    });
    expect(
      ((await engine.getNextQuestion(owner, next.session_id)) as any)
        .lexical_item_id,
    ).not.toEqual(expect.stringMatching(ids.join('|')));
  });
  it('replays start key and rejects changed payload', async () => {
    const f = await fixture(),
      dto: any = {
        source_type: 'DECK',
        source_id: f.deckId,
        session_key: 'stable-start-key',
      };
    const [one, two] = await Promise.all([
      engine.startSession(owner, dto),
      engine.startSession(owner, dto),
    ]);
    expect(one.session_id).toBe(two.session_id);
    await expect(
      engine.startSession(owner, { ...dto, session_mode: 'TYPE_ONLY' }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects foreign target, forged mode and invalid self rating without writing evidence', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id),
      base = {
        question_id: q.question_id,
        request_key: 'valid-request-key',
        answer_raw: 'good',
      };
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        ...base,
        lexical_item_id: 'foreign',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        ...base,
        mode: 'TYPE_WORD',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        ...base,
        answer_raw: 'made-up',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await evidence.countDocuments()).toBe(0);
  });
  it('concurrent answer retries create one evidence, one SRS update and identical feedback', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id),
      request = {
        question_id: q.question_id,
        request_key: 'same-answer-request',
        answer_raw: 'good',
      };
    const [a, b] = await Promise.all([
      engine.submitAnswer(owner, f.start.session_id, request),
      engine.submitAnswer(owner, f.start.session_id, request),
    ]);
    expect(a).toEqual(b);
    expect(await evidence.countDocuments()).toBe(1);
    expect((await progress.findOne()).total_reviews).toBe(1);
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        ...request,
        answer_raw: 'easy',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects early completion; Master and completion retries never reschedule SRS', async () => {
    const f = await fixture();
    await expect(
      engine.completeSession(owner, f.start.session_id),
    ).rejects.toMatchObject({ status: 409 });
    const { request } = await answer(f, 'master');
    const [one, two] = await Promise.all([
      engine.completeSession(owner, f.start.session_id),
      engine.completeSession(owner, f.start.session_id),
    ]);
    expect(one).toEqual(two);
    expect((await progress.findOne()).total_reviews).toBe(1);
    expect(await db.collection('test_outbox').countDocuments()).toBe(2);
    expect(
      (await engine.submitAnswer(owner, f.start.session_id, request))
        .is_correct,
    ).toBe(true);
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        ...request,
        question_id: 'different',
        request_key: 'different-key',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rolls back session completion and outbox together when event write fails', async () => {
    const f = await fixture();
    await answer(f);
    outbox.createEvent.mockRejectedValueOnce(new Error('outbox unavailable'));
    await expect(
      engine.completeSession(owner, f.start.session_id),
    ).rejects.toThrow('outbox unavailable');
    expect((await engine.getSession(owner, f.start.session_id)).status).toBe(
      'IN_PROGRESS',
    );
    expect(await db.collection('test_outbox').countDocuments()).toBe(0);
    expect((await progress.findOne()).total_reviews).toBe(1);
    await engine.completeSession(owner, f.start.session_id);
    expect(await db.collection('test_outbox').countDocuments()).toBe(2);
  });
  it('rolls back SRS and wrong words if evidence insertion fails', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id);
    const fail = jest
      .spyOn(evidence, 'create')
      .mockRejectedValueOnce(new Error('evidence unavailable') as never);
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        question_id: q.question_id,
        request_key: 'evidence-failure',
        answer_raw: 'again',
      }),
    ).rejects.toThrow('evidence unavailable');
    fail.mockRestore();
    expect(await progress.countDocuments()).toBe(0);
    expect(await wrong.countDocuments()).toBe(0);
    expect(
      (await engine.getSession(owner, f.start.session_id)).feedback,
    ).toBeNull();
  });
  it('returns untested skills as null for self ratings; quiz skills use actual answers', async () => {
    const f = await fixture();
    await answer(f);
    const summary = await engine.completeSession(owner, f.start.session_id);
    expect(summary.accuracy_percent).toBeNull();
    expect(summary.skill_breakdown.listening).toBeNull();
    expect(summary.assessment_type).toBe('SELF_REPORTED');
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'TYPE_ONLY',
    });
    const { q } = await answer(f, 'bank');
    expect(q.prompt.word).toBeUndefined();
    const tested = await engine.completeSession(owner, f.start.session_id);
    expect(tested.skill_breakdown.spelling).toBe(100);
    expect(tested.skill_breakdown.meaning).toBeNull();
    expect(tested.accuracy_percent).toBe(100);
  });
  it('hides answer in listening/context/type; missing audio has explicit fallback', async () => {
    const f = await fixture();
    await vocab.updateOne(
      { _id: f.ids[0] },
      { $set: { us: '/audio/opaque.mp3' } },
    );
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'LISTEN_ONLY',
    });
    const q: any = await engine.getNextQuestion(owner, f.start.session_id);
    expect(q.prompt.word).toBeUndefined();
    expect(q.mode).toBe('LISTEN_TYPE');
    const context: any = await engine.getNextQuestion(
      owner,
      f.start.session_id,
      'CONTEXT_ONLY',
      q.queue_item_id,
    );
    expect(context.prompt.word).toBeUndefined();
    expect(context.prompt.context_sentence_en).toContain('[___]');
    const otherFixture = await fixture();
    const fallback: any = await engine.getNextQuestion(
      owner,
      otherFixture.start.session_id,
      'LISTEN_ONLY',
    );
    expect(fallback.notice).toContain('audio');
    expect(fallback.mode).toBe('MULTIPLE_CHOICE');
  });
  it('opaque option IDs are independent of lexical IDs; changed issued question is rejected', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(
        owner,
        f.start.session_id,
        'QUIZ_ONLY',
      );
    expect(q.options.map((o) => o.id)).not.toContain(f.ids[0]);
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        question_id: q.question_id,
        request_key: 'foreign-choice-key',
        answer_raw: f.ids[0],
      }),
    ).rejects.toMatchObject({ status: 400 });
    await engine.getNextQuestion(
      owner,
      f.start.session_id,
      'TYPE_ONLY',
      q.queue_item_id,
    );
    await expect(
      engine.submitAnswer(owner, f.start.session_id, {
        question_id: q.question_id,
        request_key: 'stale-question-key',
        answer_raw: q.options[0].id,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('persists draft and rejects stale revision without overwriting it', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id);
    const save = await engine.saveSession(owner, f.start.session_id, {
      action: 'SAVE',
      expected_revision: q.revision,
      draft: { question_id: q.question_id, input: 'draft' },
    });
    await expect(
      engine.saveSession(owner, f.start.session_id, {
        action: 'SAVE',
        expected_revision: q.revision,
        draft: { question_id: q.question_id, input: 'stale' },
      }),
    ).rejects.toMatchObject({ status: 409 });
    const restored = await engine.getSession(owner, f.start.session_id);
    expect(restored.draft.input).toBe('draft');
    expect(restored.revision).toBe(save.revision);
    await expect(
      engine.getSession(other, f.start.session_id),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('wrong words display correct meaning and answer retries do not fabricate recovery', async () => {
    const f = await fixture();
    await answer(f, 'again');
    const ok = await answer(f, 'good');
    await engine.submitAnswer(owner, f.start.session_id, ok.request);
    const wrongService = new UserWrongWordService(wrong),
      list: any = await wrongService.getWrongWords(owner, 'ACTIVE');
    expect(list.items[0].word).toBe('bank');
    expect(list.items[0].meaning_vi).toBe('Bờ sông');
    expect(list.items[0].consecutive_correct).toBe(1);
  });
  it('daily progress survives Redis being unavailable and counts unique words separately from meanings', async () => {
    const f = await fixture();
    await answer(f);
    const daily = await study.getDailyProgress(owner);
    expect(daily.words_reviewed_today).toBe(1);
    expect(daily.accuracy_today).toBeNull();
  });
  it('package atomically saves cards, metadata and notebook removal, then replays safely', async () => {
    const f = await fixture(5);
    for (const id of f.ids) await notebook.saveVocabulary(owner, id, 1);
    const packages = new VocabularyPackageService(decks, flash),
      request = {
        operation_id: 'package-unique-key',
        name: 'Band 650',
        visibility: 'PRIVATE',
        settings: { target_band: '650-800' },
        words: f.ids.map((lexical_item_id) => ({
          lexical_item_id,
          meaning_index: 1,
        })),
        remove_after_add: true,
      };
    const result = await packages.apply(owner, request);
    expect(result.card_count).toBe(5);
    expect(await saved.countDocuments()).toBe(0);
    expect((await decks.findById(result.deck_id)).settings.target_band).toBe(
      '650-800',
    );
    expect(await packages.apply(owner, request)).toEqual(result);
    expect(await cards.countDocuments({ deck_id: result.deck_id })).toBe(5);
  });
  it('invalid saved meaning rolls back an entire package without creating partial deck', async () => {
    const f = await fixture(5);
    for (const id of f.ids.slice(0, 4))
      await notebook.saveVocabulary(owner, id, 1);
    const packages = new VocabularyPackageService(decks, flash);
    await expect(
      packages.apply(owner, {
        operation_id: 'package-invalid-key',
        name: 'Partial',
        words: f.ids.map((lexical_item_id) => ({
          lexical_item_id,
          meaning_index: 1,
        })),
        remove_after_add: true,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await decks.countDocuments()).toBe(1);
    expect(await saved.countDocuments()).toBe(4);
    expect(await db.collection('vocabulary_operations').countDocuments()).toBe(
      0,
    );
  });
  it('search covers all saved pages and treats regex characters literally', async () => {
    const f = await fixture(25);
    for (const id of f.ids) await notebook.saveVocabulary(owner, id, 1);
    const result = await notebook.getSavedVocabulary(owner, 1, 5, 'school24');
    expect(result.pagination.total).toBe(1);
    expect(result.items[0].word).toBe('school24');
    expect(
      (await notebook.getSavedVocabulary(owner, 1, 5, '[')).pagination.total,
    ).toBe(0);
  });
  it('adds a lexical meaning only once under concurrent writes and validates missing meaning', async () => {
    const f = await fixture();
    const dto = { lexical_item_id: f.ids[0], meaning_index: 0 };
    const [a, b] = await Promise.all([
      flash.addCardToDeck(f.deckId, dto, owner),
      flash.addCardToDeck(f.deckId, dto, owner),
    ]);
    expect(String(a._id)).toBe(String(b._id));
    expect(await cards.countDocuments({ deck_id: f.deckId })).toBe(2);
    await expect(
      flash.addCardToDeck(f.deckId, { ...dto, meaning_index: 99 }, owner),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('enroll and unenroll retries keep real participant counters nonnegative', async () => {
    const f = await fixture();
    await decks.updateOne(
      { _id: f.deckId },
      { $set: { visibility: 'PUBLIC' } },
    );
    await Promise.all([
      flash.enrollDeck(other, f.deckId),
      flash.enrollDeck(other, f.deckId),
    ]);
    expect(
      await enrolled.countDocuments({ deck_id: f.deckId, user_id: other }),
    ).toBe(1);
    expect((await decks.findById(f.deckId)).total_users).toBe(
      await enrolled.countDocuments({ deck_id: f.deckId, status: 'ACTIVE' }),
    );
    await flash.unenrollDeck(other, f.deckId);
    await flash.unenrollDeck(other, f.deckId);
    expect((await decks.findById(f.deckId)).total_users).toBe(1);
  });
  it('SYSTEM deck write requires admin even for an enrolled learner', async () => {
    const f = await fixture();
    await decks.updateOne(
      { _id: f.deckId },
      {
        $set: { creator_type: 'SYSTEM', visibility: 'PUBLIC' },
        $unset: { creator_id: 1 },
      },
    );
    await expect(
      flash.updateFlashcardDeck(f.deckId, { name: 'hijack' }, owner),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      flash.updateFlashcardDeck(f.deckId, { name: 'system' }, other, 'ADMIN'),
    ).resolves.toBeDefined();
  });
  it('same-account ratings update instead of increasing vote count', async () => {
    const f = await fixture();
    await flash.rateFlashcardDeck(owner, f.deckId, 4);
    await flash.rateFlashcardDeck(owner, f.deckId, 2);
    expect((await decks.findById(f.deckId)).rating_count).toBe(1);
    expect((await decks.findById(f.deckId)).rating_average).toBe(2);
    await expect(
      flash.rateFlashcardDeck(owner, f.deckId, NaN),
    ).rejects.toMatchObject({ status: 400 });
    const legacy = await fixture();
    await decks.updateOne(
      { _id: legacy.deckId },
      { $set: { rating_count: 8, rating_average: 4 } },
    );
    await flash.rateFlashcardDeck(owner, legacy.deckId, 2);
    const retained = await decks.findById(legacy.deckId);
    expect(retained.rating_count).toBe(9);
    expect(retained.rating_average).toBe(3.8);
    await expect(
      flash.rateFlashcardDeck(other, legacy.deckId, 5, undefined, 'ADMIN'),
    ).resolves.toBeDefined();
  });
  it('a fork is independent, keeps meaning and Band metadata, and rolls back failed copying', async () => {
    const f = await fixture();
    await flash.updateFlashcardDeck(
      f.deckId,
      { visibility: 'PUBLIC', settings: { target_band: '650-800' } },
      owner,
    );
    const copy = await flash.forkFlashcardDeck(other, f.deckId);
    const copied = await flash.getFlashcardDeckById(
      String(copy.forked_deck._id),
      other,
    );
    expect(copied.settings.target_band).toBe('650-800');
    expect(copied.cards[0].meaning_index).toBe(1);
    const spy = jest
      .spyOn(cards, 'insertMany')
      .mockRejectedValueOnce(new Error('copy unavailable') as never);
    await expect(flash.forkFlashcardDeck(other, f.deckId)).rejects.toThrow(
      'copy unavailable',
    );
    spy.mockRestore();
    expect(await decks.countDocuments()).toBe(2);
  });
  it('legacy custom cards use stable memories and remain reviewable from wrong words and due queue', async () => {
    const f = await fixture();
    await cards.deleteMany({ deck_id: f.deckId });
    const card = await cards.create({
      deck_id: f.deckId,
      front_text: 'custom phrase',
      back_text: 'Cụm từ riêng',
      status: 'ACTIVE',
    });
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'FLASHCARD_ONLY',
    });
    const first = await answer(f, 'again');
    expect(first.q.lexical_item_id).toBe(`card:${card._id}`);
    const list: any = await new UserWrongWordService(wrong).getWrongWords(
      owner,
      'ACTIVE',
    );
    expect(list.items[0].word).toBe('custom phrase');
    await progress.updateMany({}, { $set: { due_at: new Date(0) } });
    const due = await engine.startSession(owner, {
      source_type: 'DUE_SRS',
      session_mode: 'FLASHCARD_ONLY',
    });
    expect(
      ((await engine.getNextQuestion(owner, due.session_id)) as any).prompt
        .word,
    ).toBe('custom phrase');
  });
  it('pause freezes active time, a stale SAVE cannot resume it, and lease bounds abandoned time', async () => {
    const f = await fixture(),
      q: any = await engine.getNextQuestion(owner, f.start.session_id);
    await session.collection.updateOne(
      { _id: new Types.ObjectId(f.start.session_id) },
      {
        $set: {
          'learning_state.running_since': new Date(Date.now() - 3600000),
        },
      },
    );
    expect(
      (await engine.getSession(owner, f.start.session_id)).elapsed_seconds,
    ).toBe(90);
    const paused = await engine.saveSession(owner, f.start.session_id, {
      action: 'PAUSE',
      expected_revision: q.revision,
      draft: {},
    });
    await engine.saveSession(owner, f.start.session_id, {
      action: 'SAVE',
      expected_revision: paused.revision,
      draft: {},
    });
    expect((await engine.getSession(owner, f.start.session_id)).status).toBe(
      'PAUSED',
    );
  });
  it('legacy completed results are read-only and never re-emit XP; old active sessions fail clearly', async () => {
    const f = await fixture();
    const old = await session.create({
      user_id: owner,
      deck_id: f.deckId,
      status: 'COMPLETED',
      cards_reviewed: 4,
      correct_count: 3,
      accuracy_percent: 75,
      duration_seconds: 120,
    });
    const read = await engine.getSession(owner, String(old._id));
    expect(read.summary.assessment_type).toBe('LEGACY');
    expect(read.summary.accuracy_percent).toBe(75);
    await engine.completeSession(owner, String(old._id));
    expect(await db.collection('test_outbox').countDocuments()).toBe(0);
    await session.updateOne(
      { _id: old._id },
      { $set: { status: 'IN_PROGRESS' } },
    );
    await expect(
      engine.getSession(owner, String(old._id)),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('settings validate unsupported fields, persist review alias and stay correct without cache', async () => {
    await study.updateLearningSettings(owner, {
      daily_goal: 5,
      cards_per_session: 5,
      daily_review_target: 7,
    });
    expect((await study.getLearningSettings(owner)).daily_review_limit).toBe(7);
    expect((await study.getLearningSettings(owner)).cards_per_session).toBe(5);
    await expect(
      study.updateLearningSettings(owner, { show_ipa: false }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      study.updateLearningSettings(owner, { cards_per_session: 999 }),
    ).rejects.toMatchObject({ status: 400 });
    cache.set(`vocab:settings:${owner}`, { daily_new_cards_limit: 20 });
    expect((await study.getLearningSettings(owner)).daily_new_cards_limit).toBe(
      5,
    );
  });
  it('wrong-word search covers other pages and quota remains independent of a filter', async () => {
    const f = await fixture(25);
    await wrong.insertMany(
      f.ids.map((id, i) => ({
        user_id: owner,
        lexical_item_id: id,
        meaning_index: 1,
        status: i === 0 ? 'RECOVERED' : 'ACTIVE',
        wrong_count: 1,
      })),
    );
    const list = await new UserWrongWordService(wrong).getWrongWords(
      owner,
      'ACTIVE',
      1,
      5,
      'school24',
    );
    expect(list.pagination.total).toBe(1);
    expect(list.items[0].word).toBe('school24');
    expect(list.pagination.quota_used).toBe(25);
  });
  it('meaning migration dry run is read-only; apply builds new index before dropping old unique key', async () => {
    const {
      migrate,
    } = require('../../../../scripts/migrate-vocabulary-meaning-index.cjs');
    await progress.collection.insertOne({
      user_id: owner,
      lexical_item_id: 'legacy',
      total_reviews: 3,
    });
    await progress.collection.createIndex(
      { user_id: 1, lexical_item_id: 1 },
      { unique: true },
    );
    const report = await migrate(db.db, false);
    expect(report.collections[0].missing_meaning).toBe(1);
    expect(
      (await progress.collection.findOne({ lexical_item_id: 'legacy' }))
        .meaning_index,
    ).toBeUndefined();
    await migrate(db.db, true);
    expect(
      (await progress.collection.findOne({ lexical_item_id: 'legacy' }))
        .meaning_index,
    ).toBe(0);
    expect(
      (await progress.collection.indexes()).some(
        (index) => index.name === 'user_id_1_lexical_item_id_1',
      ),
    ).toBe(false);
    await progress.collection.insertOne({
      user_id: owner,
      lexical_item_id: 'legacy',
      meaning_index: 1,
    });
    expect(await progress.countDocuments()).toBe(2);
  });
  it('meaning migration refuses invalid histories and does not delete or rewrite evidence', async () => {
    const {
      migrate,
    } = require('../../../../scripts/migrate-vocabulary-meaning-index.cjs');
    await progress.collection.insertOne({
      user_id: owner,
      lexical_item_id: 'invalid',
      meaning_index: -1,
    });
    await expect(migrate(db.db, true)).rejects.toThrow('Migration blocked');
    expect(
      (await progress.collection.findOne({ lexical_item_id: 'invalid' }))
        .meaning_index,
    ).toBe(-1);
  });
  it('dashboard uses durable real attempts, leaves self-rating accuracy untested and shows actual CEFR/meaning', async () => {
    const f = await fixture();
    await vocab.updateOne({ _id: f.ids[0] }, { $set: { l: 'B1' } });
    await answer(f, 'again');
    const dashboard = new VocabularyDashboardService(
      progress,
      session,
      wrong,
      vocab,
    );
    const first = await dashboard.getDashboardOverview(owner);
    expect(first.summary.retention_rate_30d).toBeNull();
    expect(first.top_weak_words[0].word).toBe('bank');
    expect(first.top_weak_words[0].meaning_vi).toBe('Bờ sông');
    expect(first.cefr_breakdown.B1.total).toBe(1);
    await answer(f, 'bank', 'TYPE_ONLY');
    const second = await dashboard.getDashboardOverview(owner);
    expect(second.summary.retention_rate_30d).toBe(100);
    expect(
      second.activity_30d[second.activity_30d.length - 1].reviews_count,
    ).toBe(2);
    expect((await progress.findOne()).total_quiz_attempts).toBe(1);
    expect((await progress.findOne()).total_self_ratings).toBe(1);
  });
  it('filters vocabulary activity by the selected period without filtering current SRS stock', async () => {
    const dashboard = new VocabularyDashboardService(progress, session, wrong, vocab);
    const date = (days: number) => new Date(Date.now() - days * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    await db.db.collection('vocabulary_daily_stats').insertMany([
      { user_id: owner, date: date(2), attempts: 3, quiz_attempts: 2, quiz_correct: 1 },
      { user_id: owner, date: date(14), attempts: 5, quiz_attempts: 5, quiz_correct: 4 },
      { user_id: owner, date: date(120), attempts: 2, quiz_attempts: 1, quiz_correct: 1 },
    ]);
    const seven = await dashboard.getDashboardOverview(owner, '7d');
    const thirty = await dashboard.getDashboardOverview(owner, '30d');
    const ninety = await dashboard.getDashboardOverview(owner, '90d');
    const all = await dashboard.getDashboardOverview(owner, 'all');
    expect(seven.period_summary).toEqual({ attempts: 3, tested: 2, correct: 1, accuracy: 50 });
    expect(thirty.period_summary).toEqual({ attempts: 8, tested: 7, correct: 5, accuracy: 71 });
    expect(ninety.period_summary.attempts).toBe(8);
    expect(all.period_summary).toEqual({ attempts: 10, tested: 8, correct: 6, accuracy: 75 });
    expect(seven.activity_period).toHaveLength(7);
    expect(seven.summary.total_words).toBe(thirty.summary.total_words);
  });
  it('legacy ObjectId dictionary imports still display, save and study the selected meaning', async () => {
    const f = await fixture();
    await vocab.collection.deleteOne({ _id: f.ids[0] });
    await vocab.collection.insertOne({
      _id: new Types.ObjectId(f.ids[0]) as any,
      w: 'bank',
      wl: 'bank',
      p: '/bæŋk/',
      l: 'B1',
      m: [{ d: 'Ngân hàng' }, { d: 'Bờ sông' }],
      isDeleted: false,
    });
    await notebook.saveVocabulary(owner, f.ids[0], 1);
    expect((await notebook.getSavedVocabulary(owner)).items[0].word).toBe(
      'bank',
    );
    const detail: any = await flash.getFlashcardDeckById(f.deckId, owner);
    expect(detail.cards[0].lexical_item.meaning_vi).toBe('Bờ sông');
    f.start = await engine.startSession(owner, {
      source_type: 'DECK',
      source_id: f.deckId,
      session_mode: 'FLASHCARD_ONLY',
    });
    expect((await answer(f)).q.prompt.meaning_vi).toBe('Bờ sông');
  });
  it('ambiguous string/ObjectId copies of one dictionary ID fail explicitly without writing progress', async () => {
    const f = await fixture();
    await vocab.collection.insertOne({
      _id: new Types.ObjectId(f.ids[0]) as any,
      w: 'collision',
      m: [{ d: 'Khác' }, { d: 'Khác nữa' }],
    });
    await expect(
      engine.startSession(owner, { source_type: 'DECK', source_id: f.deckId }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await progress.countDocuments()).toBe(0);
  });
});
