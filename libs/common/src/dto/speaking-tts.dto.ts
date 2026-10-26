import { IsIn, IsString, MaxLength } from 'class-validator';
import { SPEAKING_TTS_VOICES } from '../utils/speaking-tts.util';
export class SpeakingTtsDto {
  @IsString() @MaxLength(3000) text: string;
  @IsIn(SPEAKING_TTS_VOICES) voice: string = SPEAKING_TTS_VOICES[0];
}
