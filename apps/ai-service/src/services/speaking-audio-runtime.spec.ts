import { decodeSpeakingAudio, resolveSpeakingFfmpegPath } from './azure-speech.service';
import { basename, dirname, join } from 'path';
import { tmpdir } from 'os';

function wav() {
  const pcm = Buffer.alloc(32000), header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16000, 24); header.writeUInt32LE(32000, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}
describe('Speaking runtime audio dependency', () => {
  it('resolves the installed platform binary without a system PATH', async () => {
    expect(await resolveSpeakingFfmpegPath({ PATH: '', Path: '' })).toBe(require('@ffmpeg-installer/ffmpeg').path);
  });
  it('reports a broken explicit override instead of silently using another executable', async () => {
    await expect(resolveSpeakingFfmpegPath({ FFMPEG_PATH: join(tmpdir(), 'missing-lingosphere-ffmpeg', 'ffmpeg') })).rejects.toThrow('FFMPEG_UNAVAILABLE');
  });
  it('retains support for an executable name configured through PATH', async () => {
    const binary = require('@ffmpeg-installer/ffmpeg').path;
    expect(await resolveSpeakingFfmpegPath({ FFMPEG_PATH: basename(binary), PATH: dirname(binary) })).toBe(binary);
  });
  it('decodes a real one-second WAV to the exact Azure PCM format without a provider call', async () => {
    const pcm = await decodeSpeakingAudio(wav());
    expect(pcm.length).toBe(32000);
  });
});
