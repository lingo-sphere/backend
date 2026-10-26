import { createHash } from 'crypto';

export const SPEAKING_TTS_VOICES = ['en-US-JennyNeural', 'en-GB-SoniaNeural', 'en-AU-NatashaNeural'] as const;
export function speakingTtsText(text: string) { return text.normalize('NFC').trim().replace(/\s+/gu, ' '); }
export function speakingTtsHash(text: string, voice: string = SPEAKING_TTS_VOICES[0]) {
  return createHash('sha256').update(`speaking-dialogue-v1\n${voice}\n${speakingTtsText(text)}`).digest('hex');
}
export function speakingTtsKey(text: string, voice: string = SPEAKING_TTS_VOICES[0]) { return `practice/speaking/dialogue/${speakingTtsHash(text, voice)}.mp3`; }
