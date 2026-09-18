// Controller xử lý API cho practice-service bao gồm 4 kỹ năng, SRS và Sổ tay lỗi sai.

import { Body, Controller, Get, Param, Post, Put, Query, Delete } from '@nestjs/common';
import { PracticeServiceService } from './practice-service.service';
import { ReadingPracticeService } from './modules/core/services/reading-practice.service';
import { PronunciationPracticeService } from './modules/pronunciation/services/pronunciation-practice.service';
import { ContextService } from './modules/taxonomy/services/context.service';
import { MistakeService } from './modules/mistakes/services/mistake.service';
import { SrsService } from './modules/srs/services/srs.service';
import { ListeningPracticeService } from './modules/core/services/listening-practice.service';
import { SpeakingPracticeService } from './modules/core/services/speaking-practice.service';
import { WritingPracticeService } from './modules/core/services/writing-practice.service';
import { DailyJournalService } from './modules/core/services/daily-journal.service';

import { CreateSrsItemDto, SubmitSrsReviewDto } from './modules/srs/dto/spaced-repetition.dto';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from './modules/core/dto/listening-exercise.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from './modules/core/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from './modules/core/dto/writing-exercise.dto';
import { SubmitDailyJournalDto } from './modules/core/dto/daily-journal.dto';
import { CreateReadingPassageDto, CreateReadingQuestionDto, SubmitReadingAttemptDto } from './modules/core/dto/reading.dto';
import { CreatePronunciationExerciseDto, SubmitPronunciationAttemptDto } from './modules/pronunciation/dto/pronunciation.dto';

@Controller('practice')
export class PracticeServiceController {
  constructor(
    private readonly practiceService: PracticeServiceService,
    private readonly readingService: ReadingPracticeService,
    private readonly pronunciationService: PronunciationPracticeService,
    private readonly contextService: ContextService,
    private readonly mistakeService: MistakeService,
    private readonly srsService: SrsService,
    private readonly listeningService: ListeningPracticeService,
    private readonly speakingService: SpeakingPracticeService,
    private readonly writingService: WritingPracticeService,
    private readonly journalService: DailyJournalService,
  ) { }

  @Get('hello')
  getHello(): string {
    return this.practiceService.getHello();
  }

  // ============================================================================
  // SRS
  // ============================================================================
  @Post('srs/items/:userId')
  async createSrsItem(@Param('userId') userId: string, @Body() dto: CreateSrsItemDto) {
    return this.srsService.createSrsItem(userId, dto);
  }

  @Get('srs/due/:userId')
  async getDueSrsItems(@Param('userId') userId: string, @Query('content_type') contentType?: string) {
    return this.srsService.getDueSrsItems(userId, contentType);
  }

  @Post('srs/review/:userId')
  async submitSrsReview(@Param('userId') userId: string, @Body() dto: SubmitSrsReviewDto) {
    return this.srsService.submitSrsReview(userId, dto);
  }

  // ============================================================================
  // READING
  // ============================================================================
  @Post('reading/passages')
  async createPassage(@Body() dto: CreateReadingPassageDto, @Query('creatorId') creatorId?: string) {
    return this.readingService.createPassage(dto, creatorId);
  }

  @Get('reading/passages')
  async getAllPassages(
    @Query('context_id') contextId?: string,
    @Query('difficulty_level') difficultyLevel?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.readingService.getAllPassages({ context_id: contextId, difficulty_level: difficultyLevel, cefr_level: cefrLevel, limit, page });
  }

  @Get('reading/passages/:id')
  async getPassageById(@Param('id') id: string) {
    return this.readingService.getPassageById(id);
  }

  @Post('reading/questions')
  async createReadingQuestion(@Body() dto: CreateReadingQuestionDto, @Query('creatorId') creatorId?: string) {
    return this.readingService.createQuestion(dto, creatorId);
  }

  @Get('reading/passages/:passageId/questions')
  async getQuestionsByPassage(@Param('passageId') passageId: string) {
    return this.readingService.getQuestionsByPassage(passageId);
  }

  @Post('reading/attempts/:userId')
  async submitReadingAttempt(@Param('userId') userId: string, @Body() dto: SubmitReadingAttemptDto) {
    return this.readingService.submitAttempt(userId, dto);
  }

  @Get('reading/attempts/:userId')
  async getReadingAttemptHistory(@Param('userId') userId: string, @Query('passage_id') passageId?: string, @Query('limit') limit?: number) {
    return this.readingService.getAttemptHistory(userId, passageId, limit);
  }

  // ============================================================================
  // PRONUNCIATION
  // ============================================================================
  @Post('pronunciation/exercises')
  async createPronunciationExercise(@Body() dto: CreatePronunciationExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.pronunciationService.createExercise(dto, creatorId);
  }

  @Get('pronunciation/exercises')
  async getAllPronunciationExercises(
    @Query('exercise_type') exerciseType?: string,
    @Query('phonetics_knowledge_id') phoneticsKnowledgeId?: string,
    @Query('context_id') contextId?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.pronunciationService.getAllExercises({ exercise_type: exerciseType, phonetics_knowledge_id: phoneticsKnowledgeId, context_id: contextId, cefr_level: cefrLevel, limit, page });
  }

  @Get('pronunciation/exercises/:id')
  async getPronunciationExerciseById(@Param('id') id: string) {
    return this.pronunciationService.getExerciseById(id);
  }

  @Post('pronunciation/attempts/:userId')
  async submitPronunciationAttempt(@Param('userId') userId: string, @Body() dto: SubmitPronunciationAttemptDto) {
    return this.pronunciationService.submitAttempt(userId, dto);
  }

  @Get('pronunciation/attempts/:userId')
  async getPronunciationAttemptHistory(@Param('userId') userId: string, @Query('exercise_id') exerciseId?: string, @Query('limit') limit?: number) {
    return this.pronunciationService.getAttemptHistory(userId, { exercise_id: exerciseId, limit });
  }

  // ============================================================================
  // CONTEXT (Taxonomy)
  // ============================================================================
  @Get('contexts')
  async getAllContexts(@Query('parent_id') parentId?: string, @Query('level') level?: number, @Query('is_selectable') is_selectable?: boolean) {
    return this.contextService.getAllContexts({ parent_id: parentId, level, is_selectable });
  }

  @Get('contexts/tree')
  async getContextTree() {
    return this.contextService.getContextTree();
  }

  @Get('contexts/:code')
  async getContextByCode(@Param('code') code: string) {
    return this.contextService.getContextByCode(code);
  }

  @Get('contexts/:id/breadcrumb')
  async getContextBreadcrumb(@Param('id') id: string) {
    return this.contextService.getContextBreadcrumb(id);
  }

  @Get('contexts/selectable')
  async getSelectableContexts() {
    return this.contextService.getSelectableContexts();
  }

  // ============================================================================
  // GRAMMAR KNOWLEDGE
  // ============================================================================
  @Get('grammar')
  async getAllGrammarKnowledge(@Query('category') category?: string, @Query('parent_id') parentId?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.contextService.getAllGrammarKnowledge({ category, parent_id: parentId, cefr_level: cefrLevel });
  }

  @Get('grammar/tree')
  async getGrammarTree() {
    return this.contextService.getGrammarTree();
  }

  @Get('grammar/:code')
  async getGrammarByCode(@Param('code') code: string) {
    return this.contextService.getGrammarByCode(code);
  }

  @Get('grammar/category/:category')
  async getGrammarByCategory(@Param('category') category: string) {
    return this.contextService.getGrammarByCategory(category);
  }

  @Get('grammar/search')
  async searchGrammar(@Query('q') query: string) {
    return this.contextService.searchGrammar(query);
  }

  // ============================================================================
  // PHONETICS KNOWLEDGE
  // ============================================================================
  @Get('phonetics')
  async getAllPhoneticsKnowledge(@Query('category') category?: string, @Query('sub_category') subCategory?: string, @Query('parent_id') parentId?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.contextService.getAllPhoneticsKnowledge({ category, sub_category: subCategory, parent_id: parentId, cefr_level: cefrLevel });
  }

  @Get('phonetics/tree')
  async getPhoneticsTree() {
    return this.contextService.getPhoneticsTree();
  }

  @Get('phonetics/:code')
  async getPhoneticsByCode(@Param('code') code: string) {
    return this.contextService.getPhoneticsByCode(code);
  }

  @Get('phonetics/ipa/:symbol')
  async getPhoneticsByIpa(@Param('symbol') symbol: string) {
    return this.contextService.getPhoneticsByIpa(symbol);
  }

  @Post('mistakes/record-batch/:userId')
  async recordBatchMistakes(
    @Param('userId') userId: string,
    @Body() body: { mistakes?: Array<Record<string, unknown>> },
  ) {
    return this.mistakeService.recordBatchMistakes(userId, (body.mistakes as any) || []);
  }

  @Get('mistakes/my/:userId')
  async getMyMistakes(
    @Param('userId') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('tag') tag?: string,
    @Query('topic') topic?: string,
    @Query('is_due') is_due?: string,
    @Query('due_only') due_only?: string,
  ) {
    return this.mistakeService.getMyMistakes(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
      tag,
      topic,
      is_due: is_due === 'true',
      due_only: due_only === 'true',
    });
  }

  @Get('mistakes/srs-due/:userId')
  async getDueMistakesForSrs(
    @Param('userId') userId: string,
    @Query('limit') limit?: number,
  ) {
    return this.mistakeService.getDueMistakes(userId, limit ? Number(limit) : 50);
  }

  @Post('mistakes/:mistakeId/review/:userId')
  async reviewMistake(
    @Param('userId') userId: string,
    @Param('mistakeId') mistakeId: string,
    @Body() body: { is_correct: boolean; user_answer?: string },
  ) {
    return this.mistakeService.reviewMistake(userId, mistakeId, body);
  }

  @Get('topic-drill/:userId')
  async getTopicDrill(
    @Param('userId') userId: string,
    @Query('tag') tag?: string,
    @Query('limit') limit?: number,
  ) {
    return this.mistakeService.getTopicDrillQuestions(userId, tag || '', limit ? Number(limit) : 10);
  }

  @Get('mistakes/:userId')
  async getUserMistakes(@Param('userId') userId: string, @Query('status') status?: string, @Query('domain') domain?: string, @Query('grammar_knowledge_id') grammarKnowledgeId?: string, @Query('context_id') contextId?: string, @Query('limit') limit?: number, @Query('page') page?: number) {
    return this.mistakeService.getUserMistakes(userId, { status, domain, grammar_knowledge_id: grammarKnowledgeId, context_id: contextId, limit, page });
  }

  @Get('mistakes/:userId/due')
  async getDueMistakes(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.mistakeService.getDueMistakes(userId, limit);
  }

  @Get('mistakes/:userId/stats')
  async getMistakeStats(@Param('userId') userId: string) {
    return this.mistakeService.getMistakeStats(userId);
  }

  @Get('mistakes/:userId/domain/:domain')
  async getMistakesByDomain(@Param('userId') userId: string, @Param('domain') domain: string) {
    return this.mistakeService.getMistakesByDomain(userId, domain);
  }

  @Get('mistakes/:userId/grammar/:grammarKnowledgeId')
  async getMistakesByGrammar(@Param('userId') userId: string, @Param('grammarKnowledgeId') grammarKnowledgeId: string) {
    return this.mistakeService.getMistakesByGrammar(userId, grammarKnowledgeId);
  }

  @Get('mistakes/:userId/practice')
  async getPracticeQuestionsForMistakes(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.mistakeService.getPracticeQuestionsForMistakes(userId, limit);
  }

  @Put('mistakes/:userId/:mistakeId/practiced')
  async markMistakeAsPracticed(@Param('userId') userId: string, @Param('mistakeId') mistakeId: string, @Query('correct') isCorrect: string) {
    return this.mistakeService.markAsPracticed(userId, mistakeId, isCorrect === 'true');
  }

  @Delete('mistakes/:userId/:mistakeId')
  async deleteMistake(@Param('userId') userId: string, @Param('mistakeId') mistakeId: string) {
    return this.mistakeService.deleteMistake(userId, mistakeId);
  }

  // ============================================================================
  // LISTENING
  // ============================================================================
  @Post('listening/exercises')
  async createListeningExercise(@Body() dto: CreateListeningExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.listeningService.createListeningExercise(dto, creatorId);
  }

  @Get('listening/exercises')
  async getAllListeningExercises(@Query('difficulty') difficulty?: string) {
    return this.listeningService.getAllListeningExercises(difficulty);
  }

  @Get('listening/exercises/:id')
  async getListeningExerciseById(@Param('id') id: string) {
    return this.listeningService.getListeningExerciseById(id);
  }

  @Post('listening/segments')
  async createTranscriptSegment(@Body() dto: CreateTranscriptSegmentDto) {
    return this.listeningService.createTranscriptSegment(dto);
  }

  @Post('listening/dictation/submit/:userId')
  async submitListeningDictation(@Param('userId') userId: string, @Body() dto: SubmitListeningDictationDto) {
    return this.listeningService.submitListeningDictation(userId, dto);
  }

  // ============================================================================
  // SPEAKING
  // ============================================================================
  @Post('speaking/exercises')
  async createSpeakingExercise(@Body() dto: CreateSpeakingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.speakingService.createSpeakingExercise(dto, creatorId);
  }

  @Get('speaking/exercises')
  async getAllSpeakingExercises(@Query('exercise_type') exerciseType?: string) {
    return this.speakingService.getAllSpeakingExercises(exerciseType);
  }

  @Get('speaking/exercises/:id')
  async getSpeakingExerciseById(@Param('id') id: string) {
    return this.speakingService.getSpeakingExerciseById(id);
  }

  @Post('speaking/attempts/submit/:userId')
  async submitSpeakingAttempt(@Param('userId') userId: string, @Body() dto: SubmitSpeakingAttemptDto) {
    return this.speakingService.submitSpeakingAttempt(userId, dto);
  }

  // ============================================================================
  // WRITING
  // ============================================================================
  @Post('writing/exercises')
  async createWritingExercise(@Body() dto: CreateWritingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.writingService.createWritingExercise(dto, creatorId);
  }

  @Get('writing/exercises')
  async getAllWritingExercises(@Query('writing_level') writingLevel?: string, @Query('exercise_type') exerciseType?: string) {
    return this.writingService.getAllWritingExercises(writingLevel, exerciseType);
  }

  @Get('writing/exercises/:id')
  async getWritingExerciseById(@Param('id') id: string) {
    return this.writingService.getWritingExerciseById(id);
  }

  @Post('writing/submissions/submit/:userId')
  async submitWritingSubmission(@Param('userId') userId: string, @Body() dto: SubmitWritingSubmissionDto) {
    return this.writingService.submitWritingSubmission(userId, dto);
  }

  // ============================================================================
  // DAILY JOURNAL
  // ============================================================================
  @Get('writing/journal/daily-prompt')
  async getDailyJournalPrompt() {
    return this.journalService.getDailyJournalPrompt();
  }

  @Post('writing/journal/submit/:userId')
  async submitDailyJournal(@Param('userId') userId: string, @Body() dto: SubmitDailyJournalDto) {
    return this.journalService.submitDailyJournal(userId, dto);
  }

  @Get('writing/journal/history/:userId')
  async getDailyJournalHistory(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.journalService.getDailyJournalHistory(userId, limit ? Number(limit) : 30);
  }

  // ============================================================================
  // USER PROFILE
  // ============================================================================
  @Get('profile/my/:userId')
  async getUserPracticeProfile(@Param('userId') userId: string) {
    return this.journalService.getUserPracticeProfile(userId);
  }
}
