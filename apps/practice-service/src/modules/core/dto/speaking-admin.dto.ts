import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { IPA_LEVELS } from '@libs/common/src/utils/ipa-admin.util';
import { SPEAKING_TTS_VOICES } from '@libs/common/src/utils/speaking-tts.util';
export const SPEAKING_ADMIN_TYPES = ['READ_ALOUD', 'DESCRIBE_PICTURE', 'SHORT_DIALOGUE', 'ANSWER_QUESTION', 'OPINION_RESPONSE', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'] as const;
export class SpeakingGuidanceDto {
  @IsString() @MaxLength(3000) goal_vi = '';
  @IsOptional() @IsString() @MaxLength(3000) turn_goal_vi = '';
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) suggested_phrases: string[] = [];
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) expected_keywords: string[] = [];
}
export class SpeakingTurnDto {
  @IsOptional() @IsString() turn_id?: string;
  @IsInt() @Min(1) @Max(40) turn_number: number;
  @IsIn(['AI', 'USER']) speaker: 'AI' | 'USER';
  @IsString() @MaxLength(150) speaker_name = '';
  @IsString() @MaxLength(3000) text_en = '';
  @IsString() @MaxLength(3000) text_vi = '';
  @IsOptional() @IsString() prompt_audio_id = '';
  @IsIn(SPEAKING_TTS_VOICES) tts_voice: string = SPEAKING_TTS_VOICES[0];
  @IsOptional() @IsString() tts_text_hash = '';
  @ValidateIf((_o, value) => value !== undefined && value !== null) @ValidateNested() @Type(() => SpeakingGuidanceDto) user_guidance?: SpeakingGuidanceDto | null;
}
export class SpeakingScenarioDto {
  @IsString() @MaxLength(3000) setting = '';
  @IsString() @MaxLength(3000) setting_vi = '';
  @IsString() @MaxLength(150) user_role = '';
  @IsString() @MaxLength(150) ai_role = '';
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) overall_goals_vi: string[] = [];
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => SpeakingTurnDto) turns: SpeakingTurnDto[] = [];
}
export class SpeakingTierDto {
  @IsNumber() @Min(0) @Max(3600) preparation_time_seconds: number;
  @IsNumber() @Min(1) @Max(3600) response_time_seconds: number;
  @IsBoolean() show_hints: boolean = true;
  @IsInt() @Min(1) @Max(10) max_record_attempts: number = 3;
}
export class SpeakingTiersDto {
  @IsOptional() @ValidateNested() @Type(() => SpeakingTierDto) easy?: SpeakingTierDto;
  @IsOptional() @ValidateNested() @Type(() => SpeakingTierDto) medium?: SpeakingTierDto;
  @IsOptional() @ValidateNested() @Type(() => SpeakingTierDto) hard?: SpeakingTierDto;
}
export class SpeakingRubricDto {
  @IsNumber() @Min(0) @Max(100) pronunciation = 0;
  @IsNumber() @Min(0) @Max(100) fluency = 0;
  @IsNumber() @Min(0) @Max(100) vocabulary = 0;
  @IsNumber() @Min(0) @Max(100) grammar = 0;
  @IsNumber() @Min(0) @Max(100) coherence = 0;
  @IsNumber() @Min(0) @Max(100) content = 0;
}
export class SaveSpeakingAdminDto {
  @IsString() @MaxLength(300) title: string;
  @IsString() @MaxLength(300) title_vi = '';
  @IsString() @MaxLength(10000) description = '';
  @IsString() @MaxLength(10000) description_vi = '';
  @IsIn(SPEAKING_ADMIN_TYPES) exercise_type: string;
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status = 'DRAFT';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level = 'MEDIUM';
  @IsString() context_id = '';
  @IsString() @MaxLength(10000) prompt_text_en = '';
  @IsString() @MaxLength(10000) prompt_text_vi = '';
  @IsString() prompt_media_id = '';
  @IsString() reference_media_id = '';
  @IsString() @MaxLength(20000) source_text = '';
  @IsString() @MaxLength(20000) source_text_vi = '';
  @ValidateIf((_o, value) => value !== undefined && value !== null) @ValidateNested() @Type(() => SpeakingScenarioDto) dialogue_scenario: SpeakingScenarioDto | null = null;
  @ValidateIf((_o, value) => value !== undefined && value !== null) @ValidateNested() @Type(() => SpeakingTiersDto) tiered_time_limits: SpeakingTiersDto | null = null;
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) expected_keywords: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) expected_structure: string[] = [];
  @ValidateNested() @Type(() => SpeakingRubricDto) rubric: SpeakingRubricDto = new SpeakingRubricDto();
  @IsNumber() @Min(1) @Max(100) max_score = 5;
  @IsNumber() @Min(0) @Max(3600) preparation_time_seconds = 30;
  @IsNumber() @Min(1) @Max(3600) response_time_seconds = 45;
  @IsNumber() @Min(0.1) @Max(240) estimated_minutes = 5;
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_lexical_item_ids: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_phonetics_knowledge_ids: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_grammar_knowledge_ids: string[] = [];
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
