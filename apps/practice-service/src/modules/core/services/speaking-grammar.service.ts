import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  SpeakingAttempt,
  SpeakingAttemptModel,
} from '../schemas/speaking-attempt.schema';
import {
  GrammarKnowledge,
  GrammarKnowledgeModel,
} from '../../taxonomy/schemas/grammar-knowledge.schema';
import { GrammarPracticeService } from './grammar-practice.service';
import { groundedLanguageErrors } from '@libs/common/src/utils/azure-speaking.util';
import {
  resolveSpeakingGrammarTarget,
  speakingGrammarIssueId,
  SPEAKING_GRAMMAR_MAPPING_VERSION,
  SpeakingGrammarSource,
  SpeakingGrammarEvidence,
} from '@libs/common/src/utils/speaking-grammar.util';
import { StartSpeakingGrammarDto } from '../dto/speaking-grammar.dto';

import {
  WritingSubmission,
  WritingSubmissionModel,
} from '../schemas/writing-submission.schema';
import { writingGrammarEvidence } from '@libs/common/src/utils/writing-remediation.util';

@Injectable()
export class SpeakingGrammarService {
  constructor(
    @InjectModel(SpeakingAttempt.name)
    private readonly attempts: SpeakingAttemptModel,
    @InjectModel(GrammarKnowledge.name)
    private readonly topics: GrammarKnowledgeModel,
    private readonly grammar: GrammarPracticeService,
    @Optional()
    @InjectModel(WritingSubmission.name)
    private readonly writings?: WritingSubmissionModel,
  ) {}

  async source(
    userId: string,
    attemptId: string,
    kind: 'SPEAKING' | 'WRITING' = 'SPEAKING',
  ): Promise<SpeakingGrammarEvidence> {
    if (kind === 'WRITING') {
      if (!/^[a-f\d]{24}$/i.test(attemptId))
        throw new BadRequestException('Mã bài Writing không hợp lệ');
      const submission = await this.writings!.findOne({
        _id: attemptId,
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
      }).lean();
      if (!submission)
        throw new NotFoundException('Không tìm thấy bài Writing của bạn');
      return writingGrammarEvidence(submission);
    }
    if (!/^[a-f\d]{24}$/i.test(attemptId))
      throw new BadRequestException('Mã bài Speaking không hợp lệ');
    const attempt = await this.attempts
      .findOne({
        _id: attemptId,
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
      })
      .lean();
    if (!attempt)
      throw new NotFoundException('Không tìm thấy bài Speaking của bạn');
    const evaluation = attempt.ai_evaluation || {};
    const saved = (evaluation.learning_issues || []).filter(
      (i: any) => i.kind === 'GRAMMAR',
    );
    const heard = (evaluation.azure_assessments || []).map(
      ({ turn_number, assessment: a }: any) => ({
        turn_number,
        transcript: a?.transcript || '',
        reliable:
          a?.mode === 'UNSCRIPTED' &&
          a?.speech_status === 'SPEECH' &&
          (a.confidence == null || a.confidence >= 0.5),
        uncertain_words: (a?.words || [])
          .filter((w: any) => w.accuracy != null && w.accuracy < 40)
          .map((w: any) => w.word),
      }),
    );
    const verified =
      evaluation.acoustic_provider_version === 'azure-speaking-v1'
        ? groundedLanguageErrors(
            { grammar_errors: saved, vocabulary_errors: [] },
            heard,
            false,
          )
        : [];
    const snapshot = (attempt as any).task_snapshot;
    return {
      attempt_id: attemptId,
      exercise_id: String(attempt.exercise_id),
      exercise_title: String(
        snapshot?.title || snapshot?.title_vi || 'Speaking',
      ).slice(0, 300),
      recorded_at: new Date(
        attempt.completed_at || (attempt as any).created_at,
      ).toISOString(),
      mapping_version: SPEAKING_GRAMMAR_MAPPING_VERSION,
      issues: saved.slice(0, 60).map((issue: any) => {
        const issueId = speakingGrammarIssueId(attemptId, issue);
        const grounded = verified.find(
          (i) => speakingGrammarIssueId(attemptId, i) === issueId,
        );
        const mapping = grounded
          ? resolveSpeakingGrammarTarget(grounded)
          : null;
        return {
          issue_id: issueId,
          turn_number: issue.turn_number,
          original: issue.original,
          corrected: issue.corrected,
          category: issue.category,
          explanation: issue.explanation,
          mapping_status: !grounded
            ? ('UNVERIFIED' as const)
            : mapping
            ? ('MATCHED' as const)
            : ('UNMAPPED' as const),
          target: mapping,
        };
      }),
    };
  }

  async start(
    userId: string,
    attemptId: string,
    issueId: string,
    dto: StartSpeakingGrammarDto,
    kind: 'SPEAKING' | 'WRITING' = 'SPEAKING',
  ) {
    const evidence = await this.source(userId, attemptId, kind);
    const issue = evidence.issues.find((i) => i.issue_id === issueId);
    if (
      !issue?.target ||
      issue.mapping_status !== 'MATCHED' ||
      dto.topic_code !== issue.target.topic_code
    )
      throw new BadRequestException(
        'Lỗi Speaking chưa có đích ngữ pháp phù hợp',
      );
    const topics = await this.topics
      .find({
        code: issue.target.topic_code,
        status: 'ACTIVE',
        isDeleted: { $ne: true },
      })
      .lean();
    if (topics.length !== 1)
      throw new NotFoundException('Chủ điểm luyện hiện không khả dụng');
    const source: SpeakingGrammarSource = {
      source_kind: kind,
      attempt_id: attemptId,
      exercise_id: evidence.exercise_id,
      exercise_title: evidence.exercise_title,
      issue_id: issueId,
      turn_number: issue.turn_number,
      original: issue.original,
      corrected: issue.corrected,
      category: issue.category,
      explanation: issue.explanation,
      recorded_at: evidence.recorded_at,
      mapping_version: evidence.mapping_version,
      rule_code: issue.target.rule_code,
      topic_code: issue.target.topic_code,
      theory_slug: issue.target.theory_slug,
    };
    return this.grammar.createSession(
      userId,
      {
        grammar_knowledge_id: String(topics[0]._id),
        question_count: 10,
        session_key: dto.session_key,
      },
      source,
    );
  }
}
