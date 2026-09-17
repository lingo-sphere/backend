/**
 * @file practice-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ practice-service
 */

import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { PracticeServiceService } from '@apps/practice-service/src/practice-service.service';
import { CreatePracticeSetDto } from '@apps/practice-service/src/dto/practice-set.dto';
import { CreatePracticeQuestionDto } from '@apps/practice-service/src/dto/practice-question.dto';
import { StartPracticeSessionDto, SubmitPracticeSessionDto } from '@apps/practice-service/src/dto/practice-session.dto';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '@apps/practice-service/src/dto/spaced-repetition.dto';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '@apps/practice-service/src/dto/listening-exercise.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '@apps/practice-service/src/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '@apps/practice-service/src/dto/writing-exercise.dto';
import { SubmitDailyJournalDto } from '@apps/practice-service/src/dto/daily-journal.dto';
import { BatchRecordMistakesDto } from '@apps/practice-service/src/dto/mistake/record-mistake.dto';
import { QueryMistakesDto } from '@apps/practice-service/src/dto/mistake/query-mistakes.dto';
import { ReviewMistakeDto } from '@apps/practice-service/src/dto/mistake/review-mistake.dto';

@Controller('practice')
export class PracticeServiceController {
  constructor(private readonly practiceService: PracticeServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.practiceService.getHello();
  }

  @Post('sets')
  async createPracticeSet(@Body() dto: CreatePracticeSetDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createPracticeSet(dto, creatorId);
  }

  @Get('sets')
  async getAllPracticeSets(@Query('domain') domain?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.practiceService.getAllPracticeSets(domain, cefrLevel);
  }

  @Get('sets/:id')
  async getPracticeSetById(@Param('id') id: string) {
    return this.practiceService.getPracticeSetById(id);
  }

  @Post('questions')
  async createPracticeQuestion(@Body() dto: CreatePracticeQuestionDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createPracticeQuestion(dto, creatorId);
  }

  @Get('sets/:setId/questions')
  async getQuestionsBySetId(@Param('setId') setId: string) {
    return this.practiceService.getQuestionsBySetId(setId);
  }

  @Post('sessions/start/:userId')
  async startPracticeSession(@Param('userId') userId: string, @Body() dto: StartPracticeSessionDto) {
    return this.practiceService.startPracticeSession(userId, dto);
  }

  @Post('sessions/:sessionId/submit/:userId')
  async submitPracticeSession(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitPracticeSessionDto,
  ) {
    return this.practiceService.submitPracticeSession(userId, sessionId, dto);
  }

  @Post('srs/items/:userId')
  async createSrsItem(@Param('userId') userId: string, @Body() dto: CreateSrsItemDto) {
    return this.practiceService.createSrsItem(userId, dto);
  }

  @Get('srs/due/:userId')
  async getDueSrsItems(@Param('userId') userId: string, @Query('content_type') contentType?: string) {
    return this.practiceService.getDueSrsItems(userId, contentType);
  }

  @Post('srs/review/:userId')
  async submitSrsReview(@Param('userId') userId: string, @Body() dto: SubmitSrsReviewDto) {
    return this.practiceService.submitSrsReview(userId, dto);
  }

  @Post('listening/exercises')
  async createListeningExercise(@Body() dto: CreateListeningExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createListeningExercise(dto, creatorId);
  }

  @Get('listening/exercises')
  async getAllListeningExercises(@Query('toeic_part') toeicPart?: number, @Query('difficulty') difficulty?: string) {
    return this.practiceService.getAllListeningExercises(toeicPart, difficulty);
  }

  @Get('listening/exercises/:id')
  async getListeningExerciseById(@Param('id') id: string) {
    return this.practiceService.getListeningExerciseById(id);
  }

  @Post('listening/segments')
  async createTranscriptSegment(@Body() dto: CreateTranscriptSegmentDto) {
    return this.practiceService.createTranscriptSegment(dto);
  }

  @Post('listening/dictation/submit/:userId')
  async submitListeningDictation(@Param('userId') userId: string, @Body() dto: SubmitListeningDictationDto) {
    return this.practiceService.submitListeningDictation(userId, dto);
  }

  @Post('speaking/exercises')
  async createSpeakingExercise(@Body() dto: CreateSpeakingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createSpeakingExercise(dto, creatorId);
  }

  @Get('speaking/exercises')
  async getAllSpeakingExercises(@Query('exercise_type') exerciseType?: string) {
    return this.practiceService.getAllSpeakingExercises(exerciseType);
  }

  @Get('speaking/exercises/:id')
  async getSpeakingExerciseById(@Param('id') id: string) {
    return this.practiceService.getSpeakingExerciseById(id);
  }

  @Post('speaking/attempts/submit/:userId')
  async submitSpeakingAttempt(@Param('userId') userId: string, @Body() dto: SubmitSpeakingAttemptDto) {
    return this.practiceService.submitSpeakingAttempt(userId, dto);
  }

  @Post('writing/exercises')
  async createWritingExercise(@Body() dto: CreateWritingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createWritingExercise(dto, creatorId);
  }

  @Get('writing/exercises')
  async getAllWritingExercises(@Query('writing_level') writingLevel?: string, @Query('exercise_type') exerciseType?: string) {
    return this.practiceService.getAllWritingExercises(writingLevel, exerciseType);
  }

  @Get('writing/exercises/:id')
  async getWritingExerciseById(@Param('id') id: string) {
    return this.practiceService.getWritingExerciseById(id);
  }

  @Post('writing/submissions/submit/:userId')
  async submitWritingSubmission(@Param('userId') userId: string, @Body() dto: SubmitWritingSubmissionDto) {
    return this.practiceService.submitWritingSubmission(userId, dto);
  }

  @Get('writing/journal/daily-prompt')
  async getDailyJournalPrompt() {
    return this.practiceService.getDailyJournalPrompt();
  }

  @Post('writing/journal/submit/:userId')
  async submitDailyJournal(@Param('userId') userId: string, @Body() dto: SubmitDailyJournalDto) {
    return this.practiceService.submitDailyJournal(userId, dto);
  }

  @Get('writing/journal/history/:userId')
  async getDailyJournalHistory(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.practiceService.getDailyJournalHistory(userId, limit ? Number(limit) : 30);
  }

  @Get('profile/my/:userId')
  async getUserPracticeProfile(@Param('userId') userId: string) {
    return this.practiceService.getUserPracticeProfile(userId);
  }

  @Post('mistakes/record-batch/:userId')
  async recordBatchMistakes(@Param('userId') userId: string, @Body() dto: BatchRecordMistakesDto) {
    return this.practiceService.recordBatchMistakes(userId, dto.mistakes);
  }

  @Get('mistakes/my/:userId')
  async getMyMistakes(@Param('userId') userId: string, @Query() query: QueryMistakesDto) {
    return this.practiceService.getMyMistakes(userId, query);
  }

  @Get('mistakes/srs-due/:userId')
  async getDueMistakes(@Param('userId') userId: string) {
    return this.practiceService.getDueMistakes(userId);
  }

  @Post('mistakes/:mistakeId/review/:userId')
  async reviewMistake(
    @Param('mistakeId') mistakeId: string,
    @Param('userId') userId: string,
    @Body() dto: ReviewMistakeDto,
  ) {
    return this.practiceService.reviewMistake(userId, mistakeId, dto);
  }

  @Get('topic-drill/:userId')
  async getTopicDrillQuestions(
    @Param('userId') userId: string,
    @Query('tag') tag: string,
    @Query('limit') limit?: number,
  ) {
    return this.practiceService.getTopicDrillQuestions(userId, tag, limit);
  }
}
