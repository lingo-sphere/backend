import { AiPerformanceService } from './services/ai-performance.service';
// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ AI gia sư và đánh giá học tập.

import { AiAuditService } from './services/ai-audit.service';
import { PracticeAnalysisQuotaService } from './services/practice-analysis-quota.service';
import { AzureSpeechUsageService } from './services/azure-speech-usage.service';
import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';
import { AiTranslationService } from '@apps/ai-service/src/services/ai-translation.service';
import { AiChatService } from '@apps/ai-service/src/services/ai-chat.service';
import { AiLearningProfileService } from '@apps/ai-service/src/services/ai-learning-profile.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { VocabularyGenerationService } from '@apps/ai-service/src/services/vocabulary-generation.service';
import { GenerateAiDto } from '@apps/ai-service/src/dto/generate-ai.dto';
import { WRITING_GRADING_VERSION, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';
import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION } from '@libs/common/src/utils/speaking-calibration.util';
import { EvaluateSubmissionDto, ExplainTestErrorsDto, TeacherGenerateQuizDto, GenerateTopicQuestionsDto, DiagnoseWeaknessesDto } from '@apps/ai-service/src/dto/ai-evaluation.dto';
import { TranslateTextDto } from '@apps/ai-service/src/dto/ai-translation.dto';
import { CreateChatSessionDto, SendChatMessageDto } from '@apps/ai-service/src/dto/ai-chat.dto';
import { CreateAiFeedbackDto } from '@apps/ai-service/src/dto/ai-feedback.dto';
import { CreateAiModelDto, CreateAiPromptDto } from '@apps/ai-service/src/dto/ai-model-prompt.dto';
import {
  GenerateVocabularyContentDto,
  BatchGenerateVocabularyContentDto,
} from '@apps/ai-service/src/dto/vocabulary-generation.dto';

@Controller('ai')
export class AiServiceController {
  @Get('admin/performance-logs')
  performanceLogs(@Query() query: Record<string, string>) { return this.performanceService.list(query); }
  @Post('admin/performance-logs/:executionId/review')
  performanceTeacherReview(@Param('executionId') id: string, @Body() body: any) { return this.performanceService.teacherReview(id, body); }
  @Post('internal/telemetry/workflow')
  recordWorkflow(@Body() body: any) { return body?.status === 'RUNNING' ? this.performanceService.start(body) : this.performanceService.save(body); }

  @Post('internal/submitted-recordings/compact')
  compactSubmittedRecording(@Body() input: any) { return this.evaluationService.compactStoredSpeakingAudio(input); }

  @Get('writing/version')
  writingVersion() {
    return { prompt_version: WRITING_PROMPT_VERSION, grading_version: WRITING_GRADING_VERSION };
  }
  @Get('speaking/version')
  speakingVersion() {
    return { prompt_version: SPEAKING_PROMPT_VERSION, grading_version: SPEAKING_CALIBRATED_GRADING_VERSION };
  }
  constructor(
    private readonly performanceService: AiPerformanceService,
    private readonly aiServiceService: AiServiceService,
    private readonly evaluationService: AiEvaluationService,
    private readonly translationService: AiTranslationService,
    private readonly chatService: AiChatService,
    private readonly learningProfileService: AiLearningProfileService,
    private readonly quotaService: AiQuotaService,
    private readonly vocabularyGenerationService: VocabularyGenerationService,
    private readonly auditService: AiAuditService,
    private readonly azureUsage: AzureSpeechUsageService,
    private readonly practiceAnalysisQuota: PracticeAnalysisQuotaService,
  ) {}

  @Get()
  getHello(): string {
    return this.aiServiceService.getHello();
  }

  @Get('quota/:userId')
  async getUserQuota(@Param('userId') userId: string) {
    return this.quotaService.getUserQuotaStatus(userId);
  }

  @Get('admin/usage-logs')
  usageLogs(@Query() query: Record<string, string>) { return this.auditService.list(query); }

  @Get('admin/azure-speech/usage-logs')
  azureSpeechUsageLogs(@Query() query: Record<string, string>) { return this.azureUsage.list(query); }

  @Post('internal/azure-speech/bind-attempt/:userId')
  bindAzureAttempt(@Param('userId') userId: string, @Body() body: { request_id: string; exercise_id: string; attempt_id: string }) { return this.azureUsage.bindAttempt(userId, body); }

  @Get('analytics/metrics')
  async getAnalyticsMetrics() {
    return this.aiServiceService.getAnalyticsMetrics();
  }

  @Post('generate')
  async generate(@Body() dto: GenerateAiDto) {
    return this.aiServiceService.generateRawText(dto.prompt);
  }

  @Post('chat')
  async chatWithAi(@Body() body: { message?: string; prompt?: string; history?: Array<{ role: string; content: string }>; user_id?: string }) {
    const promptText = body.message ? body.message : (body.prompt ? body.prompt : '');
    const result = await this.aiServiceService.chat(promptText, body.history, body.user_id);
    return {
      response: result.text,
      model: result.model,
      tokens_used: result.tokens_used,
      processing_time_ms: result.processing_time_ms,
      quota: result.quota,
    };
  }

  @Post('chat/:userId')
  async chatWithAiUser(
    @Param('userId') userId: string,
    @Body() body: { message?: string; prompt?: string; history?: Array<{ role: string; content: string }> },
  ) {
    const promptText = body.message ? body.message : (body.prompt ? body.prompt : '');
    const result = await this.aiServiceService.chat(promptText, body.history, userId);
    return {
      response: result.text,
      model: result.model,
      tokens_used: result.tokens_used,
      processing_time_ms: result.processing_time_ms,
      quota: result.quota,
    };
  }

  @Post('evaluations/evaluate/:userId')
  async evaluateSubmission(@Param('userId') userId: string, @Body() dto: EvaluateSubmissionDto) {
    return this.evaluationService.evaluateSubmission(dto, userId);
  }

  @Post(['evaluations/explain-test-errors/:userId', 'evaluations/explain-test-errors'])
  async explainTestErrors(
    @Param('userId') userId: string | undefined,
    @Body() dto: ExplainTestErrorsDto,
    @Headers('x-ai-source-service') sourceHeader?: string,
  ) {
    return this.evaluationService.explainTestErrors(dto, userId, sourceHeader);
  }

  @Post('evaluations/diagnose-weaknesses/:userId')
  async diagnoseWeaknesses(@Param('userId') userId: string, @Body() dto: DiagnoseWeaknessesDto) {
    return this.practiceAnalysisQuota.analyze(userId, dto.request_id,
      { weaknesses: dto.weaknesses, blind_spots_count: dto.blind_spots_count },
      () => this.evaluationService.diagnoseUserWeaknesses(dto, userId));
  }

  @Get('practice-analysis/quota/:userId')
  practiceAnalysisStatus(@Param('userId') userId: string) {
    return this.practiceAnalysisQuota.status(userId);
  }

  @Get('writing/daily-prompt')
  async getDailyJournalPrompt() {
    return this.evaluationService.generateDailyJournalPrompt();
  }

  @Post('teacher/generate-quiz/:userId')
  async generateQuizForTeacher(@Param('userId') userId: string, @Body() dto: TeacherGenerateQuizDto) {
    return this.evaluationService.generateQuizForTeacher(dto, userId);
  }

  @Post('generate-topic-questions/:userId')
  async generateTopicQuestions(@Param('userId') userId: string, @Body() dto: GenerateTopicQuestionsDto) {
    return this.evaluationService.generateTopicQuestions(dto, userId);
  }

  @Get('evaluations/my/:userId')
  async getMyEvaluations(
    @Param('userId') userId: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.evaluationService.getMyEvaluations(userId, Number(limit), Number(page));
  }

  @Post('translations/translate/:userId')
  async translateText(@Param('userId') userId: string, @Body() dto: TranslateTextDto) {
    return this.translationService.translateText(dto, userId);
  }

  @Get('translations/my/:userId')
  async getMyTranslations(@Param('userId') userId: string) {
    return this.translationService.getMyTranslations(userId);
  }

  @Post('chat/sessions/:userId')
  async createChatSession(@Param('userId') userId: string, @Body() dto: CreateChatSessionDto) {
    return this.chatService.createSession(dto, userId);
  }

  @Get('chat/sessions/my/:userId')
  async getMyChatSessions(@Param('userId') userId: string) {
    return this.chatService.getMySessions(userId);
  }

  @Post('chat/sessions/messages/:userId')
  async sendChatMessage(@Param('userId') userId: string, @Body() dto: SendChatMessageDto) {
    return this.chatService.sendMessage(dto, userId);
  }

  @Get('chat/sessions/:id/messages/:userId')
  async getSessionMessages(@Param('id') sessionId: string, @Param('userId') userId: string) {
    return this.chatService.getSessionMessages(sessionId, userId);
  }

  @Get('learning-profile/my/:userId')
  async getMyLearningProfile(@Param('userId') userId: string) {
    return this.learningProfileService.getMyProfile(userId);
  }

  @Get('quotas/my/:userId')
  async getMyQuota(@Param('userId') userId: string) {
    return this.quotaService.getOrCreateUserQuota(userId);
  }

  @Post('feedback/:userId')
  async submitFeedback(@Param('userId') userId: string, @Body() dto: CreateAiFeedbackDto) {
    return this.aiServiceService.submitFeedback(dto, userId);
  }

  @Get('models')
  async getModels() {
    return this.aiServiceService.getModels();
  }

  @Post('models')
  async createModel(@Body() dto: CreateAiModelDto) {
    return this.aiServiceService.createModel(dto);
  }

  @Get('prompts')
  async getPrompts() {
    return this.aiServiceService.getPrompts();
  }

  @Post('prompts')
  async createPrompt(@Body() dto: CreateAiPromptDto) {
    return this.aiServiceService.createPrompt(dto);
  }

  @Get('admin/config/provider')
  async getProviderConfig() {
    return this.aiServiceService.getProviderConfig();
  }

  @Put('admin/config/provider')
  async updateProviderConfig(@Body() body: { provider: 'gemini' | 'groq'; admin_id?: string }) {
    return this.aiServiceService.updateProviderConfig(body.provider, body.admin_id);
  }

  @Get('internal/user-limits/:userId')
  async getInternalUserLimits(@Param('userId') userId: string) {
    return this.quotaService.getInternalUserLimits(userId);
  }

  @Get('admin/config/free-limits')
  async getFreeTierLimits() {
    return this.quotaService.getFreeTierLimits();
  }

  @Put('admin/config/free-limits')
  async updateFreeTierLimits(@Body() body: { chat_quota_daily?: number; translation_quota_daily?: number; speaking_quota_daily?: number; writing_quota_daily?: number; listening_quota_daily?: number; reading_quota_daily?: number; grammar_quota_daily?: number; ipa_quota_daily?: number; diagnosis_quota_daily?: number; chat_messages_limit?: number; context_token_limit?: number; translation_quota_monthly?: number; evaluation_quota_monthly?: number; free_owned_decks_limit?: number; free_saved_decks_limit?: number; admin_id?: string }) {
    return this.quotaService.updateFreeTierLimits(body, body.admin_id);
  }

  @Get('admin/users/:userId/quota')
  async getAdminUserQuota(@Param('userId') userId: string) {
    return this.quotaService.getUserQuotaForAdmin(userId);
  }

  @Put('admin/users/:userId/quota')
  async updateAdminUserQuota(
    @Param('userId') userId: string,
    @Body() body: { chat_quota_daily?: number; translation_quota_daily?: number; speaking_quota_daily?: number; writing_quota_daily?: number; listening_quota_daily?: number; reading_quota_daily?: number; grammar_quota_daily?: number; ipa_quota_daily?: number; diagnosis_quota_daily?: number; owned_decks_limit?: number; saved_decks_limit?: number; chat_messages_limit?: number; context_token_limit?: number; translation_quota_monthly?: number; evaluation_quota_monthly?: number; is_suspended?: boolean },
  ) {
    return this.quotaService.updateUserQuotaForAdmin(userId, body);
  }

  @Post('admin/users/:userId/quota/reset')
  async resetUserQuota(@Param('userId') userId: string) {
    return this.quotaService.resetUserQuota(userId);
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.aiServiceService.resetUserData(userId);
  }

  @Post('admin/quotas/reset-all')
  async resetAllQuotas() {
    return this.quotaService.resetAllUsersQuota();
  }

  // ==================== VOCABULARY CONTENT GENERATION ====================

  /**
   * Generate vocabulary content (meanings, definitions, examples) for a word
   * Called by Vocabulary Service via HTTP or RabbitMQ
   */
  @Post('vocabulary/generate')
  async generateVocabularyContent(@Body() dto: GenerateVocabularyContentDto) {
    return this.vocabularyGenerationService.generateVocabularyContent(dto);
  }

  /**
   * Batch generate vocabulary content for multiple words
   */
  @Post('vocabulary/generate/batch')
  async batchGenerateVocabularyContent(@Body() dto: BatchGenerateVocabularyContentDto) {
    return this.vocabularyGenerationService.batchGenerateVocabularyContent(dto);
  }
}

