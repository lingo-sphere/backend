/**
 * @file writing-practice.service.ts
 * @description Service quản lý bài tập luyện viết
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { WritingExercise, WritingExerciseModel } from '../schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionModel } from '../schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationModel } from '../schemas/writing-ai-evaluation.schema';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '../dto/writing-exercise.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';

export interface AiWritingEvaluationPayload {
  overall_score?: number;
  detailed_feedback?: string;
  strengths?: string[];
  weaknesses?: string[];
  grammar_errors?: Array<{ type?: string; original?: string; correction?: string; explanation?: string }>;
  vocabulary_suggestions?: string[];
  improvement_tips?: string[];
}

@Injectable()
export class WritingPracticeService {
  private readonly logger = new Logger(WritingPracticeService.name);

  constructor(
    @InjectModel(WritingExercise.name) private readonly exerciseModel: WritingExerciseModel,
    @InjectModel(WritingSubmission.name) private readonly submissionModel: WritingSubmissionModel,
    @InjectModel(WritingAiEvaluation.name) private readonly evaluationModel: WritingAiEvaluationModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly profileService: UserPracticeProfileService,
  ) { }

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, description_vi, exercise_type, context_id, context_path,
      grammar_knowledge_id, instruction_en, instruction_vi, prompt_text, prompt_text_vi, prompt_image_id,
      source_text, source_text_vi, word_pool, word_pool_instruction, reference_answer, alternative_answers,
      keywords, target_grammar_structures, rubric, min_words, max_words, difficulty_level, cefr_level } = dto;

    return this.exerciseModel.create({
      title, title_vi, description, description_vi, exercise_type, context_id,
      context_path: context_path || [], grammar_knowledge_id, instruction_en, instruction_vi,
      prompt_text, prompt_text_vi, prompt_image_id, source_text, source_text_vi,
      word_pool: word_pool || [], word_pool_instruction, reference_answer,
      alternative_answers: alternative_answers || [], keywords: keywords || [],
      target_grammar_structures: target_grammar_structures || [],
      rubric: rubric || {}, min_words: min_words || 0, max_words: max_words || 0,
      difficulty_level: difficulty_level || 'MEDIUM', cefr_level: cefr_level || 'B1',
      creator_id: creatorId, status: 'PUBLISHED',
    });
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string, contextId?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (writingLevel) filter.cefr_level = writingLevel;
    if (exerciseType) filter.exercise_type = exerciseType;
    if (contextId) filter.context_id = contextId;
    return this.exerciseModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getWritingExerciseById(id: string) {
    const exercise = await this.exerciseModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài viết ${id}`);
    return exercise;
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    const { exercise_id, session_id, user_content, time_spent_seconds } = dto;
    const exercise = await this.exerciseModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');

    let evaluationResult: any = null;
    try {
      this.logger.log(`[WritingPractice] Initiating AI evaluation for exercise ${exercise_id}, user ${userId}`);
      evaluationResult = await this.discoveryClientService.callService<any>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'PRACTICE',
            source_type: 'WRITING_SUBMISSION',  // ✅ Sửa từ WRITING_EXERCISE
            source_id: exercise_id,
            evaluation_type: 'WRITING',
            input_data: {
              student_submission: user_content,
              task_prompt: exercise.prompt_text || exercise.title || 'Writing Task',
              writing_level: exercise.cefr_level || 'B1',
              exercise_type: exercise.exercise_type || 'TOPIC_WRITING',
              rubric: exercise.rubric || {},
            },
          },
          timeout: 45000,
        },
      );
    } catch (error) {
      this.logger.warn(`AI evaluation call failed: ${error}`);
    }

    const evalOutput = evaluationResult?.output_data || evaluationResult || {};
    const overallScore = evalOutput?.overall_score ?? 0;
    const criteriaScores = evalOutput?.criteria_scores || {};

    // overallScore already calculated from evalOutput
    const versionNumber = dto.version_number || (dto.parent_submission_id ? 2 : 1);

    const submission = await this.submissionModel.create({
      user_id: userId,
      exercise_id,
      session_id,
      parent_submission_id: dto.parent_submission_id,
      version_number: versionNumber,
      scaffold_blocks: dto.scaffold_blocks || [],
      content: user_content,
      ai_evaluation: evalOutput && Object.keys(evalOutput).length > 0 ? { ...evalOutput, evaluated_at: new Date() } : undefined,
      overall_score: overallScore,
      task_achievement_score: criteriaScores?.task_achievement ?? overallScore,
      grammatical_accuracy_score: criteriaScores?.grammatical_accuracy ?? overallScore,
      lexical_resource_score: criteriaScores?.lexical_resource ?? overallScore,
      coherence_score: criteriaScores?.coherence ?? overallScore,
      naturalness_score: criteriaScores?.naturalness ?? overallScore,
      register_score: criteriaScores?.register ?? overallScore,
      time_spent_seconds: time_spent_seconds || 0,
      word_count: user_content.trim().split(/\s+/).filter(Boolean).length,
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    try {
      await this.profileService.updateWritingStats(userId, {
        grammar_score: criteriaScores?.grammatical_accuracy ?? overallScore,
        vocabulary_score: criteriaScores?.lexical_resource ?? overallScore,
        coherence_score: criteriaScores?.coherence ?? overallScore,
        naturalness_score: criteriaScores?.naturalness ?? overallScore,
        register_score: criteriaScores?.register ?? overallScore,
        task_achievement_score: criteriaScores?.task_achievement ?? overallScore,
        lexical_resource_score: criteriaScores?.lexical_resource ?? overallScore,
        grammatical_accuracy_score: criteriaScores?.grammatical_accuracy ?? overallScore,
        overall_score: overallScore,
      });
    } catch (profileErr) {
      this.logger.warn(`Failed to update practice profile writing stats: ${profileErr}`);
    }

    await this.outboxService.createEvent('user_queue', 'WRITING_COMPLETED', {
      event: 'WRITING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'WRITING',
      xp_earned: Math.round(overallScore),
      overall_score: overallScore,
    });

    return submission;
  }

  async getMySubmissions(userId: string, limit = 20, page = 1) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.submissionModel
        .find({ user_id: userId, isDeleted: { $ne: true } })
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .populate('exercise_id')
        .exec(),
      this.submissionModel.countDocuments({ user_id: userId, isDeleted: { $ne: true } }).exec(),
    ]);

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    };
  }

  async getSubmissionById(id: string, userId?: string) {
    const query: Record<string, unknown> = { _id: id, isDeleted: { $ne: true } };
    if (userId) query.user_id = userId;
    const submission = await this.submissionModel
      .findOne(query)
      .populate('exercise_id')
      .exec();

    if (!submission) {
      throw new NotFoundException(`Không tìm thấy bài nộp ${id}`);
    }

    return submission;
  }

  async getSubmissionComparison(id: string, userId?: string) {
    const v2 = await this.getSubmissionById(id, userId);
    if (!v2 || !v2.parent_submission_id) {
      return {
        has_comparison: false,
        message: 'Bài viết này không có phiên bản gốc (V1) để so sánh',
      };
    }

    const v1 = await this.submissionModel.findById(v2.parent_submission_id).exec();
    if (!v1) {
      return {
        has_comparison: false,
        message: 'Không tìm thấy phiên bản gốc (V1)',
      };
    }

    return {
      has_comparison: true,
      v1,
      v2,
      delta: {
        overall_score: Math.round(((v2.overall_score || 0) - (v1.overall_score || 0)) * 10) / 10,
        task_achievement_score: Math.round(((v2.task_achievement_score || 0) - (v1.task_achievement_score || 0)) * 10) / 10,
        grammatical_accuracy_score: Math.round(((v2.grammatical_accuracy_score || 0) - (v1.grammatical_accuracy_score || 0)) * 10) / 10,
        lexical_resource_score: Math.round(((v2.lexical_resource_score || 0) - (v1.lexical_resource_score || 0)) * 10) / 10,
        coherence_score: Math.round(((v2.coherence_score || 0) - (v1.coherence_score || 0)) * 10) / 10,
        naturalness_score: Math.round(((v2.naturalness_score || 0) - (v1.naturalness_score || 0)) * 10) / 10,
        register_score: Math.round(((v2.register_score || 0) - (v1.register_score || 0)) * 10) / 10,
        word_count: (v2.word_count || 0) - (v1.word_count || 0),
      },
    };
  }

  // ============================================================================
  // WRITING RECOMMENDATIONS (Option B - Weighted Scoring)
  // ============================================================================

  /**
   * Get personalized writing exercise recommendations for a user
   * Uses weighted scoring algorithm based on:
   * - User's weakest sub-skills
   * - User's weakest contexts
   * - Exercise type diversification
   * - Context diversification
   */
  async getRecommendations(userId: string, limit: number = 5): Promise<{
    recommendations: any[];
    analysis: any;
    total_available: number;
  }> {
    // Step 1: Analyze user's submissions
    const analysis = await this.analyzeUserSubmissions(userId);

    // Step 2: Get all available exercises (excluding already mastered ones)
    const excludeIds = analysis.submissions.map((s: any) => s.exercise_id?.toString() || s.exercise_id).filter(Boolean);
    const exerciseFilter: any = {
      status: 'PUBLISHED',
      _id: { $nin: excludeIds },
    };

    // Optional filters
    // exerciseFilter.context_id = contextId; // If user wants specific context
    // exerciseFilter.exercise_type = exerciseType; // If user wants specific type

    const availableExercises = await this.exerciseModel
      .find(exerciseFilter)
      .lean();

    const totalAvailable = availableExercises.length;

    // Step 3: Score and rank exercises using weighted algorithm
    const scoredExercises = this.scoreExercises(availableExercises, analysis);

    // Step 4: Take top N recommendations
    const recommendations = scoredExercises.slice(0, limit);

    return {
      recommendations,
      analysis,
      total_available: totalAvailable,
    };
  }

  /**
   * Analyze user's writing submissions to understand their performance
   * Returns comprehensive analysis of sub-skills, contexts, and patterns
   */
  private async analyzeUserSubmissions(userId: string): Promise<{
    submissions: any[];
    subScores: {
      task_achievement: number;
      coherence: number;
      lexical_resource: number;
      grammatical_accuracy: number;
      naturalness: number;
      register: number;
      overall: number;
      weakest_skill: string;
    };
    contextPerformance: Array<{
      context_id: string;
      context_name?: string;
      submission_count: number;
      avg_score: number;
      skills: any;
    }>;
    practicedContexts: string[];
    practicedTypes: string[];
    estimatedCefr: string;
    totalSubmissions: number;
  }> {
    // Get recent submissions (last 30)
    const submissions = await this.submissionModel
      .find({
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
      })
      .sort({ created_at: -1 })
      .limit(30)
      .lean();

    const totalSubmissions = submissions.length;

    // If no submissions, return default analysis
    if (totalSubmissions === 0) {
      return {
        submissions: [],
        subScores: {
          task_achievement: 0,
          coherence: 0,
          lexical_resource: 0,
          grammatical_accuracy: 0,
          naturalness: 0,
          register: 0,
          overall: 0,
          weakest_skill: 'coherence',
        },
        contextPerformance: [],
        practicedContexts: [],
        practicedTypes: [],
        estimatedCefr: 'B1',
        totalSubmissions: 0,
      };
    }

    // Calculate sub-score averages
    const calculateAvg = (field: string): number => {
      const values = submissions
        .map((s: any) => s[field] ?? 0)
        .filter((v: number) => v > 0);

      if (values.length === 0) return 0;
      return values.reduce((a: number, b: number) => a + b, 0) / values.length;
    };

    const subScores = {
      task_achievement: calculateAvg('task_achievement_score'),
      coherence: calculateAvg('coherence_score'),
      lexical_resource: calculateAvg('lexical_resource_score'),
      grammatical_accuracy: calculateAvg('grammatical_accuracy_score'),
      naturalness: calculateAvg('naturalness_score'),
      register: calculateAvg('register_score'),
      overall: calculateAvg('overall_score'),
      weakest_skill: '', // Will be set below
    };

    // Find weakest skill (exclude 'overall' and 'weakest_skill')
    type SubScoreKey = 'task_achievement' | 'coherence' | 'lexical_resource' | 'grammatical_accuracy' | 'naturalness' | 'register';
    const skillEntries: [SubScoreKey, number][] = [
      ['task_achievement', subScores.task_achievement],
      ['coherence', subScores.coherence],
      ['lexical_resource', subScores.lexical_resource],
      ['grammatical_accuracy', subScores.grammatical_accuracy],
      ['naturalness', subScores.naturalness],
      ['register', subScores.register],
    ];
    const weakestEntry = skillEntries.sort((a, b) => a[1] - b[1])[0];
    subScores.weakest_skill = weakestEntry[0];

    // Calculate estimated CEFR based on overall score
    const estimatedCefr = this.estimateCefrFromScore(subScores.overall);

    // Group by context
    const contextMap = new Map<string, {
      context_id: string;
      context_name?: string;
      submission_count: number;
      total_score: number;
      task_achievement_sum: number;
      coherence_sum: number;
      lexical_resource_sum: number;
      grammatical_accuracy_sum: number;
      naturalness_sum: number;
      register_sum: number;
    }>();

    for (const sub of submissions) {
      const contextId = sub.context_id || 'unknown';
      if (!contextMap.has(contextId)) {
        contextMap.set(contextId, {
          context_id: contextId,
          submission_count: 0,
          total_score: 0,
          task_achievement_sum: 0,
          coherence_sum: 0,
          lexical_resource_sum: 0,
          grammatical_accuracy_sum: 0,
          naturalness_sum: 0,
          register_sum: 0,
        });
      }
      const ctx = contextMap.get(contextId)!;
      ctx.submission_count++;
      ctx.total_score += sub.overall_score || 0;
      ctx.task_achievement_sum += sub.task_achievement_score || 0;
      ctx.coherence_sum += sub.coherence_score || 0;
      ctx.lexical_resource_sum += sub.lexical_resource_score || 0;
      ctx.grammatical_accuracy_sum += sub.grammatical_accuracy_score || 0;
      ctx.naturalness_sum += (sub.naturalness_score || 0);
      ctx.register_sum += (sub.register_score || 0);
    }

    const contextPerformance = Array.from(contextMap.values()).map((ctx) => ({
      context_id: ctx.context_id,
      submission_count: ctx.submission_count,
      avg_score: Math.round((ctx.total_score / ctx.submission_count) * 10) / 10,
      skills: {
        task_achievement: Math.round((ctx.task_achievement_sum / ctx.submission_count) * 10) / 10,
        coherence: Math.round((ctx.coherence_sum / ctx.submission_count) * 10) / 10,
        lexical_resource: Math.round((ctx.lexical_resource_sum / ctx.submission_count) * 10) / 10,
        grammatical_accuracy: Math.round((ctx.grammatical_accuracy_sum / ctx.submission_count) * 10) / 10,
        naturalness: Math.round((ctx.naturalness_sum / ctx.submission_count) * 10) / 10,
        register: Math.round((ctx.register_sum / ctx.submission_count) * 10) / 10,
      },
    }));

    // Sort contexts by weakest (lowest avg_score)
    contextPerformance.sort((a, b) => a.avg_score - b.avg_score);

    // Get unique contexts and types practiced
    const practicedContexts = [...new Set<string>(submissions.map((s: any) => s.context_id).filter(Boolean) as string[])];
    const practicedTypes = [...new Set<string>(submissions.map((s: any) => s.exercise_type).filter(Boolean) as string[])];

    return {
      submissions,
      subScores,
      contextPerformance,
      practicedContexts,
      practicedTypes,
      estimatedCefr,
      totalSubmissions,
    };
  }

  /**
   * Score exercises using weighted recommendation algorithm
   * Higher score = more recommended for this user
   */
  private scoreExercises(
    exercises: any[],
    analysis: {
      subScores: { weakest_skill: string; overall: number };
      contextPerformance: Array<{ context_id: string; avg_score: number }>;
      practicedTypes: string[];
      practicedContexts: string[];
      estimatedCefr: string;
      submissions: any[];
    }
  ): any[] {
    // Get user's weakest context (if any)
    const weakestContext = analysis.contextPerformance[0];
    const weakContexts = analysis.contextPerformance
      .filter((c) => c.avg_score < 70)
      .map((c) => c.context_id);

    // Get all attempted exercise IDs with their scores
    const exerciseScoreMap = new Map<string, { attempts: number; bestScore: number }>();
    for (const sub of analysis.submissions) {
      const exId = sub.exercise_id?.toString() || sub.exercise_id;
      if (!exId) continue;

      const existing = exerciseScoreMap.get(exId);
      const score = sub.overall_score || 0;
      if (existing) {
        existing.attempts++;
        if (score > existing.bestScore) existing.bestScore = score;
      } else {
        exerciseScoreMap.set(exId, { attempts: 1, bestScore: score });
      }
    }

    const scoredExercises = exercises.map((exercise) => {
      let score = 50; // Base score

      // ===== BOOST FOR WEAKEST CONTEXT =====
      // If user is weak in this context, recommend more of it
      if (weakContexts.includes(exercise.context_id)) {
        const contextPerf = analysis.contextPerformance.find((c) => c.context_id === exercise.context_id);
        const weakness = contextPerf ? 70 - contextPerf.avg_score : 30;
        score += weakness * 0.8; // Up to +24 points for weakest context
      }

      // ===== BOOST FOR MATCHING WEAKEST SKILL =====
      // Map exercise type to primary skill it tests
      const skillByType = this.getExercisePrimarySkill(exercise.exercise_type);
      if (skillByType === analysis.subScores.weakest_skill) {
        score += 20; // Same skill as weakest
      }

      // ===== BOOST FOR SKILL-SPECIFIC EXERCISES =====
      // Extra boost if the exercise name/prompt mentions the weak skill
      const promptText = `${exercise.title || ''} ${exercise.prompt_text || ''} ${exercise.title_vi || ''}`.toLowerCase();
      const weakSkill = analysis.subScores.weakest_skill;
      if (this.skillMentionedInText(promptText, weakSkill)) {
        score += 15;
      }

      // ===== BOOST FOR CONTEXT DIVERSIFICATION =====
      // If user hasn't practiced this context, give moderate boost
      if (exercise.context_id && !analysis.practicedContexts.includes(exercise.context_id)) {
        score += 10;
      }

      // ===== BOOST FOR TYPE DIVERSIFICATION =====
      // If user hasn't practiced this exercise type, give moderate boost
      if (exercise.exercise_type && !analysis.practicedTypes.includes(exercise.exercise_type)) {
        score += 8;
      }

      // ===== BOOST FOR APPROPRIATE CEFR LEVEL =====
      // Match user's estimated level
      if (exercise.cefr_level === analysis.estimatedCefr) {
        score += 5;
      }

      // ===== DEDUCTION FOR DIFFICULT EXERCISES =====
      // If user is struggling (avg < 60), don't recommend hard exercises
      if (analysis.subScores.overall < 60 && exercise.difficulty_level === 'HARD') {
        score -= 15;
      }

      // ===== DEDUCTION FOR ALREADY MASTERED CONTEXTS =====
      // If user is very good at this context (avg > 85), not priority
      const goodContext = analysis.contextPerformance.find((c) => c.context_id === exercise.context_id);
      if (goodContext && goodContext.avg_score > 85) {
        score -= 20;
      }

      // ===== ADD RANDOMNESS =====
      // Small random factor to avoid same order every time
      score += Math.random() * 5;

      // ===== BUILD RECOMMENDATION OBJECT =====
      const userExData = exerciseScoreMap.get(exercise._id?.toString());
      const reason = this.determineRecommendationReason(exercise, analysis, weakContexts);
      const targetSkill = this.getTargetSkillForExercise(exercise, analysis);

      return {
        // Exercise data
        exercise_id: exercise._id?.toString(),
        title: exercise.title,
        title_vi: exercise.title_vi,
        exercise_type: exercise.exercise_type,
        context_id: exercise.context_id,
        context_name: exercise.context_name || exercise.context_id,
        cefr_level: exercise.cefr_level || 'B1',
        difficulty_level: exercise.difficulty_level,
        prompt_text: exercise.prompt_text,
        min_words: exercise.min_words,
        max_words: exercise.max_words,

        // Recommendation metadata
        reason,
        target_skill: targetSkill,
        confidence_score: Math.round(Math.max(0, Math.min(100, score))),
        expected_score: this.estimateExpectedScore(exercise, analysis),
        user_attempts: userExData?.attempts || 0,
        user_best_score: userExData?.bestScore,
      };
    });

    // Sort by confidence score (descending)
    scoredExercises.sort((a, b) => b.confidence_score - a.confidence_score);

    return scoredExercises;
  }

  /**
   * Map exercise type to its primary tested skill
   */
  private getExercisePrimarySkill(exerciseType?: string): string {
    if (!exerciseType) return 'overall';

    const skillMap: Record<string, string> = {
      // Grammar-focused
      WORD_REORDERING: 'grammatical_accuracy',
      SENTENCE_COMPLETION: 'grammatical_accuracy',
      SENTENCE_REWRITING: 'grammatical_accuracy',
      SENTENCE_TRANSFORMATION: 'grammatical_accuracy',
      PARAGRAPH_COMPLETION: 'grammatical_accuracy',

      // Vocabulary-focused
      DESCRIBE_PICTURE: 'lexical_resource',
      WRITE_REVIEW: 'lexical_resource',
      WRITE_STORY: 'lexical_resource',

      // Coherence-focused
      WRITE_EMAIL: 'coherence',
      WRITE_MESSAGE: 'coherence',
      PARAGRAPH_WRITING: 'coherence',

      // Task achievement-focused
      EXPRESS_OPINION: 'task_achievement',
      GUIDED_WRITING: 'task_achievement',
      SUMMARIZE_TEXT: 'task_achievement',
    };

    return skillMap[exerciseType] || 'overall';
  }

  /**
   * Check if a skill is mentioned in the exercise text
   */
  private skillMentionedInText(text: string, skill: string): boolean {
    const skillKeywords: Record<string, string[]> = {
      coherence: ['coherence', 'cohesion', 'link', 'connect', 'flow', 'mạch lạc', 'liên kết', 'kết nối'],
      grammatical_accuracy: ['grammar', 'grammatical', 'sentence', 'structure', 'ngữ pháp', 'câu'],
      lexical_resource: ['vocabulary', 'word', 'lexical', 'từ vựng', 'từ'],
      task_achievement: ['topic', 'content', 'idea', 'main', 'chủ đề', 'nội dung', 'ý'],
      naturalness: ['natural', 'idiom', 'phrasal', 'tự nhiên'],
      register: ['formal', 'informal', 'tone', 'style', 'formal', 'hình thức', 'phong cách'],
    };

    const keywords = skillKeywords[skill] || [];
    return keywords.some((kw) => text.includes(kw));
  }

  /**
   * Determine the primary reason for recommending this exercise
   */
  private determineRecommendationReason(
    exercise: any,
    analysis: any,
    weakContexts: string[]
  ): string {
    // New user with no submissions
    if (analysis.totalSubmissions === 0) {
      return 'new_user';
    }

    // User is weak in this context
    if (weakContexts.includes(exercise.context_id)) {
      const contextPerf = analysis.contextPerformance.find((c: any) => c.context_id === exercise.context_id);
      if (contextPerf && this.getExercisePrimarySkill(exercise.exercise_type) === analysis.subScores.weakest_skill) {
        return 'same_skill_context';
      }
      return 'weakest_context';
    }

    // Matches user's weakest skill
    if (this.getExercisePrimarySkill(exercise.exercise_type) === analysis.subScores.weakest_skill) {
      return 'weakest_skill';
    }

    // New context for diversification
    if (exercise.context_id && !analysis.practicedContexts.includes(exercise.context_id)) {
      return 'diversify_context';
    }

    // New exercise type for diversification
    if (exercise.exercise_type && !analysis.practicedTypes.includes(exercise.exercise_type)) {
      return 'diversify_skill';
    }

    return 'skill_improvement';
  }

  /**
   * Get the target skill user should focus on for this exercise
   */
  private getTargetSkillForExercise(exercise: any, analysis: any): string | undefined {
    if (analysis.totalSubmissions === 0) return undefined;

    const primarySkill = this.getExercisePrimarySkill(exercise.exercise_type);
    if (primarySkill !== 'overall') return primarySkill;

    // For exercises that test multiple skills, target the weakest
    return analysis.subScores.weakest_skill;
  }

  /**
   * Estimate expected score for an exercise based on user's history
   */
  private estimateExpectedScore(exercise: any, analysis: any): number {
    if (analysis.totalSubmissions === 0) return 70; // Default for new users

    const contextPerf = analysis.contextPerformance.find((c: any) => c.context_id === exercise.context_id);
    if (contextPerf) {
      return contextPerf.avg_score;
    }

    // If new context, use overall average adjusted by difficulty
    let baseScore = analysis.subScores.overall;
    if (exercise.difficulty_level === 'EASY') baseScore += 5;
    if (exercise.difficulty_level === 'HARD') baseScore -= 5;

    return Math.round(Math.max(40, Math.min(95, baseScore)));
  }

  /**
   * Estimate CEFR level from average score
   */
  private estimateCefrFromScore(avgScore: number): string {
    if (avgScore >= 90) return 'C2';
    if (avgScore >= 80) return 'C1';
    if (avgScore >= 70) return 'B2';
    if (avgScore >= 60) return 'B1';
    if (avgScore >= 50) return 'A2';
    return 'A1';
  }
}
