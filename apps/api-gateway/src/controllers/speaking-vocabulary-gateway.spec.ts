import { PracticeGatewayController } from './practice-gateway.controller';
import { VocabularyGatewayController } from './vocabulary-gateway.controller';
describe('Speaking vocabulary gateway ownership', () => {
  const forwarding = { forwardRequest: jest.fn() },
    user: any = { user_id: 'authenticated-user' };
  const practice = Object.assign(
    Object.create(PracticeGatewayController.prototype),
    { apiGatewayService: forwarding },
  );
  const vocabulary = Object.assign(
    Object.create(VocabularyGatewayController.prototype),
    { apiGatewayService: forwarding },
  );
  beforeEach(() => forwarding.forwardRequest.mockClear());
  it('scopes source reads and saves to the authenticated learner', () => {
    practice.speakingVocabularySource(
      'a'.repeat(24),
      { word: "don't", turn_number: '4', user_id: 'forged' },
      user,
      {},
    );
    expect(forwarding.forwardRequest.mock.calls[0][2]).toContain(
      '/vocabulary-source/authenticated-user?',
    );
    expect(forwarding.forwardRequest.mock.calls[0][2]).not.toContain('forged');
    practice.saveSpeakingVocabulary(
      'a'.repeat(24),
      { word: 'bank', user_id: 'forged' },
      user,
      {},
    );
    expect(forwarding.forwardRequest.mock.calls[1][2]).toContain(
      '/vocabulary/authenticated-user',
    );
  });
  it('does not forward a client-supplied user ID or provenance to the batch status route', () => {
    vocabulary.speakingSavedStatus(
      { source_keys: ['one'], user_id: 'forged', source: { accuracy: 100 } },
      user,
      {},
    );
    expect(forwarding.forwardRequest).toHaveBeenCalledWith(
      'vocabulary',
      'POST',
      '/vocabulary/saved/speaking-status?user_id=authenticated-user',
      { source_keys: ['one'] },
      {},
    );
  });
});
