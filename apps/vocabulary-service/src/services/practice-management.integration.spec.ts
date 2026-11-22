import { ConfigService } from '@nestjs/config';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { GrammarPointSchema } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import { GrammarExampleSchema } from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import { ToeicTipService } from '@apps/vocabulary-service/src/services/toeic-tip.service';
import { ToeicTipSchema } from '@apps/vocabulary-service/src/schemas/toeic-tip.schema';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { ContextService } from '@apps/practice-service/src/modules/taxonomy/services/context.service';
import { PracticeContextSchema } from '@apps/practice-service/src/modules/taxonomy/schemas/practice-context.schema';
import { PronunciationExerciseSchema } from '@apps/practice-service/src/modules/pronunciation/schemas/pronunciation-exercise.schema';
import { PronunciationAttemptSchema } from '@apps/practice-service/src/modules/pronunciation/schemas/pronunciation-attempt.schema';
import { PronunciationPracticeService } from '@apps/practice-service/src/modules/pronunciation/services/pronunciation-practice.service';
import { IpaAdminService } from '@apps/practice-service/src/modules/pronunciation/services/ipa-admin.service';
import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { LearningEngineService } from '@apps/vocabulary-service/src/services/learning-engine.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { AnswerEvaluatorService } from '@apps/vocabulary-service/src/services/answer-evaluator.service';
import { AnswerNormalizerService } from '@apps/vocabulary-service/src/services/answer-normalizer.service';
import { SrsSchedulerService } from '@apps/vocabulary-service/src/services/srs-scheduler.service';
import { ScaffoldingSelectorService } from '@apps/vocabulary-service/src/services/scaffolding-selector.service';
import { UserWrongWordService } from '@apps/vocabulary-service/src/services/user-wrong-word.service';
import { ReviewSessionSchema } from '@apps/vocabulary-service/src/schemas/review-session.schema';
import { ReviewSessionItemSchema } from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import { UserVocabularyProgressSchema } from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import { VocabularySchema } from '@apps/vocabulary-service/src/schemas/vocabulary.schema';
import { FlashcardSchema } from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import { FlashcardDeckSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { FlashcardDeckEnrollmentSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { LexicalItemTopicSchema } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { UserWrongWordSchema } from '@apps/vocabulary-service/src/schemas/user-wrong-word.schema';
import { UserLearningSettingSchema } from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';
import { UserVocabularyItemSchema } from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
jest.setTimeout(120000);
describe('Practice management business regression', () => {
  const stranger = 'b'.repeat(24);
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
    flash: FlashcardService;
  const owner = 'a'.repeat(24),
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

  const lexical = () => new LexicalService(vocab, {} as any, {} as any, itemTopics);
  it('legacy meanings without nested defaults or document version remain editable without changing their index', async () => {
    const id = new Types.ObjectId().toString();
    await vocab.collection.insertOne({_id:id,w:'legacy',wl:'legacy',m:[{d:'Nghĩa cũ',p:'noun'}]} as any);
    await lexical().update(id,{meanings:[{definition_vi:'Nghĩa sửa đúng',part_of_speech:'noun'}]});
    await lexical().addExample(id,0,{e:'A legacy example.',v:'Ví dụ cũ.'});
    expect((await vocab.findById(id)).m[0].d).toBe('Nghĩa sửa đúng');
    expect((await vocab.findById(id)).m[0].ex[0].e).toBe('A legacy example.');
  });
  it('two editors saving the same meaning snapshot cannot silently overwrite each other', async () => {
    const id = new Types.ObjectId().toString();
    await vocab.create({_id:id,w:'concurrent',wl:'concurrent',m:[{d:'Đồng thời',p:'adjective'}]});
    const service = lexical();
    const read = (service as any).findVocabByIdRaw.bind(service);
    let release!: () => void, arrivals = 0;
    const bothRead = new Promise<void>(resolve => { release = resolve; });
    const barrier = jest.spyOn(service as any, 'findVocabByIdRaw').mockImplementation(async (key: string) => {
      const snapshot = await read(key);
      if (++arrivals === 2) release();
      await bothRead;
      return snapshot;
    });
    try {
      const results = await Promise.allSettled([
        service.updateMeaning(id,0,{sm:'Editor one'}),
        service.updateMeaning(id,0,{sm:'Editor two'}),
      ]);
      expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
      expect((results.find(result=>result.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:409});
      expect((await vocab.findById(id)).m[0].d).toBe('Đồng thời');
    } finally { barrier.mockRestore(); }
  });
  it('admin deck metadata survives create/update/reopen and supports clearing its topic', async () => {
    const topic = new Types.ObjectId();
    await db.collection('topics').insertOne({ _id: topic, name_en: 'Audit topic' });
    const deck = await flash.createFlashcardDeck({ name: 'Official', visibility: 'PUBLIC', topic_id: String(topic), cefr_level: 'B1-B2', is_featured: true }, owner, 'ADMIN');
    expect(deck.creator_type).toBe('SYSTEM'); expect(deck.total_users).toBe(0);
    expect(await enrolled.countDocuments({deck_id: String(deck._id)})).toBe(0);
    expect((await flash.getFlashcardDeckById(String(deck._id), owner, 'ADMIN')).is_featured).toBe(true);
    await flash.updateFlashcardDeck(String(deck._id), { topic_id: '', cefr_level: 'C1', is_featured: false }, owner, 'ADMIN');
    const reopened = await flash.getFlashcardDeckById(String(deck._id), owner, 'ADMIN');
    expect(reopened.topic_id).toBeNull(); expect(reopened.cefr_level).toBe('C1'); expect(reopened.is_featured).toBe(false);
  });
  it('private decks stay in authorized management while public routes and other learners cannot see them', async () => {
    const f = await fixture();
    expect((await flash.getAdminFlashcardDecks(owner, 'ADMIN')).map(d => String(d._id))).toContain(f.deckId);
    expect((await flash.getAllFlashcardDecks()).map(d => String(d._id))).not.toContain(f.deckId);
    expect((await flash.explorePublicDecks()).map(d => String(d._id))).not.toContain(f.deckId);
    await expect(flash.getAdminFlashcardDecks(owner, 'USER')).rejects.toMatchObject({status:403});
    await expect(flash.getFlashcardDeckById(f.deckId, stranger, 'USER')).rejects.toMatchObject({status:404});
  });
  it('admin system bank accepts its 31st card; learner cap and enrollment remain unchanged', async () => {
    const official = await flash.createFlashcardDeck({name:'Official',visibility:'PUBLIC'}, owner, 'ADMIN');
    const personal = await flash.createFlashcardDeck({name:'Personal'}, stranger, 'USER');
    expect(personal.creator_type).toBe('USER'); expect(personal.total_users).toBe(1);
    for (const deck of [official, personal]) {
      await cards.insertMany(Array.from({length:30}, (_, i) => ({deck_id:String(deck._id),lexical_item_id:'legacy-'+i,meaning_index:0,status:'ACTIVE'})));
    }
    const id = new Types.ObjectId().toString(); await vocab.create({_id:id,w:'school',wl:'school',m:[{d:'Trường'}]});
    await expect(flash.addCardToDeck(String(official._id),{lexical_item_id:id},owner,'ADMIN')).resolves.toBeDefined();
    await expect(flash.addCardToDeck(String(personal._id),{lexical_item_id:id},stranger,'USER')).rejects.toMatchObject({status:400});
    await expect(flash.createFlashcardDeck({name:'Forgery',is_featured:true},stranger,'USER')).rejects.toMatchObject({status:403});
    await expect(flash.updateFlashcardDeck(String(personal._id),{is_featured:true},stranger,'USER')).rejects.toMatchObject({status:403});
  });
  it('featured decks lead default discovery; explicit newest and rating retain their ordering', async () => {
    const featured = await flash.createFlashcardDeck({name:'Featured',visibility:'PUBLIC',is_featured:true},owner,'ADMIN');
    const newer = await flash.createFlashcardDeck({name:'Newer',visibility:'PUBLIC'},owner,'ADMIN');
    await decks.collection.updateOne({_id:featured._id},{$set:{created_at:new Date('2020-01-01'),rating_average:1}});
    await decks.collection.updateOne({_id:newer._id},{$set:{created_at:new Date('2026-01-01'),rating_average:5}});
    expect(String((await flash.explorePublicDecks())[0]._id)).toBe(String(featured._id));
    expect(String((await flash.getAllFlashcardDecks())[0]._id)).toBe(String(featured._id));
    expect(String((await flash.explorePublicDecks(undefined,undefined,undefined,'newest'))[0]._id)).toBe(String(newer._id));
    expect(String((await flash.explorePublicDecks(undefined,undefined,undefined,'rating'))[0]._id)).toBe(String(newer._id));
  });
  it('public discovery preserves hydrated JSON defaults for legacy decks', async () => {
    const id = new Types.ObjectId(), nestedId = new Types.ObjectId();
    await decks.collection.insertMany([
      { _id: id, name: 'Legacy public deck', visibility: 'PUBLIC' },
      { _id: nestedId, name: 'Legacy public deck nested', visibility: 'PUBLIC', settings: { nested: {}, level: 1, list: [{ empty: {}, retained: 1 }, {}] } },
    ]);
    const hydrated = await decks.find({ _id: { $in: [id, nestedId] } }).exec();
    const rows = await flash.explorePublicDecks('Legacy public deck');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const original = hydrated.find((deck) => String(deck._id) === String(row._id));
      expect(JSON.parse(JSON.stringify(row))).toEqual(JSON.parse(JSON.stringify(original)));
    }
  });
  it('removing an earlier meaning cannot silently reassign a mastered card/SRS memory', async () => {
    const f = await fixture(); await answer(f,'master');
    await vocab.updateOne({_id:f.ids[0]},{$push:{m:{d:'Nghĩa khác',p:'noun'}}});
    await expect(lexical().update(f.ids[0],{meanings:[{definition_vi:'Bờ sông',part_of_speech:'noun'},{definition_vi:'Nghĩa khác',part_of_speech:'noun'}]})).rejects.toMatchObject({status:409});
    await expect(lexical().deleteMeaning(f.ids[0],0)).rejects.toMatchObject({status:409});
    await expect(lexical().updateMeaning(f.ids[0],1,{d:'Nghĩa khác'})).rejects.toMatchObject({status:409});
    const reopened:any = await flash.getFlashcardDeckById(f.deckId,owner,'ADMIN');
    expect(reopened.cards[0].lexical_item.meaning_vi).toBe('Bờ sông');
    expect((await progress.findOne()).meaning_index).toBe(1);
  });
  it.each(['flashcards','user_vocabulary_items','user_vocabulary_progress','user_wrong_words','review_session_items'])('meaning identity is protected by a sole reference in %s', async collection => {
    const id = new Types.ObjectId().toString(); await vocab.create({_id:id,w:'bank',wl:'bank',m:[{d:'Ngân hàng',p:'noun'},{d:'Bờ sông',p:'noun'}]});
    await db.collection(collection).insertOne({lexical_item_id:id,meaning_index:1});
    await expect(lexical().deleteMeaning(id,0)).rejects.toMatchObject({status:409});
  });
  it('legacy references without meaning_index protect meaning zero; live sessions protect their queue', async () => {
    const id = new Types.ObjectId().toString(); await vocab.create({_id:id,w:'bank',wl:'bank',m:[{d:'Ngân hàng',p:'noun'},{d:'Bờ sông',p:'noun'}]});
    await db.collection('user_vocabulary_items').insertOne({lexical_item_id:id});
    await expect(lexical().updateMeaning(id,0,{d:'Thay nghĩa'})).rejects.toMatchObject({status:409});
    await db.collection('review_sessions').insertOne({learning_state:{items:[{lexical_item_id:id,meaning_index:1}]}});
    await expect(lexical().deleteMeaning(id,1)).rejects.toMatchObject({status:409});
  });
  it('unused meanings remain editable and referenced meanings still accept metadata/examples and appends', async () => {
    const f = await fixture();
    await lexical().updateMeaning(f.ids[0],0,{d:'Ngân hàng thương mại'});
    const before:any = await vocab.findById(f.ids[0]);
    await lexical().update(f.ids[0],{m:[...before.m.map(m=>m.toObject()),{d:'Nghĩa mới',p:'noun'}]});
    await lexical().updateMeaning(f.ids[0],1,{sm:'Bờ sông ngắn'});
    await lexical().addExample(f.ids[0],1,{e:'The river bank.',v:'Bờ sông.'});
    await lexical().deleteMeaning(f.ids[0],2);
    expect((await vocab.findById(f.ids[0])).m[1].d).toBe('Bờ sông');
    expect((await vocab.findById(f.ids[0])).m[1].ex.some(e=>e.e==='The river bank.')).toBe(true);
  });
  function contexts(){const model=db.models.AuditContext||db.model('AuditContext',PracticeContextSchema);return {model,service:new ContextService(model as any,{} as any,{} as any)};}
  it('context code is immutable with a clear error, while names and hierarchy remain editable', async () => {
    const {service}=contexts(); const c=await service.createContext({name_en:'Code audit',code:'IMMUTABLE'});
    await expect(service.updateContext(String(c._id),{code:'NEW_CODE'})).rejects.toMatchObject({status:400});
    await service.updateContext(String(c._id),{code:c.code,name_en:'Renamed'});
    expect((await service.getContextById(String(c._id))).name_en).toBe('Renamed');
  });
  it('clearing a parent and optional metadata persists and updates the descendant path', async () => {
    const {service}=contexts();const root=await service.createContext({name_en:'Root'});const child=await service.createContext({name_en:'Child',parent_id:String(root._id),description:'Old'});const leaf=await service.createContext({name_en:'Leaf',parent_id:String(child._id)});
    await service.updateContext(String(child._id),{parent_id:null,name_vi:'',description:'',cefr_level:'',target_level:''});
    const actual=await service.getContextById(String(child._id));expect(actual.parent_id).toBeUndefined();expect(actual.description).toBe('');expect(actual.level).toBe(0);
    const grandchild=await service.getContextById(String(leaf._id));expect(grandchild.level).toBe(1);expect(grandchild.path).toEqual(['Child','Leaf']);
    await expect(service.updateContext(String(child._id),{parent_id:String(leaf._id)})).rejects.toMatchObject({status:400});
  });
  it.each(['listening_exercises','speaking_exercises','reading_passages','writing_exercises','practice_items','listening_dictations','listening_question_responses','listening_conversations','listening_talks','pronunciation_exercises'])('context counts drafts in %s and blocks deletion until the resource is deleted', async collection => {
    const {service}=contexts();const c=await service.createContext({name_en:'Linked '+collection});const id=String(c._id);
    const resource=await db.collection(collection).insertOne({context_id:id,status:'DRAFT',isDeleted:false});
    const list:any[]=await service.getAllContexts({include_disabled:true});expect(list.find(c=>String(c._id)===id).total_exercises).toBe(1);
    await expect(service.deleteContext(id)).rejects.toMatchObject({status:400});
    await db.collection(collection).updateOne({_id:resource.insertedId},{$set:{isDeleted:true}});
    await expect(service.deleteContext(id)).resolves.toBeDefined();
  });
  it.each(['code','objectId'])('legacy %s context references are counted and protected', async kind => {
    const {service}=contexts();const c=await service.createContext({name_en:'Legacy '+kind});const id=String(c._id);
    await db.collection('listening_dictations').insertOne({context_id:kind==='code'?c.code:c._id});
    expect((await service.getAllContexts({include_disabled:true})).find((row:any)=>String(row._id)===id).total_exercises).toBe(1);
    await expect(service.deleteContext(id)).rejects.toMatchObject({status:400});
  });
  it('IPA draft/archive/deleted cannot be read/submitted; published and restored lifecycle remains intact', async () => {
    const model:any=db.models.AuditPronunciation||db.model('AuditPronunciation',PronunciationExerciseSchema);const attempts:any=db.models.AuditPronunciationAttempt||db.model('AuditPronunciationAttempt',PronunciationAttemptSchema);
    const service=new PronunciationPracticeService(model,attempts,{createEvent:async()=>{}} as any,{getOrCreateProfile:async()=>({phoneme_skills:{}})} as any,{updatePronunciationStats:async()=>{}} as any);
    const admin=new IpaAdminService(model,{} as any);
    const ex=await model.create({title:'Lifecycle IPA',exercise_type:'WORD_TRANSCRIPTION',status:'DRAFT',options:['/a/','/b/'],correct_answer:'/a/',target_ipa:'/a/'});const id=String(ex._id);
    await expect(service.getExerciseById(id)).rejects.toMatchObject({status:404});await expect(service.submitAttempt(owner,{exercise_id:id,user_guess:'/a/'} as any)).rejects.toMatchObject({status:404});
    await model.updateOne({_id:id},{$set:{status:'PUBLISHED'}});await expect(service.getExerciseById(id)).resolves.toBeDefined();await expect(service.submitAttempt(owner,{exercise_id:id,user_guess:'/a/'} as any)).resolves.toMatchObject({status:'COMPLETED'});
    await admin.removeOrRestore(id,0,false);await expect(service.getExerciseById(id)).rejects.toMatchObject({status:404});await expect(service.submitAttempt(owner,{exercise_id:id} as any)).rejects.toMatchObject({status:404});
    await admin.removeOrRestore(id,1,true);await expect(service.getExerciseById(id)).rejects.toMatchObject({status:404});await expect(service.submitAttempt(owner,{exercise_id:id} as any)).rejects.toMatchObject({status:404});expect(await attempts.countDocuments({exercise_id:id})).toBe(1);
  });
  it('hidden grammar stays editable by admin but cannot be read publicly by ID or slug; republishing restores access', async () => {
    const model:any=db.models.AuditHandbook||db.model('AuditHandbook',GrammarPointSchema);const examples:any=db.models.AuditGrammarExamples||db.model('AuditGrammarExamples',GrammarExampleSchema);const service=new GrammarService(model,examples,new ConfigService({}));
    const point=await service.createAdminGrammarPoint({title_en:'Handbook',title_vi:'Sổ tay',slug:'handbook-audit',category:'OTHER',is_published:true} as any);const id=String(point._id);await service.togglePublishGrammarPoint(id,false);
    await expect(service.getGrammarPointById(id)).rejects.toMatchObject({status:404});await expect(service.getGrammarPointBySlug('handbook-audit')).rejects.toMatchObject({status:404});expect((await service.getAdminGrammarPointById(id)).is_published).toBe(false);
    await service.togglePublishGrammarPoint(id,true);await expect(service.getGrammarPointBySlug('handbook-audit')).resolves.toBeDefined();
  });
  it('hidden tips remain editable by admin, unavailable publicly, and readable after republishing', async () => {
    const model:any=db.models.AuditTip||db.model('AuditTip',ToeicTipSchema);const service=new ToeicTipService(model,new ConfigService({}));const tip=await service.createAdminToeicTip({title:'Tip',skill:'READING',summary:'Summary',content_markdown:'Content',is_published:true} as any);const id=String(tip._id);await service.togglePublishToeicTip(id,false);
    await expect(service.getTipById(id)).rejects.toMatchObject({status:404});expect((await service.getAdminTipById(id)).content_markdown).toBe('Content');await service.togglePublishToeicTip(id,true);await expect(service.getTipById(id)).resolves.toBeDefined();
  });
});
