import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomUUID } from 'crypto';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import {
  DASHBOARD_DIAGNOSIS_VERSION,
  DiagnosisTopic,
  validateDiagnosis,
  DIAGNOSIS_SKILLS,
} from '@libs/common/src/utils/dashboard-diagnosis.util';
import {
  PracticeAttempt,
  PracticeAttemptModel,
} from '../schemas/practice-attempt.schema';

@Injectable()
export class DashboardDiagnosisService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DashboardDiagnosisService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  constructor(
    @InjectModel(PracticeAttempt.name)
    private readonly attempts: PracticeAttemptModel,
    private readonly discovery: DiscoveryClientService,
  ) {}
  private get jobs() {
    return this.attempts.db.collection<any>('dashboard_diagnosis_jobs');
  }

  async onModuleInit() {
    await this.jobs.createIndex({
      status: 1,
      next_attempt_at: 1,
      lease_until: 1,
    });
    await this.jobs.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
    this.timer = setInterval(() => void this.drain(), 2000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
  }

  private buildRefs(ids: string[]) {
    return [
      ...ids,
      ...ids
        .filter((id) => /^[a-f\d]{24}$/i.test(id))
        .map((id) => new Types.ObjectId(id)),
    ];
  }

  private toObjectIds(ids: unknown[]): Types.ObjectId[] {
    return [
      ...new Set(
        ids
          .map((id) => String(id || '').trim())
          .filter((id) => /^[a-f\d]{24}$/i.test(id)),
      ),
    ].map((id) => new Types.ObjectId(id));
  }

  private dateOrFilter(range?: { start?: string; end?: string }) {
    if (!range?.start || !range?.end) return {};
    const gte = new Date(range.start);
    const lte = new Date(range.end);
    return {
      $or: [
        { completed_at: { $gte: gte, $lte: lte } },
        { submitted_at: { $gte: gte, $lte: lte } },
        { created_at: { $gte: gte, $lte: lte } },
      ],
    };
  }

  private async extractFromUserMistakes(
    userId: string,
    skill: string,
    w: any,
    ids: string[],
    references: any[],
    range?: any,
  ) {
    const filter: any = {
      user_id: userId,
      source_type: 'PRACTICE_SESSION',
      isDeleted: { $ne: true },
    };
    const isGeneral = ids.includes('general');
    if (w.weakness_type === 'grammar') {
      filter.$or = [
        { 'classification_snapshot.grammar_knowledge_id': { $in: references } },
        { grammar_knowledge_id: { $in: references } },
      ];
    } else if (w.weakness_type === 'context') {
      filter.$or = [
        { 'classification_snapshot.context_id': { $in: references } },
        { context_id: { $in: references } },
      ];
    } else if (!isGeneral) {
      filter.$or = [
        { 'classification_snapshot.grammar_knowledge_id': { $in: references } },
        { 'classification_snapshot.exercise_type': { $in: references } },
        { 'classification_snapshot.question_type': { $in: references } },
        { exercise_type: { $in: references } },
        { question_type: { $in: references } },
      ];
    }
    if (DIAGNOSIS_SKILLS.includes(skill)) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          {
            'classification_snapshot.domain': {
              $in: [skill.toUpperCase(), skill.toLowerCase()],
            },
          },
          { domain: { $in: [skill.toUpperCase(), skill.toLowerCase()] } },
        ],
      });
    }
    if (range?.start && range?.end) {
      filter.$expr = {
        $and: [
          {
            $gte: [
              { $ifNull: ['$last_reviewed_at', '$updated_at', '$created_at'] },
              new Date(range.start),
            ],
          },
          {
            $lte: [
              { $ifNull: ['$last_reviewed_at', '$updated_at', '$created_at'] },
              new Date(range.end),
            ],
          },
        ],
      };
    }

    const rows = await this.attempts.db
      .collection('user_mistakes')
      .find(filter)
      .sort({ status: -1, updated_at: -1, _id: -1 })
      .limit(5)
      .toArray();
    if (!rows.length) return [];

    const passageIds = this.toObjectIds(
      rows
        .map((r) => r.question_data?.passage_id || r.passage_id)
        .filter(Boolean),
    );
    const passageMap = new Map<string, string>();
    if (skill === 'reading' && passageIds.length) {
      const passages = await this.attempts.db
        .collection('reading_passages')
        .find(
          { _id: { $in: passageIds } },
          { projection: { content: 1, title: 1 } },
        )
        .toArray();
      for (const p of passages) {
        passageMap.set(
          String(p._id),
          [p.title, p.content].filter(Boolean).join('\n'),
        );
      }
    }

    const normalize = (value: unknown) =>
      String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');

    return rows
      .filter(
        (m) =>
          normalize(m.user_answer) !== normalize(m.correct_answer) &&
          m.question_text &&
          m.correct_answer !== undefined &&
          m.correct_answer !== null,
      )
      .map((m) => {
        const data = m.question_data || {};
        const fallbackPassage =
          passageMap.get(String(data.passage_id || m.passage_id || '')) || '';
        const context = [
          data.passage,
          data.content,
          data.transcript,
          data.context,
          data.passage_text,
          fallbackPassage,
        ]
          .filter((x) => typeof x === 'string' && x.trim().length > 0)
          .join('\n')
          .slice(0, 12000);
        return {
          id: String(m._id),
          question: String(m.question_text || '').slice(0, 3000),
          user_answer: String(m.user_answer ?? '').slice(0, 2000),
          correct_answer: String(m.correct_answer ?? '').slice(0, 2000),
          options: Array.isArray(m.options)
            ? m.options.slice(0, 12).map((o: any) => ({
                key: String(o.key || '').slice(0, 30),
                text: String(o.text || '').slice(0, 1000),
              }))
            : [],
          context: context || undefined,
          explanation: String(m.explanation || '').slice(0, 2000) || undefined,
        };
      })
      .slice(0, 3);
  }

  private async extractFromGrammarAttempts(
    userId: string,
    w: any,
    ids: string[],
    references: any[],
    range?: any,
  ) {
    const filter: any = {
      user_id: userId,
      isDeleted: { $ne: true },
      is_correct: false,
      domain: { $in: ['GRAMMAR', 'grammar'] },
      ...this.dateOrFilter(range),
    };
    if (w.weakness_type === 'context') {
      filter.$or = [
        { 'classification_snapshot.context_id': { $in: references } },
        { context_id: { $in: references } },
      ];
    } else if (!ids.includes('general')) {
      filter.$or = [
        { 'classification_snapshot.grammar_knowledge_id': { $in: references } },
        { grammar_knowledge_id: { $in: references } },
      ];
    }
    const rows = await this.attempts.db
      .collection('practice_attempts')
      .find(filter)
      .sort({ completed_at: -1, created_at: -1, _id: -1 })
      .limit(5)
      .toArray();
    if (!rows.length) return [];

    const qIds = this.toObjectIds(rows.map((r) => r.question_id));
    const itemMap = new Map<string, any>();
    if (qIds.length) {
      const items = await this.attempts.db
        .collection('practice_items')
        .find({ _id: { $in: qIds } })
        .toArray();
      for (const it of items) itemMap.set(String(it._id), it);
    }

    return rows
      .map((r) => {
        const item = itemMap.get(String(r.question_id || '')) || {};
        const question = String(
          r.question_text || item.question_text || item.stem || '',
        ).slice(0, 3000);
        const correct = String(
          r.correct_answer ?? item.correct_answer ?? '',
        ).slice(0, 2000);
        if (!question || !correct) return null;
        return {
          id: `pa:${String(r._id)}`,
          question,
          user_answer: String(r.user_answer ?? '').slice(0, 2000),
          correct_answer: correct,
          options: Array.isArray(item.options)
            ? item.options.slice(0, 12).map((o: any) => ({
                key: String(o.key || '').slice(0, 30),
                text: String(o.text || '').slice(0, 1000),
              }))
            : [],
          explanation:
            String(r.explanation || item.explanation || '').slice(0, 2000) ||
            undefined,
        };
      })
      .filter(Boolean)
      .slice(0, 3) as any[];
  }

  private async extractFromReadingAttempts(
    userId: string,
    w: any,
    ids: string[],
    range?: any,
  ) {
    const normalizedIds = new Set(ids.map((id) => id.toUpperCase()));
    const isGeneral = normalizedIds.has('GENERAL');
    const attempts = await this.attempts.db
      .collection('reading_attempts')
      .find({
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
        ...this.dateOrFilter(range),
      })
      .sort({ completed_at: -1, created_at: -1, _id: -1 })
      .limit(8)
      .toArray();
    if (!attempts.length) return [];

    const passageIds = this.toObjectIds(attempts.map((a) => a.passage_id));
    const passageMap = new Map<string, any>();
    if (passageIds.length) {
      const passages = await this.attempts.db
        .collection('reading_passages')
        .find({ _id: { $in: passageIds } })
        .toArray();
      for (const p of passages) passageMap.set(String(p._id), p);
    }

    const qIds = this.toObjectIds(
      attempts.flatMap((a) =>
        (a.answers || []).map((ans: any) => ans.question_id),
      ),
    );
    const itemMap = new Map<string, any>();
    if (qIds.length) {
      const items = await this.attempts.db
        .collection('practice_items')
        .find({ _id: { $in: qIds } })
        .toArray();
      for (const it of items) itemMap.set(String(it._id), it);
    }

    const samples: any[] = [];
    for (const att of attempts) {
      const ctxId = String(
        att.classification_snapshot?.context_id ||
          att.passage_snapshot?.context_id ||
          '',
      ).toUpperCase();
      if (w.weakness_type === 'context' && ctxId && !normalizedIds.has(ctxId)) {
        continue;
      }
      const passageDoc = passageMap.get(String(att.passage_id || ''));
      const passageText = String(
        att.passage_snapshot?.content ||
          passageDoc?.content ||
          att.passage_snapshot?.title ||
          passageDoc?.title ||
          '',
      ).slice(0, 10000);

      for (const ans of att.answers || []) {
        if (ans.is_correct !== false) continue;
        const item = itemMap.get(String(ans.question_id || '')) || {};
        const qType = String(
          ans.question_type ||
            ans.exercise_type ||
            item.question_type ||
            item.exercise_type ||
            'general',
        ).toUpperCase();
        if (
          w.weakness_type !== 'context' &&
          !isGeneral &&
          !normalizedIds.has(qType)
        ) {
          continue;
        }
        const question = String(
          ans.question_text || item.question_text || item.stem || '',
        ).slice(0, 3000);
        const correct = String(
          ans.correct_answer ?? item.correct_answer ?? '',
        ).slice(0, 2000);
        if (!question || !correct) continue;
        samples.push({
          id: `read:${String(att._id)}:${String(
            ans.question_id || ans.question_number || samples.length,
          )}`,
          question,
          user_answer: String(ans.user_answer ?? '(Bỏ trống)').slice(0, 2000),
          correct_answer: correct,
          options: Array.isArray(item.options)
            ? item.options.slice(0, 12).map((o: any) => ({
                key: String(o.key || '').slice(0, 30),
                text: String(o.text || '').slice(0, 1000),
              }))
            : [],
          context: passageText || 'Bài đọc hiểu tiếng Anh',
          explanation:
            String(item.explanation || '').slice(0, 2000) || undefined,
        });
        if (samples.length >= 3) return samples;
      }
    }
    return samples;
  }

  private async extractFromListeningAttempts(
    userId: string,
    w: any,
    ids: string[],
    range?: any,
  ) {
    const normalizedIds = new Set(ids.map((id) => id.toUpperCase()));
    const isDictation =
      w.weakness_type === 'dictation' || normalizedIds.has('DICTATION');

    if (isDictation) {
      const dictAttempts = await this.attempts.db
        .collection('dictation_attempts')
        .find({
          user_id: userId,
          status: 'COMPLETED',
          isDeleted: { $ne: true },
          ...this.dateOrFilter(range),
        })
        .sort({ completed_at: -1, created_at: -1, _id: -1 })
        .limit(5)
        .toArray();

      const samples: any[] = [];
      for (const att of dictAttempts) {
        for (const seg of att.segment_attempts || []) {
          for (const blank of seg.answers || []) {
            if (blank.is_correct || !blank.correct_answer) continue;
            samples.push({
              id: `dict:${String(att._id)}:${seg.segment_index}:${blank.blank_index}`,
              question: `Nghe chép chính tả - đoạn ${
                (seg.segment_index ?? 0) + 1
              }, ô trống #${(blank.blank_index ?? 0) + 1}`,
              user_answer: String(blank.user_answer || '(Bỏ trống)').slice(
                0,
                500,
              ),
              correct_answer: String(blank.correct_answer).slice(0, 500),
              context: `Độ khó ${att.difficulty || 'MEDIUM'}, đạt ${
                att.score_percent ?? 0
              }% (${att.correct_blanks ?? 0}/${att.total_blanks ?? 0} từ).`,
            });
            if (samples.length >= 3) return samples;
          }
        }
      }
      return samples;
    }

    const listAttempts = await this.attempts.db
      .collection('listening_attempts')
      .find({
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
        ...this.dateOrFilter(range),
      })
      .sort({ completed_at: -1, created_at: -1, _id: -1 })
      .limit(6)
      .toArray();

    const samples: any[] = [];
    for (const att of listAttempts) {
      for (const ans of att.answers || []) {
        if (ans.is_correct !== false || !ans.correct_answer) continue;
        samples.push({
          id: `listen:${String(att._id)}:${String(
            ans.question_id || samples.length,
          )}`,
          question: String(
            ans.question_text ||
              `Câu hỏi nghe ${att.exercise_type || att.mode || 'Listening'}`,
          ).slice(0, 2000),
          user_answer: String(ans.user_answer ?? '(Bỏ trống)').slice(0, 1000),
          correct_answer: String(ans.correct_answer).slice(0, 1000),
          context: String(
            att.transcript ||
              att.audio_transcript ||
              `Bài nghe ${att.exercise_type || ''}`,
          ).slice(0, 8000),
        });
        if (samples.length >= 3) return samples;
      }
    }
    return samples;
  }

  private async extractFromWritingSubmissions(
    userId: string,
    w: any,
    ids: string[],
    range?: any,
  ) {
    const filter: any = {
      user_id: userId,
      status: 'COMPLETED',
      isDeleted: { $ne: true },
      ...this.dateOrFilter(range),
    };
    if (w.weakness_type === 'context') {
      const refs = this.buildRefs(ids);
      filter.$or = [
        { context_id: { $in: refs } },
        { 'classification_snapshot.context_id': { $in: refs } },
      ];
    }
    const rows = await this.attempts.db
      .collection('writing_submissions')
      .find(filter)
      .sort({ overall_score: 1, submitted_at: -1, _id: -1 })
      .limit(5)
      .toArray();
    const graded = rows.filter(
      (r) =>
        (typeof r.overall_score === 'number' && r.overall_score > 0) ||
        typeof r.ai_evaluation?.overall_score === 'number' ||
        typeof r.final_score === 'number',
    );
    if (!graded.length) return [];

    const exIds = this.toObjectIds(graded.map((r) => r.exercise_id));
    const exMap = new Map<string, any>();
    if (exIds.length) {
      const exercises = await this.attempts.db
        .collection('writing_exercises')
        .find({ _id: { $in: exIds } })
        .toArray();
      for (const ex of exercises) exMap.set(String(ex._id), ex);
    }

    return graded.slice(0, 3).map((sub) => {
      const ex = exMap.get(String(sub.exercise_id || '')) || {};
      const ev = sub.ai_evaluation || {};
      const score =
        sub.final_score ?? sub.overall_score ?? ev.overall_score ?? 0;
      const missingKw = Array.isArray(sub.keywords_missing)
        ? sub.keywords_missing.slice(0, 8).join(', ')
        : '';
      const weaknesses = Array.isArray(ev.weaknesses)
        ? ev.weaknesses.slice(0, 4).join('; ')
        : '';
      const suggestions = Array.isArray(ev.suggestions)
        ? ev.suggestions.slice(0, 4).join('; ')
        : '';
      return {
        id: `write:${String(sub._id)}`,
        question: `Bài Viết (${
          ex.exercise_type || sub.exercise_type || 'Writing'
        }${ex.title ? ` - ${ex.title}` : ''}): ${
          ex.prompt || sub.writing_source?.prompt || 'Viết theo yêu cầu'
        }`.slice(0, 2500),
        user_answer: String(sub.content || '(Bài nộp trống)').slice(0, 3000),
        correct_answer: `Điểm AI: ${score}/100 (Task: ${
          sub.task_achievement_score ?? '-'
        }, Coherence: ${sub.coherence_score ?? '-'}, Lexical: ${
          sub.lexical_resource_score ?? '-'
        }, Grammar: ${sub.grammatical_accuracy_score ?? '-'}). ${
          missingKw ? `Từ khóa còn thiếu: ${missingKw}. ` : ''
        }${
          ev.overall_feedback ||
          weaknesses ||
          'Cần cải thiện cấu trúc câu và từ vựng.'
        }`.slice(0, 2000),
        context:
          String(ex.instructions || ex.prompt || '').slice(0, 3000) ||
          undefined,
        explanation:
          [weaknesses, suggestions].filter(Boolean).join(' | ').slice(0, 2000) ||
          undefined,
      };
    });
  }

  private async extractFromSpeakingAttempts(
    userId: string,
    w: any,
    ids: string[],
    range?: any,
  ) {
    const filter: any = {
      user_id: userId,
      status: 'COMPLETED',
      isDeleted: { $ne: true },
      ...this.dateOrFilter(range),
    };
    if (w.weakness_type === 'context') {
      const refs = this.buildRefs(ids);
      filter.$or = [
        { context_id: { $in: refs } },
        { 'classification_snapshot.context_id': { $in: refs } },
      ];
    }
    const rows = await this.attempts.db
      .collection('speaking_attempts')
      .find(filter)
      .sort({ overall_score: 1, completed_at: -1, _id: -1 })
      .limit(5)
      .toArray();
    const graded = rows.filter(
      (r) =>
        (typeof r.overall_score === 'number' && r.overall_score > 0) ||
        typeof r.ai_evaluation?.overall_score === 'number',
    );
    if (!graded.length) return [];

    const exIds = this.toObjectIds(graded.map((r) => r.exercise_id));
    const exMap = new Map<string, any>();
    if (exIds.length) {
      const exercises = await this.attempts.db
        .collection('speaking_exercises')
        .find({ _id: { $in: exIds } })
        .toArray();
      for (const ex of exercises) exMap.set(String(ex._id), ex);
    }

    return graded.slice(0, 3).map((att) => {
      const ex = exMap.get(String(att.exercise_id || '')) || {};
      const ev = att.ai_evaluation || {};
      const score = att.overall_score ?? ev.overall_score ?? 0;
      const dialogueText = Array.isArray(att.dialogue_turns_results)
        ? att.dialogue_turns_results
            .map((t: any) => t.user_transcription)
            .filter(Boolean)
            .join(' | ')
        : '';
      const userTranscript =
        att.transcription || dialogueText || '(Bản ghi âm hội thoại)';
      const weaknesses = Array.isArray(ev.weaknesses)
        ? ev.weaknesses.slice(0, 4).join('; ')
        : '';
      const turnHints = Array.isArray(att.dialogue_turns_results)
        ? att.dialogue_turns_results
            .map((t: any) => t.turn_grammar_feedback || t.feedback)
            .filter(Boolean)
            .slice(0, 3)
            .join('; ')
        : '';
      return {
        id: `speak:${String(att._id)}`,
        question: `Bài Nói (${
          ex.exercise_type || att.exercise_type || 'Speaking'
        }${ex.title ? ` - ${ex.title}` : ''}): ${
          ex.prompt || ex.question_text || 'Phản hồi nói theo chủ đề'
        }`.slice(0, 2500),
        user_answer: String(userTranscript).slice(0, 3000),
        correct_answer: `Điểm AI: ${score}/100 (Phát âm: ${
          att.pronunciation_score ?? '-'
        }, Trôi chảy: ${att.fluency_score ?? '-'}, Ngữ pháp: ${
          att.grammar_score ?? '-'
        }, Từ vựng: ${att.vocabulary_score ?? '-'}, Mạch lạc: ${
          att.coherence_score ?? '-'
        }). ${
          ev.overall_feedback ||
          weaknesses ||
          turnHints ||
          'Cần luyện phát âm và độ trôi chảy.'
        }`.slice(0, 2000),
        context:
          String(ex.sample_answer || ex.prompt || '').slice(0, 3000) ||
          undefined,
        explanation:
          [weaknesses, turnHints].filter(Boolean).join(' | ').slice(0, 2000) ||
          undefined,
      };
    });
  }

  private async extractFromPronunciationAttempts(userId: string, range?: any) {
    const rows = await this.attempts.db
      .collection('pronunciation_attempts')
      .find({
        user_id: userId,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
        ...this.dateOrFilter(range),
      })
      .sort({ completed_at: -1, created_at: -1, _id: -1 })
      .limit(10)
      .toArray();
    const failed = rows.filter(
      (r) =>
        r.is_minimal_pair_correct === false ||
        r.is_transcription_correct === false ||
        (typeof r.overall_score === 'number' && r.overall_score < 70),
    );
    if (!failed.length) return [];

    const exIds = this.toObjectIds(failed.map((r) => r.exercise_id));
    const exMap = new Map<string, any>();
    if (exIds.length) {
      const exercises = await this.attempts.db
        .collection('pronunciation_exercises')
        .find({ _id: { $in: exIds } })
        .toArray();
      for (const ex of exercises) exMap.set(String(ex._id), ex);
    }

    return failed.slice(0, 3).map((att) => {
      const ex = exMap.get(String(att.exercise_id || '')) || {};
      const target =
        att.target_ipa || ex.target_ipa || ex.word || 'Âm vị mục tiêu';
      const userPick =
        att.user_selected_option ||
        att.user_guess ||
        att.user_transcription ||
        att.actual_phoneme ||
        `Điểm phát âm ${att.overall_score ?? 0}/100`;
      return {
        id: `ipa:${String(att._id)}`,
        question: `Phát âm / IPA${
          ex.word ? ` - từ "${ex.word}"` : ''
        }: mục tiêu ${target}`.slice(0, 1500),
        user_answer: String(userPick).slice(0, 1000),
        correct_answer: String(target).slice(0, 1000),
        context: `Loại bài tập: ${
          ex.exercise_type || att.exercise_type || 'IPA'
        }. Điểm tổng: ${att.overall_score ?? 0}/100.`.slice(0, 2000),
        explanation:
          String(
            att.ai_evaluation?.overall_feedback ||
              (att.ai_evaluation as any)?.feedback ||
              '',
          ).slice(0, 2000) || undefined,
      };
    });
  }

  /** Extract verifiable per-skill evidence across all practice domains. */
  async evidence(
    userId: string,
    w: any,
    range?: any,
  ): Promise<DiagnosisTopic | null> {
    if (w.stats_version !== 2) return null;
    if (w.domain === 'mixed') return null;
    const skill = String(
      w.weakness_type === 'grammar' ? 'grammar' : w.skill || w.domain || '',
    ).toLowerCase();
    if (!w.target_id || !DIAGNOSIS_SKILLS.includes(skill)) return null;
    const isRubric = Boolean(
      w.is_rubric || ['writing', 'speaking'].includes(skill),
    );
    if (w.total_attempts < 1) return null;
    if (!isRubric && (w.total_mistakes ?? 0) < 1) return null;

    const ids = [
      ...new Set<string>([
        String(w.target_id),
        ...(w.target_aliases || []).map(String),
      ]),
    ];
    const references = this.buildRefs(ids);

    let samples: any[] = [];
    if (skill === 'writing') {
      samples = await this.extractFromWritingSubmissions(userId, w, ids, range);
    } else if (skill === 'speaking') {
      samples = await this.extractFromSpeakingAttempts(userId, w, ids, range);
    } else if (w.weakness_type === 'dictation' || ids.includes('dictation')) {
      samples = await this.extractFromListeningAttempts(userId, w, ids, range);
    } else if (skill === 'pronunciation') {
      samples = await this.extractFromUserMistakes(
        userId,
        skill,
        w,
        ids,
        references,
        range,
      );
      if (!samples.length) {
        samples = await this.extractFromPronunciationAttempts(userId, range);
      }
    } else {
      samples = await this.extractFromUserMistakes(
        userId,
        skill,
        w,
        ids,
        references,
        range,
      );
      if (!samples.length && skill === 'reading') {
        samples = await this.extractFromReadingAttempts(userId, w, ids, range);
      } else if (!samples.length && skill === 'listening') {
        samples = await this.extractFromListeningAttempts(
          userId,
          w,
          ids,
          range,
        );
      } else if (!samples.length && skill === 'grammar') {
        samples = await this.extractFromGrammarAttempts(
          userId,
          w,
          ids,
          references,
          range,
        );
      }
    }

    if (!samples.length) return null;
    return {
      topic_id: `${w.weakness_type}:${skill}:${w.target_id}`,
      topic_name: w.topic_name,
      skill,
      total_attempts: w.total_attempts,
      total_mistakes: isRubric
        ? Math.max(1, w.total_mistakes || 1)
        : w.total_mistakes,
      accuracy_rate: w.accuracy_rate,
      sample_mistakes: samples.slice(0, 3),
    };
  }

  private async quota(userId: string) {
    return this.discovery.callService<any>(
      'ai',
      `/ai/practice-analysis/quota/${encodeURIComponent(userId)}`,
      { timeout: 1500 },
    );
  }
  private scopeId(userId: string, period: string) {
    const model = [
      process.env.AI_PROVIDER || 'gemini',
      process.env.GEMINI_MODEL || '',
      process.env.GROQ_MODEL || '',
    ];
    return createHash('sha256')
      .update(
        JSON.stringify([DASHBOARD_DIAGNOSIS_VERSION, model, userId, period]),
      )
      .digest('hex');
  }
  async status(userId: string, period = '7d') {
    const job = await this.jobs.findOne(
      { _id: this.scopeId(userId, period) } as any,
      { projection: { status: 1, next_attempt_at: 1, result: 1 } },
    );
    const status = !job
      ? 'IDLE'
      : job.status === 'PROCESSING'
      ? 'PENDING'
      : job.status === 'PENDING'
      ? new Date(job.next_attempt_at).getTime() > Date.now()
        ? 'DEFERRED'
        : 'PENDING'
      : job.status === 'IDLE' && job.result
      ? 'COMPLETED'
      : job.status === 'LIMIT_REACHED'
      ? 'LIMIT_REACHED'
      : 'UNAVAILABLE';
    return { status };
  }

  private reusable(job: any, topics: DiagnosisTopic[]) {
    const old = validateDiagnosis(job?.result, job?.result_topics || []);
    if (!old) return null;
    const items = old.diagnosed_weaknesses.filter((item) => {
      const previous = job.result_topics.find(
        (t) => t.topic_id === item.topic_id && t.skill === item.skill,
      );
      const current = topics.find(
        (t) => t.topic_id === item.topic_id && t.skill === item.skill,
      );
      return (
        current &&
        item.evidence_ids.every((id) => {
          const before = previous.sample_mistakes.find((m) => m.id === id),
            after = current.sample_mistakes.find((m) => m.id === id);
          return (
            before && after && JSON.stringify(before) === JSON.stringify(after)
          );
        })
      );
    });
    return items.length
      ? {
          ...old,
          diagnosed_weaknesses: items,
          headline:
            items.length === old.diagnosed_weaknesses.length
              ? old.headline
              : 'Gợi ý AI trước đây còn phù hợp với một số mẫu câu sai hiện tại.',
        }
      : null;
  }

  async readOrQueue(
    userId: string,
    weaknesses: any[],
    blindSpots: number,
    period = '7d',
    range?: any,
  ) {
    const [topicsOrNull, quota] = await Promise.all([
      Promise.all(weaknesses.map((w) => this.evidence(userId, w, range))),
      this.quota(userId),
    ]);
    const topics = topicsOrNull.filter(Boolean) as DiagnosisTopic[];
    if (!topics.length)
      return {
        status: 'INSUFFICIENT_EVIDENCE',
        source: 'RULES',
        result: null,
        generated_at: null,
        quota,
        stale: false,
      };
    const id = this.scopeId(userId, period);
    const hash = createHash('sha256')
      .update(JSON.stringify(topics))
      .digest('hex');
    const observations =
      range?.observations ??
      weaknesses.reduce((sum, w) => sum + w.total_attempts, 0);
    const now = new Date(),
      capturedAt = range?.end ? new Date(range.end) : now;
    await this.jobs
      .updateOne(
        { _id: id } as any,
        {
          $setOnInsert: {
            user_id: userId,
            version: DASHBOARD_DIAGNOSIS_VERSION,
            period,
            status: 'IDLE',
            attempts: 0,
            revision: 1,
            input_hash: hash,
            topics,
            observations,
            captured_at: capturedAt,
            next_attempt_at: now,
            lease_until: new Date(0),
            created_at: now,
            expires_at: new Date(Date.now() + 30 * 86400000),
          },
        },
        { upsert: true },
      )
      .catch((e) => {
        if (e.code !== 11000) throw e;
      });
    await this.jobs.updateOne(
      {
        _id: id,
        input_hash: { $ne: hash },
        captured_at: { $lte: capturedAt },
      } as any,
      {
        $set: {
          input_hash: hash,
          topics,
          observations,
          captured_at: capturedAt,
          attempts: 0,
        },
        $inc: { revision: 1 },
      },
    );
    let job = await this.jobs.findOne({ _id: id } as any);
    const result = this.reusable(job, topics);
    const changed = job.result_hash !== hash;
    const oldIds = (job.result_topics || [])
      .map((t) => `${t.skill}:${t.topic_id}`)
      .sort()
      .join('|');
    const newIds = topics
      .map((t) => `${t.skill}:${t.topic_id}`)
      .sort()
      .join('|');
    const newCount = Math.abs(observations - (job.result_observations || 0));
    const significant =
      !job.result ||
      (changed && (newCount >= 10 || (oldIds !== newIds && newCount >= 5)));
    const next = new Date(
      Math.max(
        job.completed_at
          ? new Date(job.completed_at).getTime() + 10 * 60000
          : 0,
        job.status === 'FAILED' ? new Date(job.next_attempt_at).getTime() : 0,
      ),
    );
    if (
      significant &&
      quota?.remaining > 0 &&
      quota.retry_attempts_remaining !== 0 &&
      job.attempts < 3 &&
      ['IDLE', 'FAILED', 'LIMIT_REACHED'].includes(job.status)
    ) {
      await this.jobs.updateOne(
        { _id: id, revision: job.revision, status: job.status } as any,
        { $set: { status: 'PENDING', next_attempt_at: next } },
      );
      job = await this.jobs.findOne({ _id: id } as any);
      if (job.status === 'PENDING' && next.getTime() <= now.getTime()) {
        void this.drain();
      }
    }
    const pending = ['PENDING', 'PROCESSING'].includes(job.status);
    const status = pending
      ? job.status === 'PENDING' && new Date(job.next_attempt_at) > now
        ? 'DEFERRED'
        : 'PENDING'
      : !quota
      ? 'UNAVAILABLE'
      : quota.remaining <= 0
      ? 'LIMIT_REACHED'
      : quota.retry_attempts_remaining === 0
      ? 'UNAVAILABLE'
      : significant && job.attempts >= 3
      ? 'UNAVAILABLE'
      : result
      ? 'COMPLETED'
      : 'AWAITING_MORE_DATA';
    return {
      status,
      source: result ? 'AI' : 'RULES',
      result,
      generated_at: result ? new Date(job.completed_at).toISOString() : null,
      quota,
      stale: !!result && changed,
      minimum_new_attempts: 10,
    };
  }

  /** Trigger immediate AI diagnosis for user-requested analysis (respects daily quota). */
  async triggerNow(
    userId: string,
    weaknesses: any[],
    blindSpots: number,
    period = '7d',
    range?: any,
  ) {
    const [topicsOrNull, quota] = await Promise.all([
      Promise.all(weaknesses.map((w) => this.evidence(userId, w, range))),
      this.quota(userId),
    ]);
    const topics = topicsOrNull.filter(Boolean) as DiagnosisTopic[];
    if (!topics.length) {
      return {
        status: 'INSUFFICIENT_EVIDENCE',
        source: 'RULES',
        result: null,
        generated_at: null,
        quota,
        stale: false,
      };
    }
    if (!quota || quota.remaining <= 0) {
      return this.readOrQueue(userId, weaknesses, blindSpots, period, range);
    }

    const id = this.scopeId(userId, period);
    const hash = createHash('sha256')
      .update(JSON.stringify(topics))
      .digest('hex');
    const observations =
      range?.observations ??
      weaknesses.reduce((sum, w) => sum + w.total_attempts, 0);
    const now = new Date();
    const capturedAt = range?.end ? new Date(range.end) : now;

    await this.jobs
      .updateOne(
        { _id: id } as any,
        {
          $setOnInsert: {
            user_id: userId,
            version: DASHBOARD_DIAGNOSIS_VERSION,
            period,
            created_at: now,
            expires_at: new Date(Date.now() + 30 * 86400000),
          },
          $set: {
            status: 'PENDING',
            attempts: 0,
            input_hash: hash,
            topics,
            observations,
            captured_at: capturedAt,
            next_attempt_at: now,
            lease_until: new Date(0),
          },
          $inc: { revision: 1 },
          $unset: { retry_input: '', last_error: '' },
        },
        { upsert: true },
      )
      .catch((e) => {
        if (e.code !== 11000) throw e;
      });

    if (!this.running) {
      await this.drain();
    }

    const refreshedQuota = await this.quota(userId).catch(() => quota);
    const job = await this.jobs.findOne({ _id: id } as any);
    const result = this.reusable(job, topics);
    const pending = ['PENDING', 'PROCESSING'].includes(job?.status);
    const status = pending
      ? 'PENDING'
      : !refreshedQuota
      ? 'UNAVAILABLE'
      : refreshedQuota.remaining <= 0 && !result
      ? 'LIMIT_REACHED'
      : result
      ? 'COMPLETED'
      : 'UNAVAILABLE';
    return {
      status,
      source: result ? 'AI' : 'RULES',
      result,
      generated_at:
        result && job?.completed_at
          ? new Date(job.completed_at).toISOString()
          : null,
      quota: refreshedQuota,
      stale: false,
      minimum_new_attempts: 10,
    };
  }

  async drain() {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      const now = new Date(),
        owner = randomUUID();
      await this.jobs.updateMany(
        {
          version: DASHBOARD_DIAGNOSIS_VERSION,
          status: 'PROCESSING',
          attempts: { $gte: 3 },
          lease_until: { $lte: now },
        },
        { $set: { status: 'FAILED' }, $unset: { owner: '', lease_until: '' } },
      );
      const job = await this.jobs.findOneAndUpdate(
        {
          version: DASHBOARD_DIAGNOSIS_VERSION,
          attempts: { $lt: 3 },
          $or: [
            {
              status: { $in: ['PENDING', 'FAILED'] },
              next_attempt_at: { $lte: now },
            },
            { status: 'PROCESSING', lease_until: { $lte: now } },
          ],
        },
        {
          $set: {
            status: 'PROCESSING',
            owner,
            lease_until: new Date(Date.now() + 90000),
          },
          $inc: { attempts: 1 },
        },
        {
          sort: { next_attempt_at: 1 },
          returnDocument: 'after',
          includeResultMetadata: false,
        },
      );
      if (!job || this.stopping) return;
      const input = job.retry_input || {
        request_id: `${job._id}:${job.revision}`,
        topics: job.topics,
        hash: job.input_hash,
        observations: job.observations,
      };
      try {
        const output = await this.discovery.callService<any>(
          'ai',
          `/ai/evaluations/diagnose-weaknesses/${encodeURIComponent(
            job.user_id,
          )}`,
          {
            method: 'POST',
            body: {
              request_id: input.request_id,
              weaknesses: input.topics,
              blind_spots_count: 0,
            },
            timeout: 45000,
            deadlineAt: Date.now() + 45000,
            throwOnHttpError: true,
          },
        );
        const result = validateDiagnosis(output, input.topics);
        if (!result) throw new Error('Invalid diagnosis evidence');
        await this.jobs.updateOne(
          { _id: job._id, owner, status: 'PROCESSING' },
          {
            $set: {
              status: 'IDLE',
              result,
              result_topics: input.topics,
              result_hash: input.hash,
              result_observations: input.observations,
              completed_at: new Date(),
              quota: output.quota,
            },
            $unset: { owner: '', lease_until: '', retry_input: '' },
          },
        );
      } catch (error) {
        const limited =
          error?.status === 403 &&
          ['PRACTICE_ANALYSIS_LIMIT', 'PRACTICE_ANALYSIS_RETRY_LIMIT'].includes(
            error?.responseBody?.code,
          );
        const message = String(
          error?.responseBody?.message ||
            error?.message ||
            'Dashboard analysis unavailable',
        ).slice(0, 500);
        await this.jobs.updateOne(
          { _id: job._id, owner, status: 'PROCESSING' },
          {
            $set: {
              status: limited ? 'LIMIT_REACHED' : 'FAILED',
              next_attempt_at: new Date(Date.now() + 60000),
              retry_input: input,
              last_error: message,
            },
            $unset: { owner: '', lease_until: '' },
          },
        );
        this.logger.warn(
          `Dashboard analysis unavailable for job ${job._id}: ${message}`,
        );
      }
    } catch {
      this.logger.warn('Dashboard diagnosis queue temporarily unavailable');
    } finally {
      this.running = false;
    }
  }
}
