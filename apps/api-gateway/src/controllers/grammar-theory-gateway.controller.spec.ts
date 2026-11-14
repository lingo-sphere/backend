import { GrammarTheoryGatewayController } from './grammar-theory-gateway.controller';
import { ApiGatewayService } from '../api-gateway.service';
import { IUser, IS_PUBLIC_KEY } from '@libs/common/src';

describe('Reviewed grammar theory → practice links', () => {
  const user = { user_id: 'learner' } as IUser;
  const headers = { authorization: 'Bearer example' };
  const body = { topic_code: 'TENSES_PRESENT_SIMPLE', session_key: 'same-key-123' };
  let controller: GrammarTheoryGatewayController;
  let forward: jest.Mock;
  let links: Array<{ topic_code: string }>;
  let topics: Array<Record<string, unknown>>;
  let sessionTopic: string;

  beforeEach(() => {
    links = [{ topic_code: body.topic_code }];
    topics = [{ _id: 'practice-id', code: body.topic_code, name_en: 'Present Simple', cefr_level: 'A2', is_unlocked: true, total_questions: 6 }];
    sessionTopic = 'practice-id';
    forward = jest.fn(async (service, method) => {
      if (service === 'vocabulary') return { data: { slug: 'present-simple-tense', practice_links: links } };
      if (method === 'GET') return { data: topics };
      return { data: { session_id: 'session-id', grammar_knowledge_id: sessionTopic } };
    });
    controller = new GrammarTheoryGatewayController({ forwardRequest: forward } as unknown as ApiGatewayService);
  });

  it('resolves only the saved code and uses the authenticated learner', async () => {
    topics.push({ ...topics[0], _id: 'unrelated', code: 'DIFFERENT_CODE', name_en: 'Present Simple' });
    const result = await controller.getTargets('present-simple-tense', user, headers);
    expect(result.links).toHaveLength(1);
    expect(result.links[0].topic?._id).toBe('practice-id');
    expect(forward.mock.calls[1][2]).toBe('/practice/grammar/topics?userId=learner');
  });

  it('creates the exact selected topic using its real level and preserves the idempotency key', async () => {
    await controller.start('present-simple-tense', { ...body, grammar_knowledge_id: 'attacker-choice', cefr_level: 'C2', userId: 'other' } as typeof body, user, headers);
    expect(forward).toHaveBeenLastCalledWith('practice', 'POST', '/practice/grammar/sessions?userId=learner', {
      grammar_knowledge_id: 'practice-id', cefr_level: 'A2', question_count: 10, session_key: 'same-key-123',
    }, headers);
  });

  it('rejects a different topic instead of falling back to mixed grammar', async () => {
    await expect(controller.start('present-simple-tense', { ...body, topic_code: 'UNRELATED' }, user, headers)).rejects.toThrow('không thuộc');
    expect(forward.mock.calls.some(call => call[1] === 'POST')).toBe(false);
  });

  it('does not guess when there is no mapping', async () => {
    links = [];
    expect(await controller.getTargets('present-simple-tense', user, headers)).toEqual({ theory_slug: 'present-simple-tense', links: [] });
    expect(forward).toHaveBeenCalledTimes(1);
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('không thuộc');
  });

  it.each(['missing', 'duplicate'])('fails closed for a %s practice target', async mode => {
    topics = mode === 'missing' ? [] : [topics[0], { ...topics[0], _id: 'duplicate' }];
    const result = await controller.getTargets('present-simple-tense', user, headers);
    expect(result.links[0].topic).toBeNull();
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('chưa được xuất bản');
  });

  it('retains unlocking and minimum question requirements', async () => {
    topics[0].is_unlocked = false;
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('chưa được mở khóa');
    topics[0].is_unlocked = true;
    topics[0].total_questions = 5;
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('ít nhất 6');
    expect(forward.mock.calls.some(call => call[1] === 'POST')).toBe(false);
  });

  it('revalidates a removed mapping between reading the page and pressing practice', async () => {
    await controller.getTargets('present-simple-tense', user, headers);
    links = [];
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('không thuộc');
  });

  it('rejects malformed mappings, invalid slugs and mismatched session responses', async () => {
    await expect(controller.getTargets('../other', user, headers)).rejects.toThrow('Slug');
    links.push(links[0]);
    await expect(controller.getTargets('present-simple-tense', user, headers)).rejects.toThrow('chưa hợp lệ');
    links.pop();
    sessionTopic = 'wrong-topic';
    await expect(controller.start('present-simple-tense', body, user, headers)).rejects.toThrow('không khớp');
  });

  it('keeps both endpoints authenticated', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, controller.getTargets)).not.toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, controller.start)).not.toBe(true);
  });
});
