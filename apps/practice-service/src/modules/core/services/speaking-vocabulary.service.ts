import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import {
  SpeakingAttempt,
  SpeakingAttemptModel,
} from '../schemas/speaking-attempt.schema';
import {
  SpeakingAnalysis,
  SpeakingAnalysisModel,
} from '../schemas/speaking-analysis.schema';
import {
  SaveSpeakingVocabularyDto,
  SpeakingVocabularyQueryDto,
} from '../dto/speaking-vocabulary.dto';
import {
  normalizeSpeakingWord,
  speakingWordSourceKey,
  SpeakingWordSource,
} from '@libs/common/src/utils/speaking-vocabulary.util';

import { WritingSubmission, WritingSubmissionModel } from '../schemas/writing-submission.schema';
import { writingCorrections, writingVocabularyPhrase } from '@libs/common/src/utils/writing-remediation.util';

@Injectable()
export class SpeakingVocabularyService {
  constructor(
    @InjectModel(SpeakingAttempt.name)
    private readonly attempts: SpeakingAttemptModel,
    @InjectModel(SpeakingAnalysis.name)
    private readonly analyses: SpeakingAnalysisModel,
    private readonly discovery: DiscoveryClientService,
    @Optional() @InjectModel(WritingSubmission.name) private readonly writings?: WritingSubmissionModel,
  ) {}

  async source(
    userId: string,
    attemptId: string,
    query: SpeakingVocabularyQueryDto,
    kind: 'SPEAKING' | 'WRITING' = 'SPEAKING',
  ): Promise<SpeakingWordSource> {
    if (kind === 'WRITING') return this.writingSource(userId, attemptId, query);
    if (
      !/^[a-f\d]{24}$/i.test(attemptId) ||
      !Number.isInteger(query.turn_number) ||
      query.turn_number < 0 ||
      query.turn_number > 40 ||
      typeof query.word !== 'string' ||
      !query.word.trim() ||
      query.word.length > 120
    )
      throw new BadRequestException('Nguồn từ Speaking không hợp lệ');
    const attempt = await this.attempts
      .findOne({
        _id: attemptId,
        user_id: userId,
        isDeleted: { $ne: true },
        status: 'COMPLETED',
      })
      .lean();
    if (!attempt)
      throw new NotFoundException('Không tìm thấy bài Speaking của bạn');
    const word = normalizeSpeakingWord(query.word);
    const issue = (attempt.ai_evaluation?.learning_issues || []).find(
      (item: any) =>
        item.kind === 'PRONUNCIATION' &&
        item.turn_number === query.turn_number &&
        normalizeSpeakingWord(item.original || '') === word,
    );
    // Older assessments have only a global word list. Preserve that uncertainty.
    if (!issue) {
      const analysis =
        query.turn_number === 0
          ? await this.analyses
              .findOne({ attempt_id: attemptId, user_id: userId })
              .lean()
          : null;
      const legacy =
        analysis?.pronunciation_analysis?.mispronounced_words || [];
      if (
        !legacy.some(
          (item: any) =>
            normalizeSpeakingWord(
              typeof item === 'string' ? item : item.word || '',
            ) === word,
        )
      )
        throw new NotFoundException(
          'Từ này không nằm trong lỗi phát âm đã lưu của bài',
        );
    }
    const turn = attempt.dialogue_turns_results?.find(
      (item) => item.turn_number === query.turn_number,
    );
    const numeric = (value: unknown) =>
      typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? value
        : null;
    const accuracy = numeric(issue?.accuracy);
    const snapshot = (
      attempt as typeof attempt & {
        task_snapshot?: { title?: string; title_vi?: string };
      }
    ).task_snapshot;
    return {
      source_key: speakingWordSourceKey(attemptId, query.turn_number, word),
      attempt_id: attemptId,
      exercise_id: String(attempt.exercise_id),
      exercise_title: String(
        snapshot?.title || snapshot?.title_vi || 'Speaking',
      ).slice(0, 300),
      turn_number: query.turn_number,
      original_word: issue?.original || query.word.trim(),
      transcript: String(
        turn?.user_transcription || attempt.transcription || '',
      ).slice(0, 1000),
      recorded_at: new Date(
        attempt.completed_at || (attempt as any).created_at,
      ).toISOString(),
      accuracy,
      offset_seconds: numeric(issue?.offset_seconds),
      duration_seconds: numeric(issue?.duration_seconds),
      requires_confirmation: accuracy === null || accuracy < 40,
    };
  }

  private async writingSource(userId: string, id: string, query: SpeakingVocabularyQueryDto): Promise<SpeakingWordSource> {
    if (!/^[a-f\d]{24}$/i.test(id) || !Number.isInteger(query.turn_number) || query.turn_number < 0 || query.turn_number > 39 || typeof query.word !== 'string' || query.word.length > 120)
      throw new BadRequestException('Nguồn từ Writing không hợp lệ');
    const submission = await this.writings!.findOne({ _id: id, user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true } }).lean();
    if (!submission) throw new NotFoundException('Không tìm thấy bài Writing của bạn');
    const row = writingCorrections(submission.ai_evaluation, submission.content || '').find(row => row.index === query.turn_number);
    const phrase = row && writingVocabularyPhrase(row);
    if (!phrase || normalizeSpeakingWord(query.word) !== normalizeSpeakingWord(phrase)) throw new NotFoundException('Từ không thuộc lỗi Writing đã lưu');
    return { source_kind: 'WRITING', source_key: speakingWordSourceKey(id, query.turn_number, phrase, 'WRITING'),
      attempt_id: id, exercise_id: String(submission.exercise_id), exercise_title: String(submission.writing_source?.title || 'Writing').slice(0, 300),
      turn_number: query.turn_number, original_word: phrase, transcript: `${row.original} → ${row.corrected}`.slice(0, 1000),
      recorded_at: new Date(submission.submitted_at || (submission as any).created_at).toISOString(), accuracy: null,
      offset_seconds: null, duration_seconds: null, requires_confirmation: false };
  }

  async save(
    userId: string,
    attemptId: string,
    dto: SaveSpeakingVocabularyDto,
    kind: 'SPEAKING' | 'WRITING' = 'SPEAKING',
  ) {
    const source = await this.source(userId, attemptId, dto, kind);
    return this.discovery.callService(
      'vocabulary',
      `/vocabulary/internal/saved-from-speaking/${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        timeout: 15000,
        body: {
          lexical_item_id: dto.lexical_item_id,
          meaning_index: dto.meaning_index,
          confirm_word: dto.confirm_word === true,
          source,
        },
      },
    );
  }
}
