import { PracticeDailyLimitService } from './modules/core/services/practice-daily-limit.service';
import { VocabularyStatsConsumer } from './modules/core/services/vocabulary-stats.consumer';
import { SaveGrammarDraftDto } from './modules/core/dto/grammar-practice.dto';
import { ReadingSessionsService } from './modules/core/services/reading-sessions.service';
import { ReadingExplanationService } from './modules/core/services/reading-explanation.service';
import { StartReadingSessionDto, SaveReadingDraftDto, ReadingHistoryQueryDto } from './modules/core/dto/reading-session.dto';
import { SpeakingSessionDto, SpeakingTakeDto } from './modules/core/dto/speaking-session.dto';
// Controller xử lý API cho practice-service bao gồm 4 kỹ năng, SRS và Sổ tay lỗi sai.

import { Body, Controller, Get, Param, Post, Put, Query, Delete, UseInterceptors, UploadedFile } from '@nestjs/common';
import { PracticeServiceService } from './practice-service.service';
import { ReadingPracticeService } from './modules/core/services/reading-practice.service';
import { PronunciationPracticeService } from './modules/pronunciation/services/pronunciation-practice.service';
import { ContextService } from './modules/taxonomy/services/context.service';
import { MistakeService } from './modules/mistakes/services/mistake.service';
import { SrsService } from './modules/srs/services/srs.service';
import { ListeningPracticeService } from './modules/core/services/listening-practice.service';
import { SpeakingPracticeService } from './modules/core/services/speaking-practice.service';
import { SpeakingVocabularyService } from './modules/core/services/speaking-vocabulary.service';
import { SpeakingGrammarService } from './modules/core/services/speaking-grammar.service';
import { StartSpeakingGrammarDto } from './modules/core/dto/speaking-grammar.dto';
import { SaveSpeakingVocabularyDto, SpeakingVocabularyQueryDto } from './modules/core/dto/speaking-vocabulary.dto';
import { WritingPracticeService } from './modules/core/services/writing-practice.service';
import { UserPracticeProfileService } from './modules/core/services/user-practice-profile.service';
import { UserSkillDailyService } from './modules/core/services/user-skill-daily.service';
import { UserWeaknessService } from './modules/core/services/user-weakness.service';
import { PracticeAnalyticsService } from './modules/core/services/practice-analytics.service';
import { CrossSkillInsightsService } from './modules/core/services/cross-skill-insights.service';
import { FileInterceptor } from '@nestjs/platform-express';

import { CreateSrsItemDto, SubmitSrsReviewDto } from './modules/srs/dto/spaced-repetition.dto';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from './modules/core/dto/listening-exercise.dto';
import { CreateListeningPart1Dto, QueryPart1Dto } from './modules/core/dto/listening-part1.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from './modules/core/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from './modules/core/dto/writing-exercise.dto';
import { CreateReadingPassageDto, CreateReadingQuestionDto, SubmitReadingAttemptDto } from './modules/core/dto/reading.dto';
import { CreatePronunciationExerciseDto, SubmitPronunciationAttemptDto } from './modules/pronunciation/dto/pronunciation.dto';
import { ListeningSessionService } from './modules/core/services/listening-session.service';
import { ListeningPart1Service } from './modules/core/services/listening-part1.service';
import { ListeningPart2Service } from './modules/core/services/listening-part2.service';
import { ListeningPart3Service } from './modules/core/services/listening-part3.service';
import { ListeningPart4Service } from './modules/core/services/listening-part4.service';
import { GrammarPracticeService } from './modules/core/services/grammar-practice.service';
import {
  CreateListeningSessionDto,
  SubmitListeningAnswerDto,
  SubmitListeningSessionDto,
} from './modules/core/dto/listening-session.dto';
import {
  CreateGrammarSessionDto,
  SubmitGrammarAnswerDto,
  SubmitGrammarSessionDto,
} from './modules/core/dto/grammar-practice.dto';
import {
  CreatePart2SessionDto,
  SubmitPart2AnswerDto,
  SubmitPart2SessionDto,
  CreateQuestionResponseDto,
  QueryQuestionResponsesDto,
} from './modules/core/dto/listening-part2.dto';
import {
  CreatePart3SessionDto,
  SubmitPart3AnswerDto,
  SubmitPart3SessionDto,
  CreateConversationDto,
  QueryConversationsDto,
} from './modules/core/dto/listening-part3.dto';
import {
  CreatePart4SessionDto,
  SubmitPart4AnswerDto,
  SubmitPart4SessionDto,
  CreateTalkDto,
  QueryTalksDto,
} from './modules/core/dto/listening-part4.dto';
import { ListeningDictationService } from './modules/core/services/listening-dictation.service';
import {
  CreateDictationDto,
  ParseAudioDto,
  CreateDictationSessionDto,
  SubmitSegmentAnswerDto,
  SubmitDictationDto,
  QueryDictationsDto,
  CheckDictationBlankDto,
} from './modules/core/dto/dictation.dto';
import { CreatePracticeContextDto, UpdatePracticeContextDto, ReorderContextsDto } from './modules/taxonomy/dto/context.dto';

@Controller('practice')
export class PracticeServiceController {
  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    private readonly readingSessions: ReadingSessionsService,
    private readonly readingExplanations: ReadingExplanationService,
    private readonly practiceService: PracticeServiceService,
    private readonly readingService: ReadingPracticeService,
    private readonly pronunciationService: PronunciationPracticeService,
    private readonly contextService: ContextService,
    private readonly mistakeService: MistakeService,
    private readonly srsService: SrsService,
    private readonly listeningService: ListeningPracticeService,
    private readonly speakingService: SpeakingPracticeService,
    private readonly speakingVocabulary: SpeakingVocabularyService,
    private readonly speakingGrammar: SpeakingGrammarService,
    private readonly writingService: WritingPracticeService,
    private readonly listeningSessionService: ListeningSessionService,
    private readonly listeningPart1Service: ListeningPart1Service,
    private readonly listeningPart2Service: ListeningPart2Service,
    private readonly listeningPart3Service: ListeningPart3Service,
    private readonly listeningPart4Service: ListeningPart4Service,
    private readonly listeningDictationService: ListeningDictationService,
    private readonly grammarPracticeService: GrammarPracticeService,
    private readonly profileService: UserPracticeProfileService,
    private readonly vocabularyStats: VocabularyStatsConsumer,
    private readonly dailyService: UserSkillDailyService,
    private readonly weaknessService: UserWeaknessService,
    private readonly analyticsService: PracticeAnalyticsService,
    private readonly crossSkillService: CrossSkillInsightsService,
  ) { }

  @Get('daily-limits/:userId')
  getDailyLimits(@Param('userId') userId: string) { return this.dailyLimits.status(userId); }

  @Post('admin/daily-limits/:userId/reset')
  resetUserDailyLimits(@Param('userId') userId: string) { return this.dailyLimits.resetUser(userId); }

  @Post('admin/daily-limits/reset-all')
  resetAllDailyLimits() { return this.dailyLimits.resetAll(); }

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
    @Query('grammar_knowledge_id') grammarKnowledgeId?: string,
    @Query('reading_type') readingType?: string,
    @Query('difficulty_level') difficultyLevel?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.readingService.getAllPassages({ context_id: contextId, grammar_knowledge_id: grammarKnowledgeId, reading_type: readingType, difficulty_level: difficultyLevel, cefr_level: cefrLevel, limit, page });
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

  @Post('reading/sessions/:userId')
  startReadingSession(@Param('userId') userId: string, @Body() dto: StartReadingSessionDto) { return this.readingSessions.start(userId, dto); }
  @Get('reading/sessions/active/:userId')
  activeReadingSessions(@Param('userId') userId: string) { return this.readingSessions.active(userId); }
  @Get('reading/sessions/:id/:userId')
  getReadingSession(@Param('userId') userId: string, @Param('id') id: string) { return this.readingSessions.get(userId, id); }
  @Put('reading/sessions/:id/:userId')
  saveReadingDraft(@Param('userId') userId: string, @Param('id') id: string, @Body() dto: SaveReadingDraftDto) { return this.readingSessions.draft(userId, id, dto); }
  @Get('reading/attempt-review/:id/:userId')
  reviewReadingAttempt(@Param('userId') userId: string, @Param('id') id: string) { return this.readingSessions.review(userId, id); }
  @Post('reading/ai-explanation/:id/retry/:userId')
  retryReadingExplanation(@Param('userId') userId: string, @Param('id') id: string) { return this.readingExplanations.retry(userId, id); }

  @Post('reading/attempts/:userId')
  async submitReadingAttempt(@Param('userId') userId: string, @Body() dto: SubmitReadingAttemptDto) {
    return this.readingService.submitAttempt(userId, dto);
  }

  @Get('reading/attempts/:userId')
  async getReadingAttemptHistory(@Param('userId') userId: string, @Query() query: ReadingHistoryQueryDto) {
    return this.readingService.getAttemptHistory(userId, query.passage_id, query.limit, query.page, query);
  }

  // ============================================================================
  // READING AI EXPLANATION
  // ============================================================================
  @Get('reading/ai-explanation/:attemptId')
  async getReadingAIExplanation(@Param('attemptId') attemptId: string, @Query('userId') userId?: string) {
    const effectiveUserId = userId || '';
    return this.readingService.getAIExplanation(effectiveUserId, attemptId);
  }

  @Get('reading/ai-explanations/:userId')
  async getMyReadingAIExplanations(
    @Param('userId') userId: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.readingService.getAIExplanationHistory(userId, limit || 10, page || 1);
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

  @Get('pronunciation/phoneme-mastery/:userId')
  async getPhonemeMastery(@Param('userId') userId: string) {
    return this.pronunciationService.getPhonemeMastery(userId);
  }

  @Get('pronunciation/recommendations/:userId')
  async getPronunciationRecommendations(@Param('userId') userId: string) {
    return this.pronunciationService.getRecommendations(userId);
  }

  @Get('pronunciation/analytics/:userId')
  async getPronunciationAnalytics(@Param('userId') userId: string, @Query('period') period?: string) {
    return this.pronunciationService.getPhonemeAnalytics(userId, period);
  }

  @Get('pronunciation/session/:userId')
  async getPronunciationPracticeSession(
    @Param('userId') userId: string,
    @Query('phoneme') phoneme?: string,
    @Query('mode') mode?: string,
    @Query('size') size?: number,
  ) {
    return this.pronunciationService.generatePracticeSession(userId, { phoneme, mode, size });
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
  async getAllContexts(
    @Query('parent_id') parentId?: string,
    @Query('level') level?: string,
    @Query('is_selectable') is_selectable?: string,
    @Query('include_disabled') include_disabled?: string,
    @Query('status') status?: string,
    @Query('sort') sort?: string,
    @Query('domain') domain?: string,
    @Query('reading_type') readingType?: string,
  ) {
    const levelNum = level !== undefined && level !== '' ? parseInt(level, 10) : undefined;
    const selectable = is_selectable === 'true' ? true : is_selectable === 'false' ? false : undefined;
    const includeDisabled = include_disabled === 'true';
    return this.contextService.getAllContexts({
      parent_id: parentId,
      level: levelNum,
      is_selectable: selectable,
      include_disabled: includeDisabled,
      status,
      sort,
      domain,
      reading_type: readingType,
    });
  }

  @Get('contexts/tree')
  async getContextTree() {
    return this.contextService.getContextTree();
  }

  @Post('contexts')
  async createContext(@Body() dto: CreatePracticeContextDto) {
    return this.contextService.createContext(dto as any);
  }

  @Put('contexts/reorder')
  async reorderContexts(@Body() dto: ReorderContextsDto) {
    return this.contextService.reorderContexts(dto.items);
  }

  @Put('contexts/:id')
  async updateContext(@Param('id') id: string, @Body() dto: UpdatePracticeContextDto) {
    return this.contextService.updateContext(id, dto as any);
  }

  @Delete('contexts/:id')
  async deleteContext(@Param('id') id: string) {
    return this.contextService.deleteContext(id);
  }

  @Get('contexts/search')
  async searchContexts(
    @Query('q') query?: string,
    @Query('domain') domain?: string,
    @Query('limit') limit?: string,
  ) {
    if (!query) return [];
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.contextService.searchContexts(query, { limit: limitNum, domain });
  }

  @Get('contexts/listening-stats')
  async getListeningContextStats() {
    return this.contextService.getListeningContextStats();
  }

  @Get('contexts/selectable')
  async getSelectableContexts() {
    return this.contextService.getSelectableContexts();
  }

  @Get('contexts/:id/children')
  async getContextChildren(@Param('id') id: string) {
    return this.contextService.getContextChildren(id);
  }

  @Get('contexts/:id/breadcrumb')
  async getContextBreadcrumb(@Param('id') id: string) {
    return this.contextService.getContextBreadcrumb(id);
  }

  @Get('contexts/:id')
  async getContextById(@Param('id') id: string) {
    return this.contextService.getContextById(id);
  }

  // ============================================================================
  // GRAMMAR KNOWLEDGE & PRACTICE
  // ============================================================================
  @Get('grammar')
  async getAllGrammarKnowledge(@Query('category') category?: string, @Query('parent_id') parentId?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.contextService.getAllGrammarKnowledge({ category, parent_id: parentId, cefr_level: cefrLevel });
  }

  @Get('grammar/levels')
  async getGrammarLevels(@Query('userId') userId?: string) {
    return this.grammarPracticeService.getGrammarLevels(userId);
  }

  @Get('grammar/topics')
  async getGrammarTopics(
    @Query('level') level?: string,
    @Query('userId') userId?: string,
    @Query('context_id') contextId?: string,
  ) {
    return this.grammarPracticeService.getGrammarTopics(level, userId, contextId);
  }

  @Post('grammar/sessions')
  async createGrammarSession(@Body() dto: CreateGrammarSessionDto, @Query('userId') userId?: string) {
    return this.grammarPracticeService.createSession(userId, dto);
  }

  @Post('grammar/sessions/answer')
  async submitGrammarAnswer(@Body() dto: SubmitGrammarAnswerDto, @Query('userId') userId?: string) {
    return this.grammarPracticeService.submitAnswer(userId, dto);
  }

  @Post('grammar/sessions/submit')
  async submitGrammarSession(@Body() dto: SubmitGrammarSessionDto, @Query('userId') userId?: string) {
    return this.grammarPracticeService.submitSession(userId, dto);
  }

  @Get('grammar/sessions')
  async getGrammarSessions(
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('status') status?: string,
    @Query('level') level?: string,
    @Query('period') period?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    const pageNum = page ? parseInt(page, 10) : 1;
    return this.grammarPracticeService.getGrammarSessions(userId, limitNum, pageNum, status, level, period);
  }

  @Get('grammar/sessions/:id')
  getGrammarSession(@Param('id') id: string, @Query('userId') userId: string) { return this.grammarPracticeService.getSession(userId, id); }
  @Put('grammar/sessions/:id')
  saveGrammarDraft(@Param('id') id: string, @Body() dto: SaveGrammarDraftDto, @Query('userId') userId: string) { return this.grammarPracticeService.saveDraft(userId, id, dto); }

  @Get('grammar/tree')
  async getGrammarTree() {
    return this.contextService.getGrammarTree();
  }

  @Get('grammar/search')
  async searchGrammar(@Query('q') query: string) {
    return this.contextService.searchGrammar(query);
  }

  @Get('grammar/category/:category')
  async getGrammarByCategory(@Param('category') category: string) {
    return this.contextService.getGrammarByCategory(category);
  }

  @Get('grammar/:code')
  async getGrammarByCode(@Param('code') code: string) {
    return this.contextService.getGrammarByCode(code);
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

  @Post('internal/course-mistakes/sync')
  async syncCourseMistakes(@Body() body: any) {
    return this.mistakeService.syncCourseMistakes(body);
  }

  @Post('internal/exam-mistakes/sync')
  async syncExamMistakes(@Body() body: any) {
    return this.mistakeService.syncExamMistakes(body);
  }

  @Post('mistakes/record-batch/:userId')
  async recordBatchMistakes(
    @Param('userId') userId: string,
    @Body() body: { mistakes?: Array<Record<string, unknown>> },
  ) {
    return this.mistakeService.recordBatchMistakes(userId, (body.mistakes as any) || []);
  }

  @Post('mistakes/record/:userId')
  async recordSingleMistake(
    @Param('userId') userId: string,
    @Body() body: any,
  ) {
    return this.mistakeService.createMistake({
      ...body,
      user_id: userId,
    });
  }

  @Post('mistakes/record')
  async recordSingleMistakeNoParam(
    @Query('userId') userId: string,
    @Body() body: any,
  ) {
    return this.mistakeService.createMistake({
      ...body,
      user_id: userId || body.user_id,
    });
  }

  @Get('mistakes/my/:userId')
  async getMyMistakes(
    @Param('userId') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('tag') tag?: string,
    @Query('topic') topic?: string,
    @Query('topics') topics?: string,
    @Query('domain') domain?: string,
    @Query('is_due') is_due?: string,
    @Query('due_only') due_only?: string,
  ) {
    return this.mistakeService.getMyMistakes(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
      tag,
      topic,
      topics,
      domain,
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

  /**
   * Submit mistake review with SERVER-SIDE GRADING
   *
   * @deprecated Use /practice/mistakes/:mistakeId/submit-review/:userId instead
   *
   * SECURITY: Server tự chấm điểm từ PracticeItem.question_data.correct_answer
   * KHÔNG tin is_correct từ client
   */
  @Post('mistakes/:mistakeId/submit-review/:userId')
  async submitMistakeReview(
    @Param('userId') userId: string,
    @Param('mistakeId') mistakeId: string,
    @Body() body: { user_answer: string },
  ) {
    return this.mistakeService.submitMistakeReview(userId, mistakeId, body.user_answer);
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
  async getAllListeningExercises(
    @Query('difficulty') difficulty?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.listeningService.getAllListeningExercises(difficulty, undefined, pageNum, limitNum);
  }

  @Get('listening/practice-items')
  async getAllListeningPracticeItems(
    @Query('difficulty') difficulty?: string,
    @Query('contextId') contextId?: string | string[],
    @Query('cefrLevel') cefrLevel?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    // Convert contextId to array - handle both single value and comma-separated
    let contextIds: string[] | undefined;
    if (contextId) {
      if (Array.isArray(contextId)) {
        contextIds = contextId;
      } else if (contextId.includes(',')) {
        // Comma-separated string from frontend
        contextIds = contextId.split(',');
      } else {
        contextIds = [contextId];
      }
    }
    return this.listeningService.getAllListeningPracticeItems(difficulty, contextIds, cefrLevel, pageNum, limitNum);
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
  // LISTENING PART 1 - Picture Description
  // ============================================================================
  @Post('listening/part1')
  @UseInterceptors(FileInterceptor('image'))
  async createListeningPart1(
    @UploadedFile() file: any,
    @Body() dto: CreateListeningPart1Dto,
    @Query('creatorId') creatorId?: string,
  ) {
    return this.listeningPart1Service.createPart1(dto, file?.buffer, file?.originalname, creatorId);
  }

  @Get('listening/part1')
  async getAllPart1Exercises(@Query() query: QueryPart1Dto) {
    return this.listeningPart1Service.getAllPart1Questions(query);
  }

  @Get('listening/part1/:id')
  async getPart1ById(@Param('id') id: string) {
    return this.listeningPart1Service.getPart1ById(id);
  }

  // ============================================================================
  // LISTENING PART 1 SESSION
  // ============================================================================
  @Post('listening/part1/sessions')
  async createPart1Session(@Body() dto: any, @Query('userId') userId?: string) {
    return this.listeningPart1Service.createSession(userId, dto);
  }

  @Get('listening/part1/sessions/:sessionId')
  async getPart1Session(@Param('sessionId') sessionId: string, @Query('userId') userId?: string) {
    return this.listeningPart1Service.getSession(sessionId, userId);
  }

  @Post('listening/part1/sessions/answer')
  async submitPart1Answer(@Body() dto: any, @Query('userId') userId?: string) {
    return this.listeningPart1Service.submitAnswer(userId, dto);
  }

  @Post('listening/part1/sessions/submit')
  async submitPart1Session(@Body() dto: any, @Query('userId') userId?: string) {
    return this.listeningPart1Service.submitSession(userId, dto);
  }

  // ============================================================================
  // LISTENING SESSION (Legacy - Part 1, 6 câu)
  // ============================================================================
  @Post('listening/sessions')
  async createListeningSession(@Body() dto: CreateListeningSessionDto, @Query('userId') userId?: string) {
    return this.listeningSessionService.createSession(userId, dto);
  }

  @Get('listening/sessions/:sessionId')
  async getListeningSession(@Param('sessionId') sessionId: string, @Query('userId') userId: string) {
    return this.listeningSessionService.getSession(sessionId, userId);
  }

  @Post('listening/sessions/answer')
  async submitListeningAnswer(@Body() dto: SubmitListeningAnswerDto, @Query('userId') userId: string) {
    return this.listeningSessionService.submitAnswer(userId, dto);
  }

  @Post('listening/sessions/submit')
  async submitListeningSession(@Body() dto: SubmitListeningSessionDto, @Query('userId') userId: string) {
    return this.listeningSessionService.submitSession(userId, dto);
  }

  @Get('listening/sessions/:sessionId/result')
  async getListeningSessionResult(@Param('sessionId') sessionId: string, @Query('userId') userId: string) {
    return this.listeningSessionService.getResult(sessionId, userId);
  }

  @Get('listening/sessions')
  async getListeningSessions(
    @Query('userId') userId?: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    const effectiveUserId = userId || '';
    const parsedLimit = Number(limit);
    const parsedPage = Number(page);
    const safeLimit = Math.min(
      100,
      Math.max(1, Math.floor((Number.isFinite(parsedLimit) ? parsedLimit : 10) || 10)),
    );
    const safePage = Math.max(
      1,
      Math.floor((Number.isFinite(parsedPage) ? parsedPage : 1) || 1),
    );
    return this.listeningSessionService.getListeningSessions(
      effectiveUserId,
      safeLimit,
      safePage,
    );
  }

  // ============================================================================
  // LISTENING PART 2 - Question Response
  // ============================================================================
  @Post('listening/part2/questions')
  async createPart2Question(@Body() dto: CreateQuestionResponseDto, @Query('creatorId') creatorId?: string) {
    return this.listeningPart2Service.createQuestionResponse(dto, creatorId);
  }

  @Get('listening/part2/questions')
  async getAllPart2Questions(@Query() query: QueryQuestionResponsesDto) {
    return this.listeningPart2Service.getAllQuestionResponses(query);
  }

  @Get('listening/part2/questions/:id')
  async getPart2QuestionById(@Param('id') id: string) {
    return this.listeningPart2Service.getQuestionResponseById(id);
  }

  @Post('listening/part2/sessions')
  async createPart2Session(@Body() dto: CreatePart2SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart2Service.createSession(userId, dto);
  }

  @Get('listening/part2/sessions/:sessionId')
  async getPart2Session(@Param('sessionId') sessionId: string, @Query('userId') userId?: string) {
    return this.listeningPart2Service.getSession(sessionId, userId);
  }

  @Post('listening/part2/sessions/answer')
  async submitPart2Answer(@Body() dto: SubmitPart2AnswerDto, @Query('userId') userId?: string) {
    return this.listeningPart2Service.submitAnswer(userId, dto);
  }

  @Post('listening/part2/sessions/submit')
  async submitPart2Session(@Body() dto: SubmitPart2SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart2Service.submitSession(userId, dto);
  }

  // ============================================================================
  // LISTENING PART 3 - Short Conversations
  // ============================================================================
  @Post('listening/part3/conversations')
  async createPart3Conversation(@Body() dto: CreateConversationDto, @Query('creatorId') creatorId?: string) {
    return this.listeningPart3Service.createConversation(dto, creatorId);
  }

  @Get('listening/part3/conversations')
  async getAllPart3Conversations(@Query() query: QueryConversationsDto) {
    return this.listeningPart3Service.getAllConversations(query);
  }

  @Get('listening/part3/conversations/:id')
  async getPart3ConversationById(@Param('id') id: string) {
    return this.listeningPart3Service.getConversationById(id);
  }

  @Post('listening/part3/sessions')
  async createPart3Session(@Body() dto: CreatePart3SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart3Service.createSession(userId, dto);
  }

  @Get('listening/part3/sessions/:sessionId')
  async getPart3Session(@Param('sessionId') sessionId: string, @Query('userId') userId?: string) {
    return this.listeningPart3Service.getSession(sessionId, userId);
  }

  @Post('listening/part3/sessions/answer')
  async submitPart3Answer(@Body() dto: SubmitPart3AnswerDto, @Query('userId') userId?: string) {
    return this.listeningPart3Service.submitAnswer(userId, dto);
  }

  @Post('listening/part3/sessions/replay')
  async replayPart3Conversation(@Body() dto: any, @Query('userId') userId?: string) {
    return this.listeningPart3Service.replayConversation(dto, userId);
  }

  @Post('listening/part3/sessions/submit')
  async submitPart3Session(@Body() dto: SubmitPart3SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart3Service.submitSession(userId, dto);
  }

  // ============================================================================
  // LISTENING PART 4 - Short Talks
  // ============================================================================
  @Post('listening/part4/talks')
  async createPart4Talk(@Body() dto: CreateTalkDto, @Query('creatorId') creatorId?: string) {
    return this.listeningPart4Service.createTalk(dto, creatorId);
  }

  @Get('listening/part4/talks')
  async getAllPart4Talks(@Query() query: QueryTalksDto) {
    return this.listeningPart4Service.getAllTalks(query);
  }

  @Get('listening/part4/talks/:id')
  async getPart4TalkById(@Param('id') id: string) {
    return this.listeningPart4Service.getTalkById(id);
  }

  @Post('listening/part4/sessions')
  async createPart4Session(@Body() dto: CreatePart4SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart4Service.createSession(userId, dto);
  }

  @Get('listening/part4/sessions/:sessionId')
  async getPart4Session(@Param('sessionId') sessionId: string, @Query('userId') userId?: string) {
    return this.listeningPart4Service.getSession(sessionId, userId);
  }

  @Post('listening/part4/sessions/answer')
  async submitPart4Answer(@Body() dto: SubmitPart4AnswerDto, @Query('userId') userId?: string) {
    return this.listeningPart4Service.submitAnswer(userId, dto);
  }

  @Post('listening/part4/sessions/replay')
  async replayPart4Talk(@Body() dto: any, @Query('userId') userId?: string) {
    return this.listeningPart4Service.replayTalk(dto, userId);
  }

  @Post('listening/part4/sessions/submit')
  async submitPart4Session(@Body() dto: SubmitPart4SessionDto, @Query('userId') userId?: string) {
    return this.listeningPart4Service.submitSession(userId, dto);
  }

  // ============================================================================
  // LISTENING DICTATION (Long audio exercises)
  // ============================================================================
  @Post('dictation/exercises')
  async createDictation(@Body() dto: CreateDictationDto, @Query('creatorId') creatorId?: string) {
    return this.listeningDictationService.createDictation(dto, creatorId);
  }

  @Post('dictation/parse-audio')
  async parseAudio(@Body() dto: ParseAudioDto) {
    return this.listeningDictationService.parseAudio(dto);
  }

  @Get('dictation/exercises')
  async getAllDictations(@Query() query: QueryDictationsDto) {
    return this.listeningDictationService.getAllDictations(query);
  }

  @Get('dictation/exercises/:id')
  async getDictationById(@Param('id') id: string) {
    return this.listeningDictationService.getDictationById(id);
  }

  @Post('dictation/sessions')
  async createDictationSession(@Body() dto: CreateDictationSessionDto, @Query('userId') userId?: string) {
    return this.listeningDictationService.createSession(userId, dto);
  }

  @Get('dictation/sessions/:sessionId')
  async getDictationSession(@Param('sessionId') sessionId: string, @Query('userId') userId?: string) {
    return this.listeningDictationService.getSession(sessionId, userId);
  }

  @Post('dictation/sessions/:attemptId/blank-check')
  async checkDictationBlank(@Param('attemptId') attemptId: string, @Body() dto: CheckDictationBlankDto, @Query('userId') userId?: string) {
    return this.listeningDictationService.checkBlank(userId, attemptId, dto);
  }

  @Post('dictation/sessions/:attemptId/segment')
  async submitDictationSegment(
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitSegmentAnswerDto,
    @Query('userId') userId?: string,
  ) {
    return this.listeningDictationService.submitSegmentAnswer(userId, attemptId, dto);
  }

  @Post('dictation/sessions/:attemptId/replay')
  async replayDictationSegment(
    @Param('attemptId') attemptId: string,
    @Body() dto: { segment_index: number },
    @Query('userId') userId?: string,
  ) {
    return this.listeningDictationService.replaySegment(userId, attemptId, dto);
  }

  @Post('dictation/sessions/:attemptId/hint')
  async useDictationHint(
    @Param('attemptId') attemptId: string,
    @Body() dto: { segment_index: number; blank_index: number },
    @Query('userId') userId?: string,
  ) {
    return this.listeningDictationService.useHint(userId, attemptId, dto);
  }

  @Post('dictation/sessions/:attemptId/submit')
  async submitDictation(
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitDictationDto,
    @Query('userId') userId?: string,
  ) {
    return this.listeningDictationService.submitDictation(userId, attemptId, dto);
  }

  // ============================================================================
  // SPEAKING
  // ============================================================================
  @Post('speaking/exercises')
  async createSpeakingExercise(@Body() dto: CreateSpeakingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.speakingService.createSpeakingExercise(dto, creatorId);
  }

  @Get('speaking/exercises')
  async getAllSpeakingExercises(
    @Query('exercise_type') exerciseType?: string,
    @Query('context_id') contextId?: string,
    @Query('grammar_knowledge_id') grammarKnowledgeId?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('difficulty_level') difficultyLevel?: string,
  ) {
    return this.speakingService.getAllSpeakingExercises(exerciseType, contextId, cefrLevel, difficultyLevel, grammarKnowledgeId);
  }

  @Get('speaking/exercises/:id')
  async getSpeakingExerciseById(@Param('id') id: string) {
    return this.speakingService.getSpeakingExerciseById(id);
  }

  @Post('speaking/sessions/:userId')
  startSpeakingSession(@Param('userId') userId: string, @Body() dto: SpeakingSessionDto) { return this.speakingService.startRecordingSession(userId, dto); }

  @Post('speaking/sessions/:sessionId/takes/:userId')
  reserveSpeakingTake(@Param('userId') userId: string, @Param('sessionId') sessionId: string, @Body() dto: SpeakingTakeDto) { return this.speakingService.reserveRecordingTake(userId, sessionId, dto); }

  @Post('speaking/attempts/submit/:userId')
  async submitSpeakingAttempt(@Param('userId') userId: string, @Body() dto: SubmitSpeakingAttemptDto) {
    return this.speakingService.submitSpeakingAttempt(userId, { ...dto, async_grading: dto.async_grading ?? true });
  }

  @Get('writing/grading/:requestId/user/:userId')
  writingGradingStatus(@Param('userId') userId: string, @Param('requestId') requestId: string) {
    return this.writingService.writingGradingStatus(userId, requestId);
  }

  @Get('speaking/grading/:requestId/user/:userId')
  speakingGradingStatus(@Param('userId') userId: string, @Param('requestId') requestId: string) {
    return this.speakingService.speakingGradingStatus(userId, requestId);
  }

  @Post('speaking/attempts/submit-audio/:userId')
  @UseInterceptors(FileInterceptor('file'))
  async submitSpeakingAudioAttempt(
    @Param('userId') userId: string,
    @UploadedFile() file: any,
    @Body() dto: SubmitSpeakingAttemptDto,
  ) {
    return this.speakingService.submitSpeakingAudioFile(userId, file, { ...dto, async_grading: dto.async_grading ?? true });
  }

  @Get('speaking/attempts/:attemptId/analysis')
  async getSpeakingAnalysisByAttemptId(@Param('attemptId') attemptId: string) {
    return this.speakingService.getSpeakingAnalysisByAttemptId(attemptId);
  }

  @Get('speaking/attempts/:attemptId/vocabulary-source/:userId')
  speakingVocabularySource(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Query() query: SpeakingVocabularyQueryDto) { return this.speakingVocabulary.source(userId, attemptId, query); }

  @Get('speaking/attempts/:attemptId/grammar-remediation/:userId')
  speakingGrammarSource(@Param('userId') userId: string, @Param('attemptId') attemptId: string) { return this.speakingGrammar.source(userId, attemptId); }

  @Post('speaking/attempts/:attemptId/grammar-remediation/:issueId/sessions/:userId')
  startSpeakingGrammar(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Param('issueId') issueId: string, @Body() dto: StartSpeakingGrammarDto) { return this.speakingGrammar.start(userId, attemptId, issueId, dto); }

  @Post('speaking/attempts/:attemptId/vocabulary/:userId')
  saveSpeakingVocabulary(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Body() dto: SaveSpeakingVocabularyDto) { return this.speakingVocabulary.save(userId, attemptId, dto); }

  @Get('writing/submissions/:attemptId/vocabulary-source/:userId')
  writingVocabularySource(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Query() query: SpeakingVocabularyQueryDto) { return this.speakingVocabulary.source(userId, attemptId, query, 'WRITING'); }

  @Get('writing/submissions/:attemptId/grammar-remediation/:userId')
  writingGrammarSource(@Param('userId') userId: string, @Param('attemptId') attemptId: string) { return this.speakingGrammar.source(userId, attemptId, 'WRITING'); }

  @Post('writing/submissions/:attemptId/grammar-remediation/:issueId/sessions/:userId')
  startWritingGrammar(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Param('issueId') issueId: string, @Body() dto: StartSpeakingGrammarDto) { return this.speakingGrammar.start(userId, attemptId, issueId, dto, 'WRITING'); }

  @Post('writing/submissions/:attemptId/vocabulary/:userId')
  saveWritingVocabulary(@Param('userId') userId: string, @Param('attemptId') attemptId: string, @Body() dto: SaveSpeakingVocabularyDto) { return this.speakingVocabulary.save(userId, attemptId, dto, 'WRITING'); }

  @Get('speaking/attempts/user/:userId')
  async getUserSpeakingAttempts(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.speakingService.getUserSpeakingAttempts(userId, limit ? Number(limit) : 20);
  }

  @Get('speaking/attempts/my/:userId')
  async getMySpeakingAttempts(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('sort_by') sortBy?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    const parsedPage = page ? Number(page) : undefined;
    return this.speakingService.getUserSpeakingAttempts(
      userId,
      parsedLimit ?? (parsedPage !== undefined ? 10 : 20),
      parsedPage,
      sortBy,
    );
  }

  @Get('speaking/profile/:userId')
  async getUserSpeakingProfile(@Param('userId') userId: string) {
    return this.speakingService.getUserSpeakingProfile(userId);
  }

  @Get('speaking/mistakes/:userId')
  async getSpeakingMistakesAndRemedials(@Param('userId') userId: string) {
    return this.speakingService.getSpeakingMistakesAndRemedials(userId);
  }

  @Post('speaking/internal/srs/ingest')
  async ingestExternalSpeakingSrs(@Body() body: any) {
    return this.speakingService.ingestExternalSpeakingSrs(body);
  }

  // ============================================================================
  // WRITING
  // ============================================================================
  @Post('writing/exercises')
  async createWritingExercise(@Body() dto: CreateWritingExerciseDto, @Query('creatorId') creatorId?: string) {
    return this.writingService.createWritingExercise(dto, creatorId);
  }

  @Get('writing/exercises')
  async getAllWritingExercises(
    @Query('writing_level') writingLevel?: string,
    @Query('exercise_type') exerciseType?: string,
    @Query('context_id') contextId?: string,
    @Query('grammar_knowledge_id') grammarKnowledgeId?: string,
  ) {
    return this.writingService.getAllWritingExercises(writingLevel, exerciseType, contextId, grammarKnowledgeId);
  }

  // ============================================================================
  // WRITING RECOMMENDATIONS (Option B - Weighted Scoring) - MUST be before /:id
  // ============================================================================

  /**
   * Get personalized writing exercise recommendations
   *
   * Algorithm:
   * 1. Analyze user's submissions → find weakest skills & contexts
   * 2. Score all available exercises using weighted algorithm
   * 3. Return top N recommendations with reason & confidence
   */
  @Get('writing/recommendations/:userId')
  async getWritingRecommendations(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 5;
    return this.writingService.getRecommendations(userId, limitNum);
  }

  @Get('writing/exercises/:id')
  async getWritingExerciseById(@Param('id') id: string) {
    return this.writingService.getWritingExerciseById(id);
  }

  @Post('writing/submissions/submit/:userId')
  async submitWritingSubmission(@Param('userId') userId: string, @Body() dto: SubmitWritingSubmissionDto) {
    return this.writingService.submitWritingSubmission(userId, dto);
  }

  @Get('writing/submissions/my/:userId')
  async getMyWritingSubmissions(
    @Param('userId') userId: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
    @Query('exercise_id') exerciseId?: string,
    @Query('grading_standard') gradingStandard?: string,
    @Query('writing_level') writingLevel?: string,
    @Query('sort_by') sortBy?: string,
  ) {
    return this.writingService.getMySubmissions(userId, limit ? Number(limit) : 20, page ? Number(page) : 1, {
      exerciseId,
      gradingStandard,
      writingLevel,
      sortBy,
    });
  }

  @Get('writing/submissions/:id/comparison')
  async getWritingSubmissionComparison(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.writingService.getSubmissionComparison(id, userId);
  }

  @Get('writing/submissions/:id')
  async getWritingSubmissionById(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.writingService.getSubmissionById(id, userId);
  }

  // ============================================================================
  // USER PRACTICE PROFILE (kept for API Gateway)
  // ============================================================================
  @Get('profile/my/:userId')
  async getUserPracticeProfile(@Param('userId') userId: string) {
    return this.practiceService.getUserPracticeProfile(userId);
  }

  // ============================================================================
  // NEW DASHBOARD API (Restructured)
  // ============================================================================

  /**
   * Get comprehensive dashboard data
   * Returns: skills summary, today's stats, weaknesses, weekly comparison
   */
  @Get('dashboard/:userId')
  async getDashboard(
    @Param('userId') userId: string,
    @Query('period') period?: string,
  ) {
    return this.profileService.getDashboard(userId, period || '7d');
  }

  @Get('dashboard/:userId/analysis-status')
  getAnalysisStatus(@Param('userId') userId: string, @Query('period') period?: string) {
    return this.profileService.getAnalysisStatus(userId,period || '7d');
  }

  @Post('dashboard/:userId/analyze')
  async analyzeDashboard(
    @Param('userId') userId: string,
    @Query('period') period?: string,
    @Body() body?: { period?: string },
  ) {
    return this.profileService.triggerDashboardDiagnosis(userId, period || body?.period || '7d');
  }

  /**
   * Get daily stats for a skill
   */
  @Get('dashboard/:userId/daily')
  async getDailyStats(
    @Param('userId') userId: string,
    @Query('skill') skill?: string,
    @Query('days') days?: string,
    @Query('date') date?: string,
  ) {
    if (date) {
      return this.profileService.getDayDetail(userId, date);
    }
    const daysNum = days ? Number(days) : 30;
    return this.profileService.getCanonicalDailyStats(userId,daysNum,skill);
  }

  /**
   * Get top weaknesses for a user
   */
  @Get('dashboard/:userId/weaknesses')
  async getTopWeaknesses(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('period') period?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.profileService.getCanonicalWeaknesses(userId, limitNum, period || '7d');
  }

  // ============================================================================
  // PRACTICE ANALYTICS (NEW - Phase 1)
  // ============================================================================

  // ============================================================================
  // PRACTICE ANALYTICS (Phase 1-2)
  // ============================================================================

  /**
   * Get all skills stats summary - MUST be before /skill/:skill
   */
  @Get('analytics/:userId/summary')
  async getSkillsSummary(
    @Param('userId') userId: string,
    @Query('period') period?: string,
  ) {
    const skills = ['grammar', 'reading', 'listening', 'speaking', 'writing', 'pronunciation'] as const;
    const results = await Promise.all(
      skills.map(skill => this.analyticsService.getSkillStats(userId, skill, (period as any) || '7d'))
    );

    return {
      period: period || '7d',
      skills: skills.reduce((acc, skill, idx) => {
        acc[skill] = results[idx];
        return acc;
      }, {} as Record<string, any>),
    };
  }

  /**
   * Get skill stats with evidence weight
   * Query params:
   * - period: '7d' | '30d' | '90d' | 'all' (default: '7d')
   * - skill: 'grammar' | 'reading' | 'listening' | 'speaking' | 'writing'
   */
  @Get('analytics/:userId/skill/:skill')
  async getSkillStats(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query('period') period?: string,
  ) {
    return this.analyticsService.getSkillStats(userId, skill as any, (period as any) || '7d');
  }

  /**
   * Get weaknesses analysis for a skill
   */
  @Get('analytics/:userId/skill/:skill/weaknesses')
  async getSkillWeaknesses(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query('period') period?: string,
  ) {
    return this.analyticsService.analyzeWeaknesses(userId, skill as any, (period as any) || '7d');
  }

  /**
   * Get CEFR estimation for a skill
   */
  @Get('analytics/:userId/skill/:skill/cefr')
  async getSkillCEFR(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query('period') period?: string,
  ) {
    return this.analyticsService.estimateCEFR(userId, skill as any, (period as any) || '7d');
  }

  /**
   * Get full skill analysis: stats + weaknesses + CEFR
   */
  @Get('analytics/:userId/skill/:skill/full')
  async getFullSkillAnalysis(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query('period') period?: string,
  ) {
    return this.analyticsService.getFullSkillAnalysis(
      userId,
      skill as any,
      (period as any) || '7d',
    );
  }

  /**
   * Get all weaknesses across all skills
   */
  @Get('analytics/:userId/weaknesses/all')
  async getAllWeaknesses(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('period') period?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.analyticsService.getAllWeaknesses(userId, limitNum, (period as any) || '7d');
  }

  /**
   * Get grammar performance broken down by context
   */
  @Get('analytics/:userId/grammar/context-breakdown')
  async getGrammarContextBreakdown(
    @Param('userId') userId: string,
    @Query('period') period?: string,
  ) {
    return this.analyticsService.getGrammarContextBreakdown(userId, (period as any) || '7d');
  }

  // ============================================================================
  // VOCABULARY ANALYTICS (Phase 3)
  // ============================================================================

  /**
   * Get words needing review - MUST be before /:userId
   */
  @Get('vocabulary/analytics/:userId/due')
  async getWordsNeedingReview(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.srsService.getWordsNeedingReview(userId, limitNum);
  }

  /**
   * Get full vocabulary analytics
   */
  @Get('vocabulary/analytics/:userId')
  async getVocabularyAnalytics(@Param('userId') userId: string) {
    return this.srsService.getVocabularyAnalytics(userId);
  }

  // ============================================================================
  // CROSS-SKILL INSIGHTS (Phase 4)
  // ============================================================================

  /**
   * Get adaptive cross-skill practice recommendations for a user
   */
  @Get('recommendations/:userId')
  async getAdaptiveRecommendations(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 8;
    return this.profileService.getAdaptiveRecommendations(userId, limitNum);
  }

  /**
   * Get cross-skill insights
   */
  @Get('analytics/:userId/insights')
  async getCrossSkillInsights(@Param('userId') userId: string) {
    return this.crossSkillService.analyze(userId);
  }

  // ============================================================================
  // INTERNAL VOCABULARY STATS SYNC
  // ============================================================================

  @Post('internal/vocabulary-stats')
  async syncVocabularyStats(@Body() body: any) {
    await this.vocabularyStats.apply(body);
    return { success: true };
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.practiceService.resetUserData(userId);
  }
}
