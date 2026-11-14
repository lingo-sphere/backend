import { SpeakingGrammarGatewayController, WritingGrammarGatewayController } from './speaking-grammar-gateway.controller';

describe.each(['SPEAKING', 'WRITING'] as const)('%s grammar gateway resolves canonical, published targets', kind => {
  const attemptId = 'a'.repeat(24), issueId = 'b'.repeat(24), topicId = 'c'.repeat(24);
  const user: any = { user_id: 'authenticated-owner' };
  let source: any, topic: any, theory: any, forward: jest.Mock, controller: SpeakingGrammarGatewayController, theoryDown: boolean;
  beforeEach(() => {
    theoryDown = false;
    source = { source_kind: kind, attempt_id: attemptId, issues: [{ issue_id: issueId, mapping_status: 'MATCHED', target: { rule_code: 'ARTICLES', topic_code: 'ARTICLES_A_AN_THE', theory_slug: 'articles-a-an-the-zero-article', practice_scope: 'TOPIC' } }] };
    topic = { _id: topicId, code: 'ARTICLES_A_AN_THE', name_en: 'Articles', cefr_level: 'A1', total_questions: 10, is_unlocked: true };
    theory = { slug: 'articles-a-an-the-zero-article', practice_links: [{ topic_code: 'ARTICLES_A_AN_THE' }] };
    forward = jest.fn(async (upstream, method, route, body) => {
      if (upstream === 'vocabulary') { if (theoryDown) throw new Error('unavailable'); return { data: theory }; }
      if (route.startsWith('/practice/grammar/topics')) return { data: [topic] };
      if (method === 'GET') return { data: source };
      return { data: { session_id: 'd'.repeat(24), grammar_knowledge_id: topicId, total_questions: 10, speaking_grammar_source: { source_kind: kind, attempt_id: attemptId, issue_id: issueId } } };
    });
    const Controller = kind === 'WRITING' ? WritingGrammarGatewayController : SpeakingGrammarGatewayController;
    controller = new Controller({ forwardRequest: forward } as any);
  });
  it('scopes all calls to the authenticated user and ignores forged IDs in the request', async () => {
    const response = await controller.get(attemptId, user, {});
    expect(response.issues[0]).toMatchObject({ availability: 'READY', theory_available: true, topic: { _id: topicId } });
    await controller.start(attemptId, issueId, { session_key: 'session-request-key', topic_code: 'FORGED', user_id: 'other' } as any, user, {});
    const post = forward.mock.calls.find(c => c[1] === 'POST');
    expect(post[2]).toContain(`/practice/${kind === 'WRITING' ? 'writing/submissions' : 'speaking/attempts'}/${attemptId}/grammar-remediation/${issueId}/sessions/${user.user_id}`);
    expect(post[3]).toEqual({ session_key: 'session-request-key', topic_code: 'ARTICLES_A_AN_THE' });
    expect(forward.mock.calls[0][2]).toContain(`/grammar-remediation/${user.user_id}`);
  });
  it.each(['LOCKED', 'INSUFFICIENT_QUESTIONS', 'THEORY_UNAVAILABLE', 'CONTENT_UNAVAILABLE'])('blocks %s before creating a session', async state => {
    if (state === 'LOCKED') topic.is_unlocked = false;
    if (state === 'INSUFFICIENT_QUESTIONS') topic.total_questions = 9;
    if (state === 'THEORY_UNAVAILABLE') theory.practice_links = [{ topic_code: 'TENSES_PRESENT_SIMPLE' }];
    if (state === 'CONTENT_UNAVAILABLE') topic.code = 'DIFFERENT';
    expect((await controller.get(attemptId, user, {})).issues[0].availability).toBe(state);
    await expect(controller.start(attemptId, issueId, { session_key: 'session-request-key' }, user, {})).rejects.toThrow();
    expect(forward.mock.calls.some(c => c[1] === 'POST')).toBe(false);
  });
  it('preserves theory reading for a locked practice topic', async () => {
    topic.is_unlocked = false;
    expect((await controller.get(attemptId, user, {})).issues[0]).toMatchObject({ theory_available: true, availability: 'LOCKED' });
  });
  it('reports a theory outage without guessing another theory or topic', async () => {
    theoryDown = true;
    expect((await controller.get(attemptId, user, {})).issues[0]).toMatchObject({ theory_available: false, availability: 'THEORY_UNAVAILABLE' });
  });
  it('can open a known topic that has no dedicated theory link', async () => {
    source.issues[0].target.theory_slug = null;
    expect((await controller.get(attemptId, user, {})).issues[0]).toMatchObject({ theory_available: false, availability: 'READY' });
    expect(forward.mock.calls.some(c => c[0] === 'vocabulary')).toBe(false);
  });
  it('rejects a source returned for the other skill', async () => {
    source.source_kind = kind === 'WRITING' ? 'SPEAKING' : 'WRITING';
    await expect(controller.get(attemptId, user, {})).rejects.toMatchObject({ status: 502 });
  });
  it('does not route an unverified or unmapped correction', async () => {
    source.issues[0].mapping_status = 'UNVERIFIED'; source.issues[0].target = null;
    expect((await controller.get(attemptId, user, {})).issues[0].availability).toBe('UNVERIFIED');
    await expect(controller.start(attemptId, issueId, { session_key: 'session-request-key' }, user, {})).rejects.toThrow();
  });
});
