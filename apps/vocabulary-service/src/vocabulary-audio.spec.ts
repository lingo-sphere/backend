import { ConfigService } from '@nestjs/config';
import { DiscoveryClientService } from '@libs/config/src/discovery-client.service';
import { VocabularyServiceController } from './vocabulary-service.controller';

describe('vocabulary audio generation', () => {
  const originalFetch = global.fetch;
  let controller: VocabularyServiceController;
  let vocabulary: { updateLexicalItem: jest.Mock };

  beforeEach(() => {
    const config = new ConfigService({
      discovery: { url: 'http://discovery', ttl: 30 },
      vocabulary: { name: 'vocabulary-service', host: 'localhost', port: 3001 },
      INTERNAL_GATEWAY_SECRET: 'test-internal-secret',
    });
    const discovery = new DiscoveryClientService(config, 'vocabulary');
    jest.spyOn(discovery, 'resolveService').mockResolvedValue({ name: 'media-service', host: 'media', port: 3002, lastHeartbeat: 0 });
    vocabulary = { updateLexicalItem: jest.fn().mockResolvedValue({}) };
    controller = Object.assign(Object.create(VocabularyServiceController.prototype), {
      discoveryClient: discovery,
      vocabularyService: vocabulary,
      logger: { error: jest.fn() },
    });
  });

  afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });

  it.each(['uk', 'us'] as const)('authenticates the media request and saves only the %s path', async accent => {
    const key = `vocabulary/audio/${accent === 'uk' ? 'en-UK' : 'en-US'}/B2/s/source-code.mp3`;
    const audioResult = { success: true, [`audio_url_${accent}`]: key };
    global.fetch = jest.fn(async (url, options) => {
      expect(url).toBe('http://media:3002/media/vocabulary/audio/generate');
      expect(options.headers['x-internal-secret']).toBe('test-internal-secret');
      expect(options.headers.authorization).toBe('Bearer internal_test-internal-secret');
      expect(JSON.parse(options.body as string)).toEqual({ word: 'source code', accent, cefr_level: 'B2' });
      return { ok: true, json: async () => audioResult } as Response;
    }) as jest.Mock;
    const result = await controller.autoGenerateAudio({ lexical_item_id: 'word-id', word: 'source code', accent, cefr_level: 'B2' });
    expect(result).toEqual(audioResult);
    expect(vocabulary.updateLexicalItem).toHaveBeenCalledWith('word-id', { [accent]: key });
  });

  it('does not persist audio when media rejects the request', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    const result = await controller.autoGenerateAudio({ word: 'source code', accent: 'uk', cefr_level: 'B2' });
    expect(result.success).toBe(false);
    expect(vocabulary.updateLexicalItem).not.toHaveBeenCalled();
  });

  it('does not persist paths when TTS returns failure', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false, error: 'TTS unavailable' }) });
    const result = await controller.autoGenerateAudio({ lexical_item_id: 'word-id', word: 'source code', accent: 'uk', cefr_level: 'B2' });
    expect(result.success).toBe(false);
    expect(vocabulary.updateLexicalItem).not.toHaveBeenCalled();
  });
});
