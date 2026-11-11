import { VocabularyGatewayController } from './vocabulary-gateway.controller';

describe('Vocabulary gateway trusted actor forwarding', () => {
  const user = { user_id: 'owner', role: 'ADMIN' } as any;
  const headers = { authorization: 'Bearer fixture' };
  const forwardRequest = jest.fn();
  const controller = new VocabularyGatewayController({ forwardRequest } as any);
  beforeEach(() => forwardRequest.mockReset());
  const forwarded = () =>
    new URL(forwardRequest.mock.calls[0][2], 'http://internal');
  it('forwards an authenticated owner and role even on the public detail endpoint', async () => {
    await controller.getFlashcardDeckById('deck', headers, user);
    expect(forwarded().searchParams.get('userId')).toBe('owner');
    expect(forwarded().searchParams.get('role')).toBe('ADMIN');
  });
  it('anonymous public detail never gains an actor', async () => {
    await controller.getFlashcardDeckById('deck', {}, undefined as any);
    expect(forwarded().searchParams.get('userId')).toBe('');
    expect(forwarded().searchParams.get('role')).toBe('');
  });
  it('deck creation derives role from the authenticated actor rather than body claims', async () => {
    await controller.createFlashcardDeck({ role: 'ADMIN', is_system: true }, { ...user, role: 'USER' }, headers);
    expect(forwarded().searchParams.get('creatorId')).toBe('owner');
    expect(forwarded().searchParams.get('role')).toBe('USER');
  });
  it('management listing forwards the authenticated administrator without user supplied query overrides', async () => {
    await controller.getAdminFlashcardDecks(user, headers);
    expect(forwarded().pathname).toBe('/vocabulary/admin/flashcards/decks');
    expect(forwarded().searchParams.get('userId')).toBe('owner');
    expect(forwarded().searchParams.get('role')).toBe('ADMIN');
  });
  it('add and remove card paths include authenticated actor context', async () => {
    await controller.addCardToDeck(
      'deck',
      { userId: 'foreign', role: 'ADMIN' },
      headers,
      user,
    );
    expect(forwarded().searchParams.get('userId')).toBe('owner');
    forwardRequest.mockReset();
    await controller.removeCardFromDeck('deck', 'card', headers, user);
    expect(forwarded().searchParams.get('userId')).toBe('owner');
  });
  it('private learning start forwards role instead of trusting body claims', async () => {
    await controller.startLearningSession({ userId: 'foreign' }, user, headers);
    expect(forwarded().pathname).toBe('/vocabulary/learning-sessions/owner');
    expect(forwarded().searchParams.get('role')).toBe('ADMIN');
  });
  it('saved search uses the authenticated account and preserves server-side search', async () => {
    await controller.getSavedVocabulary(
      { page: '2', limit: '10', search: 'bank' } as any,
      user,
      headers,
    );
    expect(forwarded().searchParams.get('user_id')).toBe('owner');
    expect(forwarded().searchParams.get('search')).toBe('bank');
  });
});
