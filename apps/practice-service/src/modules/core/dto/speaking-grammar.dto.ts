import { IsString, Matches } from 'class-validator';
export class StartSpeakingGrammarDto {
  @IsString() @Matches(/^[a-zA-Z0-9_-]{8,100}$/) session_key: string;
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,99}$/) topic_code: string;
}
