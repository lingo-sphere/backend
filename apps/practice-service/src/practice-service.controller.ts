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
import { ResponseMessage } from '@libs/common/src';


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

  @ResponseMessage('Tạo bộ luyện tập thành công')
  @Post('sets')
  async createPracticeSet(@Body() dto: CreatePracticeSetDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createPracticeSet(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách bộ luyện tập thành công')
  @Get('sets')
  async getAllPracticeSets(@Query('domain') domain?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.practiceService.getAllPracticeSets(domain, cefrLevel);
  }

  @ResponseMessage('Lấy chi tiết bộ luyện tập thành công')
  @Get('sets/:id')
  async getPracticeSetById(@Param('id') id: string) {
    return this.practiceService.getPracticeSetById(id);
  }

  @ResponseMessage('Tạo câu hỏi luyện tập thành công')
  @Post('questions')
  async createPracticeQuestion(@Body() dto: CreatePracticeQuestionDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createPracticeQuestion(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách câu hỏi của bộ luyện tập thành công')
  @Get('sets/:setId/questions')
  async getQuestionsBySetId(@Param('setId') setId: string) {
    return this.practiceService.getQuestionsBySetId(setId);
  }

  // =========================================================================
  // 2. PRACTICE SESSIONS
  // =========================================================================

  @ResponseMessage('Bắt đầu phiên luyện tập thành công')
  @Post('sessions/start/:userId')
  async startPracticeSession(@Param('userId') userId: string, @Body() dto: StartPracticeSessionDto) {
    return this.practiceService.startPracticeSession(userId, dto);
  }

  @ResponseMessage('Nộp bài phiên luyện tập & chấm điểm thành công')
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

  @ResponseMessage('Thêm mục vào lịch ôn tập ngắt quãng SRS thành công')
  @Post('srs/items/:userId')
  async createSrsItem(@Param('userId') userId: string, @Body() dto: CreateSrsItemDto) {
    return this.practiceService.createSrsItem(userId, dto);
  }

  @ResponseMessage('Lấy danh sách mục cần ôn tập hôm nay thành công')
  @Get('srs/due/:userId')
  async getDueSrsItems(@Param('userId') userId: string, @Query('content_type') contentType?: string) {
    return this.practiceService.getDueSrsItems(userId, contentType);
  }

  @ResponseMessage('Nộp kết quả ôn tập SRS (SM-2) thành công')
  @Post('srs/review/:userId')
  async submitSrsReview(@Param('userId') userId: string, @Body() dto: SubmitSrsReviewDto) {
    return this.practiceService.submitSrsReview(userId, dto);
  }

  // =========================================================================
  // 4. LISTENING EXERCISES & DICTATION
  // =========================================================================

  @ResponseMessage('Tạo bài nghe luyện tập thành công')
  @Post('listening/exercises')
  async createListeningExercise(@Body() dto: CreateListeningExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createListeningExercise(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách bài nghe luyện tập thành công')
  @Get('listening/exercises')
  async getAllListeningExercises(@Query('toeic_part') toeicPart?: number, @Query('difficulty') difficulty?: string) {
    return this.practiceService.getAllListeningExercises(toeicPart, difficulty);
  }

  @ResponseMessage('Lấy chi tiết bài nghe luyện tập thành công')
  @Get('listening/exercises/:id')
  async getListeningExerciseById(@Param('id') id: string) {
    return this.practiceService.getListeningExerciseById(id);
  }

  @ResponseMessage('Tạo đoạn câu transcript thành công')
  @Post('listening/segments')
  async createTranscriptSegment(@Body() dto: CreateTranscriptSegmentDto) {
    return this.practiceService.createTranscriptSegment(dto);
  }

  @ResponseMessage('Nộp bài nghe chép chính tả thành công')
  @Post('listening/dictation/submit/:userId')
  async submitListeningDictation(@Param('userId') userId: string, @Body() dto: SubmitListeningDictationDto) {
    return this.practiceService.submitListeningDictation(userId, dto);
  }

  // =========================================================================
  // 5. SPEAKING EXERCISES & RECORDINGS
  // =========================================================================

  @ResponseMessage('Tạo bài luyện nói thành công')
  @Post('speaking/exercises')
  async createSpeakingExercise(@Body() dto: CreateSpeakingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createSpeakingExercise(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách bài luyện nói thành công')
  @Get('speaking/exercises')
  async getAllSpeakingExercises(@Query('exercise_type') exerciseType?: string) {
    return this.practiceService.getAllSpeakingExercises(exerciseType);
  }

  @ResponseMessage('Lấy chi tiết bài luyện nói thành công')
  @Get('speaking/exercises/:id')
  async getSpeakingExerciseById(@Param('id') id: string) {
    return this.practiceService.getSpeakingExerciseById(id);
  }

  @ResponseMessage('Nộp bài ghi âm luyện nói & chấm điểm AI thành công')
  @Post('speaking/attempts/submit/:userId')
  async submitSpeakingAttempt(@Param('userId') userId: string, @Body() dto: SubmitSpeakingAttemptDto) {
    return this.practiceService.submitSpeakingAttempt(userId, dto);
  }

  // =========================================================================
  // 6. WRITING EXERCISES & SUBMISSIONS
  // =========================================================================

  @ResponseMessage('Tạo bài luyện viết thành công')
  @Post('writing/exercises')
  async createWritingExercise(@Body() dto: CreateWritingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.practiceService.createWritingExercise(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách bài luyện viết thành công')
  @Get('writing/exercises')
  async getAllWritingExercises(@Query('writing_level') writingLevel?: string, @Query('exercise_type') exerciseType?: string) {
    return this.practiceService.getAllWritingExercises(writingLevel, exerciseType);
  }

  @ResponseMessage('Lấy chi tiết bài luyện viết thành công')
  @Get('writing/exercises/:id')
  async getWritingExerciseById(@Param('id') id: string) {
    return this.practiceService.getWritingExerciseById(id);
  }

  @ResponseMessage('Nộp bài viết & đánh giá AI thành công')
  @Post('writing/submissions/submit/:userId')
  async submitWritingSubmission(@Param('userId') userId: string, @Body() dto: SubmitWritingSubmissionDto) {
    return this.practiceService.submitWritingSubmission(userId, dto);
  }

  // =========================================================================
  // 7. DAILY ENGLISH JOURNALING (NHẬT KÝ HẰNG NGÀY)
  // =========================================================================

  @ResponseMessage('Lấy chủ đề gợi ý nhật ký hôm nay thành công')
  @Get('writing/journal/daily-prompt')
  async getDailyJournalPrompt() {
    return this.practiceService.getDailyJournalPrompt();
  }

  @ResponseMessage('Nộp bài viết nhật ký & chấm điểm AI thành công')
  @Post('writing/journal/submit/:userId')
  async submitDailyJournal(@Param('userId') userId: string, @Body() dto: SubmitDailyJournalDto) {
    return this.practiceService.submitDailyJournal(userId, dto);
  }


  @ResponseMessage('Lấy lịch sử nhật ký tiếng Anh thành công')
  @Get('writing/journal/history/:userId')
  async getDailyJournalHistory(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.practiceService.getDailyJournalHistory(userId, limit ? Number(limit) : 30);
  }

  // =========================================================================
  // 7. USER PRACTICE PROFILE
  // =========================================================================

  @ResponseMessage('Lấy hồ sơ năng lực luyện tập thành công')
  @Get('profile/my/:userId')
  async getUserPracticeProfile(@Param('userId') userId: string) {
    return this.practiceService.getUserPracticeProfile(userId);
  }
}
