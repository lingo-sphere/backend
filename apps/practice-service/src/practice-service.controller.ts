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


@Controller('practice')
export class PracticeServiceController {
  constructor(private readonly practiceService: PracticeServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.practiceService.getHello();
  }

  // =========================================================================
  // 1. PRACTICE SETS & QUESTIONS
  // =========================================================================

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

  // =========================================================================
  // 2. PRACTICE SESSIONS
  // =========================================================================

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

  // =========================================================================
  // 3. SPACED REPETITION SCHEDULE (SRS)
  // =========================================================================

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

  // =========================================================================
  // 4. LISTENING EXERCISES & DICTATION
  // =========================================================================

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

  // =========================================================================
  // 5. SPEAKING EXERCISES & RECORDINGS
  // =========================================================================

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

  // =========================================================================
  // 6. WRITING EXERCISES & SUBMISSIONS
  // =========================================================================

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

  // =========================================================================
  // 7. DAILY ENGLISH JOURNALING (NHẬT KÝ HẰNG NGÀY)
  // =========================================================================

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

  // =========================================================================
  // 7. USER PRACTICE PROFILE
  // =========================================================================

  @Get('profile/my/:userId')
  async getUserPracticeProfile(@Param('userId') userId: string) {
    return this.practiceService.getUserPracticeProfile(userId);
  }
}
