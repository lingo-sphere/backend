import { Connection, createConnection, Schema, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { GrammarPracticeService } from './grammar-practice.service';
import { GrammarTheoryGatewayController } from '@apps/api-gateway/src/controllers/grammar-theory-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { IUser } from '@libs/common/src';

jest.setTimeout(120000);

describe('Theory links create real topic-specific stored sessions', () => {
  let mongo: MongoMemoryServer;
  let db: Connection;
  let service: GrammarPracticeService;
  let controller: GrammarTheoryGatewayController;
  const first = new Types.ObjectId(), second = new Types.ObjectId();
  const user = { user_id: 'isolated-theory-learner' } as IUser;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    service = Object.assign(Object.create(GrammarPracticeService.prototype), {
      grammarModel: db.model('LinkTopic', new Schema({}, { strict: false, collection: 'grammar_knowledge' })),
      practiceItemModel: db.model('LinkQuestion', new Schema({}, { strict: false, collection: 'practice_items' })),
      sessionModel: db.model('LinkSession', new Schema({}, { strict: false, collection: 'practice_sessions' })),
      profileModel: db.model('LinkProfile', new Schema({}, { strict: false, collection: 'user_practice_profiles' })),
    });
    jest.spyOn(service, 'getGrammarLevels').mockResolvedValue([{ level: 'A1', is_unlocked: true }, { level: 'A2', is_unlocked: true }] as never);
    await db.collection('grammar_knowledge').insertMany([
      { _id: first, code: 'TENSES_PRESENT_SIMPLE', name_en: 'Present Simple', status: 'ACTIVE', cefr_level: 'A1' },
      // Deliberately similar title. It must never be selected by title matching.
      { _id: second, code: 'TENSES_PAST_SIMPLE', name_en: 'Present Simple', status: 'ACTIVE', cefr_level: 'A2' },
    ]);
    await db.collection('practice_items').insertMany([first, second].flatMap(topic => Array.from({ length: 6 }, (_, index) => ({
      _id: new Types.ObjectId(), grammar_knowledge_id: String(topic), domain: 'GRAMMAR', status: 'PUBLISHED', question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'TENSES', question_text_en: `${topic} question ${index}`,
      question_data: { options: [{ key: 'A', text: 'is', is_correct: true }, { key: 'B', text: 'are', is_correct: false }] },
    }))));
    const forwardRequest = async (upstream: string, method: string, route: string, body: never) => {
      if (upstream === 'vocabulary') return { data: { slug: 'present-simple-tense', practice_links: [{ topic_code: 'TENSES_PRESENT_SIMPLE' }] } };
      if (method === 'GET') return { data: await service.getGrammarTopics(undefined, user.user_id) };
      return { data: await service.createSession(user.user_id, body) };
    };
    controller = new GrammarTheoryGatewayController({ forwardRequest } as unknown as ApiGatewayService);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });

  it('persists only questions owned by the mapped topic and reuses the same request key', async () => {
    const payload = { topic_code: 'TENSES_PRESENT_SIMPLE', session_key: 'isolated-link-session-key' };
    const session = await controller.start('present-simple-tense', payload, user, {});
    expect(session.grammar_knowledge_id).toBe(String(first));
    const stored = await db.collection('practice_sessions').findOne({ _id: new Types.ObjectId(session.session_id) });
    expect(stored?.total_questions).toBe(6);
    const validIds = (await db.collection('practice_items').find({ grammar_knowledge_id: String(first) }).toArray()).map(item => String(item._id));
    expect(stored?.question_ids.every((id: string) => validIds.includes(id))).toBe(true);
    expect(stored?.grammar_snapshot.questions.every((item: { grammar_knowledge_id: string }) => item.grammar_knowledge_id === String(first))).toBe(true);
    const repeated = await controller.start('present-simple-tense', payload, user, {});
    expect(repeated.session_id).toBe(session.session_id);
    expect(await db.collection('practice_sessions').countDocuments()).toBe(1);
    const history = await service.getGrammarSessions(user.user_id, 20, 1, 'IN_PROGRESS');
    expect(history.total).toBe(1);
    expect(history.items[0].session_id).toBe(session.session_id);
  });

  it('does not create a session for an unrelated topic even when its title is identical', async () => {
    await expect(controller.start('present-simple-tense', { topic_code: 'TENSES_PAST_SIMPLE', session_key: 'unrelated-link-key' }, user, {})).rejects.toThrow('không thuộc');
    expect(await db.collection('practice_sessions').countDocuments()).toBe(1);
  });
});
