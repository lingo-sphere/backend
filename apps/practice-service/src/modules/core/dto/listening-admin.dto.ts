// DTO định nghĩa dữ liệu đầu vào cho quản trị bài tập luyện nghe TOEIC và chính tả.
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { IPA_LEVELS } from '@libs/common/src/utils/ipa-admin.util';
import { ConversationType, Part1PictureType, Part2QuestionType, Part3QuestionType, Part4QuestionType, SpeakerGender, TalkType } from '../enums/listening.enums';

export const LISTENING_ADMIN_TYPES = ['part1', 'part2', 'part3', 'part4', 'dictation'] as const;
export type ListeningAdminType = typeof LISTENING_ADMIN_TYPES[number];
export class ListeningOptionDto {
  @IsIn(['A', 'B', 'C', 'D']) key: string;
  @IsString() @MaxLength(2000) text = '';
  @IsOptional() @IsString() @MaxLength(2000) text_vi?: string;
  @IsOptional() @IsString() audio_url?: string;
  @IsOptional() @IsBoolean() is_correct?: boolean;
}
export class ListeningQuestionDto {
  @IsOptional() @IsString() _id?: string;
  @IsInt() @Min(0) @Max(2) question_index: number;
  @IsString() @MaxLength(3000) question_text = '';
  @IsOptional() @IsString() @MaxLength(3000) question_text_vi?: string;
  @IsIn([...Object.values(Part3QuestionType), ...Object.values(Part4QuestionType)]) question_type: string;
  @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => ListeningOptionDto) options: ListeningOptionDto[] = [];
  @IsString() @IsIn(['', 'A', 'B', 'C', 'D']) correct_answer = '';
  @IsOptional() @IsString() explanation?: string;
  @IsOptional() @IsString() explanation_vi?: string;
  @IsOptional() @IsString() grammar_knowledge_id?: string;
  @IsOptional() @IsString() grammar_point_title?: string;
  @IsOptional() @IsString() grammar_point_title_vi?: string;
}
export class ListeningBlankDto {
  @IsInt() @Min(0) start_char: number;
  @IsInt() @Min(1) end_char: number;
  @IsString() @MaxLength(2000) correct_answer: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) alternative_answers: string[] = [];
  @IsOptional() @IsIn(['WORD', 'PHRASE', 'SENTENCE']) blank_type: string = 'WORD';
  @IsOptional() @IsNumber() @Min(0) @Max(100) difficulty_weight = 1;
  @IsOptional() @IsBoolean() is_key_word = false;
}
export class ListeningSegmentDto {
  @IsOptional() @IsString() _id?: string;
  @IsOptional() @IsInt() @Min(0) segment_index?: number;
  @IsNumber() @Min(0) start_time: number;
  @IsNumber() @Min(0) end_time: number;
  @IsString() @MaxLength(10000) text: string;
  @IsOptional() @IsString() text_vi?: string;
  @IsOptional() @IsIn(Object.values(SpeakerGender)) speaker?: string;
  @IsOptional() @IsString() audio_segment_url?: string;
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => ListeningBlankDto) blanks: ListeningBlankDto[] = [];
}
export class ListeningSettingsDto {
  @IsOptional() @IsBoolean() allow_replay?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) replay_limit?: number;
  @IsOptional() @IsInt() @Min(1) @Max(3600) time_per_question?: number;
  @IsOptional() @IsBoolean() show_image_before?: boolean;
  @IsOptional() @IsBoolean() show_questions_before_audio?: boolean;
  @IsOptional() @IsBoolean() auto_advance?: boolean;
  @IsOptional() @IsIn(['FULL_AUDIO', 'SEGMENTED']) audio_mode?: string;
  @IsOptional() @IsBoolean() show_transcript_after?: boolean;
  @IsOptional() @IsBoolean() show_answers_immediately?: boolean;
  @IsOptional() @IsBoolean() enable_hints?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(20) max_hints_per_segment?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsNumber({}, { each: true }) playback_speeds?: number[];
  @IsOptional() @IsNumber() @Min(0.25) @Max(2) default_playback_speed?: number;
}
export class ListeningDifficultyDto {
  @IsNumber() @Min(0) @Max(1) hide_ratio: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(3) @IsIn(['WORD', 'PHRASE', 'SENTENCE'], { each: true }) blank_types: string[];
  @IsBoolean() show_first_letter: boolean;
  @IsBoolean() show_length: boolean;
  @IsNumber() @Min(1) @Max(3600) time_per_segment: number;
  @IsBoolean() allow_replay: boolean;
  @IsInt() @Min(0) @Max(100) replay_limit: number;
}
export class ListeningDifficultiesDto {
  @IsDefined() @ValidateNested() @Type(() => ListeningDifficultyDto) easy: ListeningDifficultyDto;
  @IsDefined() @ValidateNested() @Type(() => ListeningDifficultyDto) medium: ListeningDifficultyDto;
  @IsDefined() @ValidateNested() @Type(() => ListeningDifficultyDto) hard: ListeningDifficultyDto;
}
export class SaveListeningAdminDto {
  @IsString() @MaxLength(300) title: string;
  @IsOptional() @IsString() @MaxLength(300) title_vi = '';
  @IsOptional() @IsString() description = '';
  @IsOptional() @IsString() description_vi = '';
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status = 'DRAFT';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level = 'MEDIUM';
  @IsOptional() @IsString() context_id = '';
  @IsOptional() @IsString() audio_url = '';
  @IsOptional() @IsString() media_id = '';
  @IsOptional() @IsString() audio_media_id = '';
  @IsOptional() @IsString() image_url = '';
  @IsOptional() @IsString() image_media_id = '';
  @IsNumber() @Min(0) @Max(14400) duration_seconds = 0;
  @IsOptional() @IsNumber() @Min(0) @Max(14400) audio_duration_seconds?: number;
  @IsOptional() @IsString() @MaxLength(100000) transcript = '';
  @IsOptional() @IsString() @MaxLength(100000) transcript_vi = '';
  @IsOptional() @IsIn(Object.values(Part1PictureType)) picture_type?: string;
  @IsOptional() @IsIn(Object.values(Part2QuestionType)) question_type?: string;
  @IsOptional() @IsIn(Object.values(ConversationType)) conversation_type?: string;
  @IsOptional() @IsIn(Object.values(TalkType)) talk_type?: string;
  @IsOptional() @IsIn(Object.values(SpeakerGender)) speaker_1?: string;
  @IsOptional() @IsIn(Object.values(SpeakerGender)) speaker_2?: string;
  @IsOptional() @IsIn(Object.values(SpeakerGender)) speaker_gender?: string;
  @IsOptional() @IsString() speaker_1_name = '';
  @IsOptional() @IsString() speaker_2_name = '';
  @IsOptional() @IsString() speaker_name = '';
  @IsOptional() @IsString() speaker_role = '';
  @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => ListeningOptionDto) options: ListeningOptionDto[] = [];
  @IsString() @IsIn(['', 'A', 'B', 'C', 'D']) correct_answer = '';
  @IsOptional() @IsString() explanation = '';
  @IsOptional() @IsString() explanation_vi = '';
  @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => ListeningQuestionDto) questions: ListeningQuestionDto[] = [];
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => ListeningSegmentDto) segments: ListeningSegmentDto[] = [];
  @IsOptional() @ValidateNested() @Type(() => ListeningSettingsDto) settings: ListeningSettingsDto = {};
  @IsOptional() @ValidateNested() @Type(() => ListeningDifficultiesDto) difficulty_settings?: ListeningDifficultiesDto;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_lexical_item_ids: string[] = [];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_grammar_knowledge_ids: string[] = [];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) target_phonetics_knowledge_ids: string[] = [];
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
