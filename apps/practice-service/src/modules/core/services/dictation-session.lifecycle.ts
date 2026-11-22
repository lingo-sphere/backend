import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { isRelaxedDictation, listeningReplayLimit } from './listening-playback-policy';

export function ownedDictation(id: string, userId?: string) {
  const raw = id.replace(/^dict_/, '');
  if (!userId || !Types.ObjectId.isValid(raw))
    throw new NotFoundException('Không tìm thấy phiên dictation');
  return {
    _id: new Types.ObjectId(raw),
    user_id: userId,
    isDeleted: { $ne: true },
  };
}
function configuration(source: any, difficulty: string) {
  const settings = source.difficulty_settings?.[difficulty.toLowerCase()] || {};
  const config = { ...settings, replay_limit: listeningReplayLimit('dictation', settings) };
  return difficulty.toUpperCase() === 'HARD'
    ? { ...config, hide_ratio: 1, blank_types: ['WORD', 'PHRASE', 'SENTENCE'], show_first_letter: false, show_length: false }
    : config;
}
function hiddenBlanks(segment: any, ratio: number, types?: string[]): number[] {
  const eligible = segment.blanks.filter(
    (blank) => !types || types.includes(blank.blank_type || 'WORD'),
  );
  return [...eligible]
    .sort(
      (a, b) =>
        (b.difficulty_weight || 0) - (a.difficulty_weight || 0) ||
        a.blank_index - b.blank_index,
    )
    .slice(0, Math.ceil(eligible.length * ratio))
    .map((blank) => blank.blank_index);
}
export async function checkDictationBlank(id: string, userId: string | undefined, dto: any, deps: any) {
  const attempt = await deps.attempts.collection.findOne(ownedDictation(id, userId));
  if (!attempt) throw new NotFoundException('Không tìm thấy phiên dictation');
  if (attempt.status !== 'IN_PROGRESS') throw new BadRequestException('Phiên đã kết thúc');
  const { segments, config } = await dictationMaterial(attempt, deps);
  const index = segments.findIndex(s => s.segment_index === dto.segment_index);
  if (index < 0) throw new NotFoundException('Đoạn không thuộc phiên này');
  const segment = segments[index];
  const hidden = attempt.practice_state?.hidden?.[String(segment.segment_index)] || hiddenBlanks(segment, config.hide_ratio ?? 0.5, config.blank_types);
  const blank = segment.blanks.find(b => b.blank_index === dto.blank_index);
  if (!blank || !hidden.includes(dto.blank_index)) throw new BadRequestException('Ô trống không hợp lệ');
  if ((attempt.segment_attempts || []).some(row => row.segment_index === dto.segment_index)) throw new ConflictException('Đoạn đã kiểm tra');
  if (!isRelaxedDictation(attempt.difficulty) && (attempt.practice_state?.draft?.group_elapsed?.[index] || 0) >= (config.time_per_segment || 60)) throw new BadRequestException('Đoạn đã hết thời gian');
  if (typeof dto.answer !== 'string' || dto.answer.length > 3000) throw new BadRequestException('Đáp án không hợp lệ');
  return { is_correct: deps.checkAnswer(dto.answer, blank) };
}
export async function dictationMaterial(
  attempt: any,
  deps: any,
  transaction?: any,
) {
  const source = await deps.source.collection.findOne(
    { _id: new Types.ObjectId(attempt.dictation_id) },
    { session: transaction },
  );
  if (!source) throw new NotFoundException('Không tìm thấy nội dung dictation');
  const filter: any = {
    dictation_id: {
      $in: [attempt.dictation_id, new Types.ObjectId(attempt.dictation_id)],
    },
  };
  if (attempt.practice_state?.segment_ids)
    filter._id = {
      $in: attempt.practice_state.segment_ids.map(
        (id) => new Types.ObjectId(id),
      ),
    };
  const segments = await deps.segments.collection
    .find(filter, { session: transaction })
    .sort({ segment_index: 1 })
    .toArray();
  return {
    source: {
      ...source,
      ...(attempt.practice_state?.source_media || {}),
      settings:
        attempt.practice_state?.exercise_settings || source.settings || {},
    },
    segments: segments.map((segment) => ({
      ...segment,
      ...(attempt.practice_state?.segment_media?.[String(segment._id)] || {}),
    })),
    config:
      attempt.practice_state?.configuration ||
      configuration(source, attempt.difficulty),
  };
}
export async function createDictationPractice(
  userId: string,
  dto: any,
  deps: any,
): Promise<any> {
  if (!userId || !Types.ObjectId.isValid(dto.exercise_id))
    throw new NotFoundException('Không tìm thấy bài dictation');
  const source = await deps.source.collection.findOne({
    _id: new Types.ObjectId(dto.exercise_id),
    status: 'PUBLISHED',
    isDeleted: { $ne: true },
  });
  if (!source) throw new NotFoundException('Bài dictation không còn khả dụng');
  const filter: any = {
    dictation_id: {
      $in: [dto.exercise_id, new Types.ObjectId(dto.exercise_id)],
    },
    status: 'PUBLISHED',
    isDeleted: { $ne: true },
  };
  if (dto.segment_indices?.length) {
    if (
      new Set(dto.segment_indices).size !== dto.segment_indices.length ||
      dto.segment_indices.some((index) => !Number.isInteger(index) || index < 0)
    )
      throw new BadRequestException('Đoạn được chọn không hợp lệ');
    filter.segment_index = { $in: dto.segment_indices };
  }
  const segments = await deps.segments.collection
    .find(filter)
    .sort({ segment_index: 1 })
    .toArray();
  if (
    !segments.length ||
    (dto.segment_indices?.length &&
      segments.length !== dto.segment_indices.length)
  )
    throw new NotFoundException('Không đủ đoạn nghe khả dụng');
  const config = configuration(source, dto.difficulty),
    hidden: Record<string, number[]> = {};
  for (const segment of segments)
    hidden[String(segment.segment_index)] = hiddenBlanks(
      segment,
      config.hide_ratio ?? 0.5,
      config.blank_types,
    );
  const total = Object.values(hidden).reduce(
    (sum, indices) => sum + indices.length,
    0,
  );
  if (!total) throw new BadRequestException('Bài chưa có ô trống để luyện');
  const attempt = await deps.attempts.create({
    dictation_id: dto.exercise_id,
    user_id: userId,
    difficulty: dto.difficulty,
    total_segments: segments.length,
    total_blanks: total,
    current_segment_index: segments[0].segment_index,
    started_at: new Date(),
    status: 'IN_PROGRESS',
    context_id: source.context_id,
    cefr_level: source.cefr_level,
    practice_state: {
      segment_ids: segments.map((segment) => String(segment._id)),
      hidden,
      configuration: config,
      exercise_settings: source.settings || {},
      source_media: {
        audio_url: source.audio_url || '',
        audio_media_id: source.audio_media_id || '',
      },
      segment_media: Object.fromEntries(
        segments.map((segment) => [
          String(segment._id),
          {
            audio_segment_url: segment.audio_segment_url || '',
            audio_segment_media_id: segment.audio_segment_media_id || '',
          },
        ]),
      ),
      playback_speed: dto.playback_speed || 1,
      enable_hints:
        source.settings?.enable_hints !== false && dto.enable_hints !== false,
      time_per_segment: isRelaxedDictation(dto.difficulty) ? 0 : config.time_per_segment || 60,
    },
  });
  return readDictationPractice(`dict_${attempt._id}`, userId, deps);
}
export async function readDictationPractice(
  id: string,
  userId: string | undefined,
  deps: any,
): Promise<any> {
  const attempt = await deps.attempts.collection.findOne(
    ownedDictation(id, userId),
  );
  if (!attempt) throw new NotFoundException('Không tìm thấy phiên dictation');
  const { source, segments, config } = await dictationMaterial(attempt, deps);
  const relaxed = isRelaxedDictation(attempt.difficulty);
  const previews = segments.map((segment) => {
    const hidden =
      attempt.practice_state?.hidden?.[String(segment.segment_index)] ||
      hiddenBlanks(segment, config.hide_ratio ?? 0.5, config.blank_types);
    let preview = segment.text;
    for (const blank of [...segment.blanks].sort(
      (a, b) => b.start_char - a.start_char,
    ))
      if (hidden.includes(blank.blank_index))
        preview =
          preview.slice(0, blank.start_char) +
          '[____]' +
          preview.slice(blank.end_char);
    if (attempt.difficulty === 'HARD' && config.hide_ratio === 1)
      preview = '[____]';
    return {
      segment_index: segment.segment_index,
      dictation_id: String(attempt.dictation_id),
      start_time: segment.start_time,
      end_time: segment.end_time,
      duration_seconds: segment.duration_seconds,
      audio_url: segment.audio_segment_url || '',
      audio_media_id: segment.audio_segment_media_id || '',
      preview_text: preview,
      blanks: segment.blanks.map((blank) => ({
        blank_index: blank.blank_index,
        global_index: blank.global_index,
        blank_type: blank.blank_type,
        is_hidden: hidden.includes(blank.blank_index),
        preview_text: hidden.includes(blank.blank_index)
          ? '[____]'
          : blank.correct_answer,
        first_letter:
          hidden.includes(blank.blank_index) && config.show_first_letter
            ? blank.correct_answer[0]
            : undefined,
        length: config.show_length ? blank.correct_answer.length : undefined,
        input_length: hidden.includes(blank.blank_index) ? blank.correct_answer.normalize('NFC').length : undefined,
        hints_available:
          (attempt.segment_attempts || []).some(
            (row) => row.segment_index === segment.segment_index,
          ) ||
          attempt.practice_state?.enable_hints === false ||
          source.settings?.enable_hints === false
            ? 0
            : Math.max(
                0,
                Math.min(
                  3 -
                    (attempt.hint_usage || []).filter(
                      (row) =>
                        row.segment_index === segment.segment_index &&
                        row.blank_index === blank.blank_index,
                    ).length,
                  (source.settings?.max_hints_per_segment ?? 3) -
                    (attempt.hint_usage || []).filter(
                      (row) => row.segment_index === segment.segment_index,
                    ).length,
                ),
              ),
        last_hint:
          attempt.practice_state?.hints?.[
            `${segment.segment_index}_${blank.blank_index}`
          ],
      })),
      time_limit_seconds:
        relaxed ? null : attempt.practice_state?.time_per_segment ||
        config.time_per_segment ||
        60,
      replay_remaining:
        relaxed ? null : config.allow_replay === false
          ? 0
          : Math.max(
              0,
              listeningReplayLimit('dictation', config) -
                Math.max(
                  attempt.practice_state?.replays?.[
                    String(segment.segment_index)
                  ] || 0,
                  Math.max(
                    0,
                    (attempt.practice_state?.media_state?.[
                      String(segment.segment_index)
                    ]?.starts || 1) - 1,
                  ),
                ),
            ),
      play_count:
        attempt.practice_state?.media_state?.[String(segment.segment_index)]
          ?.starts || 0,
      has_listened: Boolean(
        attempt.practice_state?.media_state?.[String(segment.segment_index)]
          ?.completed ||
          attempt.practice_state?.media_state?.[String(segment.segment_index)]
            ?.starts > 1,
      ),
      playback_completed: Boolean(
        attempt.practice_state?.media_state?.[String(segment.segment_index)]
          ?.completed,
      ),
      settings: {
        untimed: relaxed,
        unlimited_replay: relaxed,
        allow_replay: relaxed || (config.allow_replay ?? true),
        replay_limit: listeningReplayLimit('dictation', config),
      },
      checked_result:
        source.settings?.show_answers_immediately === true
          ? attempt.practice_state?.checked_results?.[
              String(segment.segment_index)
            ]
          : undefined,
      is_completed:
        attempt.segment_attempts?.some(
          (row) => row.segment_index === segment.segment_index,
        ) || false,
    };
  });
  return {
    session_id: `dict_${attempt._id}`,
    attempt_id: String(attempt._id),
    dictation_id: String(attempt.dictation_id),
    title: source.title,
    difficulty: attempt.difficulty,
    total_segments: previews.length,
    completed_segments: attempt.completed_segments,
    total_blanks: attempt.total_blanks,
    audio_url: source.audio_url || '',
    audio_media_id: source.audio_media_id || '',
    playback_speed: attempt.practice_state?.playback_speed || 1,
    current_segment:
      previews.find(
        (row) => row.segment_index === attempt.current_segment_index,
      ) || previews[0],
    segments: previews,
    segments_summary: previews.map((row) => ({
      segment_index: row.segment_index,
      is_completed: row.is_completed,
    })),
    status: attempt.status,
    started_at: attempt.started_at,
    total_time_seconds: previews.reduce(
      (sum, row) => sum + (row.time_limit_seconds ?? 0),
      0,
    ),
    settings: {
      ...source.settings,
      untimed: relaxed,
      unlimited_replay: relaxed,
      enable_hints:
        source.settings?.enable_hints !== false &&
        (attempt.practice_state?.enable_hints ?? true),
      allow_replay: relaxed || (config.allow_replay ?? true),
    },
  };
}
export async function finishDictationPractice(
  id: string,
  userId: string | undefined,
  dto: any,
  deps: any,
): Promise<any> {
  const where = ownedDictation(id, userId),
    transaction = await deps.attempts.db.startSession();
  let result: any,
    effects: any = null;
  try {
    await transaction.withTransaction(async () => {
      effects = null;
      const attempt = await deps.attempts.collection.findOne(where, {
        session: transaction,
      });
      if (!attempt)
        throw new NotFoundException('Không tìm thấy phiên dictation');
      if (attempt.status === 'COMPLETED' && attempt.practice_state?.result) {
        result = attempt.practice_state.result;
        return;
      }
      if (
        dto.expected_draft_revision !== undefined &&
        (attempt.practice_state?.draft?.revision || 0) !==
          dto.expected_draft_revision
      )
        throw new ConflictException(
          'Tiến độ đã thay đổi trước khi nộp. Hãy tải bản đã lưu.',
        );
      if (attempt.status !== 'IN_PROGRESS')
        throw new BadRequestException('Phiên đã kết thúc');
      if (attempt.practice_state == null)
        await deps.attempts.collection.updateOne(
          where,
          { $set: { practice_state: {} } },
          { session: transaction },
        );
      const { source, segments, config } = await dictationMaterial(
        attempt,
        deps,
        transaction,
      );
      const answers: Record<string, string> = {};
      for (const segment of attempt.segment_attempts || [])
        for (const blank of segment.answers || [])
          answers[`${segment.segment_index}_${blank.blank_index}`] =
            blank.user_answer || '';
      for (const [key, value] of Object.entries(
        attempt.practice_state?.draft?.answers || {},
      )) {
        if (
          !(attempt.segment_attempts || []).some((row) =>
            key.startsWith(row.segment_index + '_'),
          )
        )
          answers[key] = value as string;
      }
      const keys = new Set<string>();
      for (const segment of segments)
        for (const blank of segment.blanks)
          keys.add(`${segment.segment_index}_${blank.blank_index}`);
      const submitted = new Set<string>();
      for (const answer of dto.final_answers || []) {
        const key = `${answer.segment_index}_${answer.blank_index}`;
        if (
          !keys.has(key) ||
          submitted.has(key) ||
          typeof answer.answer !== 'string' ||
          answer.answer.length > 3000
        )
          throw new BadRequestException(
            'Ô trống/đáp án bị trùng hoặc không hợp lệ',
          );
        submitted.add(key);
        const groupIndex = segments.findIndex(
          (row) => row.segment_index === answer.segment_index,
        );
        if (
          !isRelaxedDictation(attempt.difficulty) &&
          (attempt.practice_state?.draft?.group_elapsed?.[groupIndex] || 0) >=
            (config.time_per_segment || 60) &&
          answer.answer !== (answers[key] || '')
        )
          throw new ConflictException(
            'Đoạn đã hết thời gian, không thể đổi đáp án',
          );
        if (
          !(attempt.segment_attempts || []).some(
            (row) => row.segment_index === answer.segment_index,
          )
        )
          answers[key] = answer.answer;
      }
      await deps.attempts.collection.updateOne(
        where,
        { $set: { 'practice_state.submitting': true } },
        { session: transaction },
      );
      let correct = 0,
        incorrect = 0,
        skipped = 0,
        total = 0;
      const results: any[] = [],
        segmentAttempts: any[] = [];
      for (const segment of segments) {
        const hidden =
          attempt.practice_state?.hidden?.[String(segment.segment_index)] ||
          hiddenBlanks(segment, config.hide_ratio ?? 0.5, config.blank_types);
        const graded = segment.blanks
          .filter((blank) => hidden.includes(blank.blank_index))
          .map((blank) => {
            const answer = (
              answers[`${segment.segment_index}_${blank.blank_index}`] || ''
            ).trim();
            return {
              blank_index: blank.blank_index,
              segment_index: segment.segment_index,
              user_answer: answer,
              correct_answer: blank.correct_answer,
              is_correct: Boolean(answer) && deps.checkAnswer(answer, blank),
              is_skipped: !answer,
              time_spent_seconds: 0,
            };
          });
        const good = graded.filter((row) => row.is_correct).length,
          missing = graded.filter((row) => row.is_skipped).length,
          bad = graded.length - good - missing;
        correct += good;
        skipped += missing;
        incorrect += bad;
        total += graded.length;
        const score = graded.length
          ? Math.round((good / graded.length) * 100)
          : 0;
        results.push({
          segment_index: segment.segment_index,
          text:
            source.settings?.show_transcript_after === false
              ? undefined
              : segment.text,
          full_transcript:
            source.settings?.show_transcript_after === false
              ? undefined
              : segment.text,
          total_blanks: graded.length,
          correct_count: good,
          incorrect_count: bad,
          skipped_count: missing,
          score_percent: score,
          time_spent_seconds: 0,
          answers: graded,
        });
        segmentAttempts.push({
          segment_index: segment.segment_index,
          total_blanks: graded.length,
          correct_blanks: good,
          incorrect_blanks: bad,
          skipped_blanks: missing,
          score_percent: score,
          time_spent_seconds: 0,
          replay_count: 0,
          answers: graded,
          started_at: attempt.started_at,
          completed_at: new Date(),
        });
      }
      const score = total ? Math.round((correct / total) * 100) : 0,
        elapsed =
          dto.total_time_seconds ??
          attempt.practice_state?.draft?.elapsed_seconds ??
          attempt.total_time_seconds;
      result = {
        session_id: `dict_${attempt._id}`,
        dictation_id: String(attempt.dictation_id),
        title: source.title,
        difficulty: attempt.difficulty,
        total_segments: segments.length,
        total_blanks: total,
        correct_count: correct,
        incorrect_count: incorrect,
        skipped_count: skipped,
        score_percent: score,
        weighted_score: Math.round(
          score *
            ({ EASY: 1, MEDIUM: 1.2, HARD: 1.5 }[attempt.difficulty] || 1),
        ),
        total_time_seconds: elapsed,
        total_hints_used: attempt.total_hints_used,
        status: 'COMPLETED',
        completed_at: new Date(),
        full_transcript:
          source.settings?.show_transcript_after === false
            ? undefined
            : source.transcript,
        segment_results: results,
        word_accuracy: {
          correct,
          incorrect,
          accuracy_percent:
            correct + incorrect
              ? Math.round((correct / (correct + incorrect)) * 100)
              : 0,
        },
      };
      await deps.attempts.collection.updateOne(
        where,
        {
          $set: {
            status: 'COMPLETED',
            completed_at: result.completed_at,
            segment_attempts: segmentAttempts,
            total_blanks: total,
            completed_segments: segments.length,
            correct_blanks: correct,
            incorrect_blanks: incorrect,
            skipped_blanks: skipped,
            score_percent: score,
            weighted_score: result.weighted_score,
            total_time_seconds: elapsed,
            'practice_state.result': result,
          },
          $unset: { 'practice_state.submitting': '' },
        },
        { session: transaction },
      );
    if (deps.mistakes) for (const segmentResult of result.segment_results) {
      const wrong = segmentResult.answers.filter(row => !row.is_correct && !row.is_skipped);
      if (!wrong.length) continue;
      const segment = segments.find(row => row.segment_index === segmentResult.segment_index);
      await deps.mistakes.createMistake({
          user_id: userId,
          question_id: `dictation:${attempt.dictation_id}:${segmentResult.segment_index}`,
          source_type: 'PRACTICE_SESSION', source_id: String(attempt._id),
          source_title: source.title, question_text: `${source.title} · Đoạn ${segmentResult.segment_index + 1}`,
          user_answer: JSON.stringify(wrong.map(row => row.user_answer)), correct_answer: JSON.stringify(wrong.map(row => row.correct_answer)),
          question_data: { listening_review: { part: 'DICTATION', audio_url: segment?.audio_url || source.audio_url, start_time: segment?.audio_url ? 0 : segment?.start_time, end_time: segment?.audio_url ? undefined : segment?.end_time, questions: wrong.map(row => ({ question_text: `Từ cần ôn ${row.blank_index + 1}`, correct_answer: row.correct_answer, was_incorrect: true })) } },
          classification_snapshot: { domain: 'LISTENING', exercise_type: 'DICTATION', context_id: source.context_id, cefr_level: source.cefr_level, listening_exercise_id: String(attempt.dictation_id) },
        }, transaction);
    }
      effects = { attempt, source, segments };
    });
  } catch (error: any) {
    if (
      error?.code === 20 ||
      /Transaction numbers are only allowed/.test(error?.message || '')
    )
      throw new ServiceUnavailableException(
        'Lưu kết quả Dictation cần MongoDB replica set/Atlas',
      );
    throw error;
  } finally {
    await transaction.endSession();
  }
  if (effects) {
    try {
      await deps.outbox.createEvent('user_queue', 'PRACTICE_COMPLETED', {
        event: 'PRACTICE_COMPLETED',
        event_id: `DICTATION:${userId}:${effects.attempt._id}`,
        user_id: userId,
        exercise_id: String(effects.attempt.dictation_id),
        domain: 'LISTENING',
        exercise_type: 'DICTATION',
        xp_earned: Math.round(result.score_percent / 10),
        overall_score: result.score_percent,
        duration_seconds: result.total_time_seconds,
      });
    } catch (error: any) {
      deps.logger.warn('Failed to send outbox event', error);
    }
    try {
      await deps.profile.updateListeningStats(userId, {
        questionsAttempted: result.total_blanks,
        questionsCorrect: result.correct_count,
        scorePercent: result.score_percent,
        timeSpentSeconds: result.total_time_seconds,
        cefrLevel: effects.attempt.cefr_level,
        part: 'DICTATION',
      });
    } catch (error: any) {
      deps.logger.warn('Failed to update profile', error);
    }
  }
  return result;
}

export async function dictationPracticeAction(
  action: 'segment' | 'hint' | 'replay',
  id: string,
  userId: string | undefined,
  dto: any,
  deps: any,
): Promise<any> {
  const where = ownedDictation(id, userId),
    transaction = await deps.attempts.db.startSession();
  let result: any;
  try {
    await transaction.withTransaction(async () => {
      const attempt = await deps.attempts.collection.findOne(where, {
        session: transaction,
      });
      if (!attempt)
        throw new NotFoundException('Không tìm thấy phiên dictation');
      if (attempt.status !== 'IN_PROGRESS')
        throw new BadRequestException('Phiên đã kết thúc');
      if (attempt.practice_state == null)
        await deps.attempts.collection.updateOne(
          where,
          { $set: { practice_state: {} } },
          { session: transaction },
        );
      const { source, segments, config } = await dictationMaterial(
        attempt,
        deps,
        transaction,
      );
      const segment = segments.find(
        (row) => row.segment_index === dto.segment_index,
      );
      if (!segment) throw new NotFoundException('Đoạn không thuộc phiên này');
      const hidden =
        attempt.practice_state?.hidden?.[String(segment.segment_index)] ||
        hiddenBlanks(segment, config.hide_ratio ?? 0.5, config.blank_types);
      const completed = (attempt.segment_attempts || []).some(
        (row) => row.segment_index === dto.segment_index,
      );
      if (completed && action !== 'replay')
        throw new ConflictException(
          'Đoạn đã kiểm tra, không thể thay đổi đáp án hoặc dùng gợi ý',
        );
      const groupIndex = segments.findIndex(
        (row) => row.segment_index === dto.segment_index,
      );
      const spent =
        attempt.practice_state?.draft?.group_elapsed?.[String(groupIndex)] || 0;
      if (action === 'hint' && !isRelaxedDictation(attempt.difficulty) && spent >= (config.time_per_segment || 60))
        throw new BadRequestException('Đoạn đã hết thời gian');
      const update: any = {};
      if (action === 'replay') {
        const used = Math.max(
            attempt.practice_state?.replays?.[String(segment.segment_index)] ||
              0,
            Math.max(
              0,
              (attempt.practice_state?.media_state?.[
                String(segment.segment_index)
              ]?.starts || 1) - 1,
            ),
          ),
          limit = listeningReplayLimit('dictation', config);
        const relaxed = isRelaxedDictation(attempt.difficulty);
        if (!relaxed && (config.allow_replay === false || used >= limit))
          throw new BadRequestException('Đã hết lượt phát lại');
        update.$set = {
          [`practice_state.replays.${segment.segment_index}`]: used + 1,
          [`practice_state.media_state.${segment.segment_index}`]: {
            starts: used + 2,
            completed: false,
          },
        };
        result = {
          audio_url: segment.audio_segment_url || source.audio_url || '',
          start_time: segment.audio_segment_url ? 0 : segment.start_time,
          end_time: segment.audio_segment_url
            ? segment.duration_seconds
            : segment.end_time,
          unlimited_replay: relaxed,
          remaining: relaxed ? null : limit - used - 1,
        };
      } else if (action === 'hint') {
        if (
          source.settings?.enable_hints === false ||
          attempt.practice_state?.enable_hints === false
        )
          throw new BadRequestException('Phiên không bật gợi ý');
        const blank = segment.blanks.find(
          (row) =>
            row.blank_index === dto.blank_index &&
            hidden.includes(row.blank_index),
        );
        if (!blank)
          throw new BadRequestException('Ô trống không thuộc phần đang luyện');
        const used = (attempt.hint_usage || []).filter(
          (row) =>
            row.segment_index === dto.segment_index &&
            row.blank_index === dto.blank_index,
        ).length;
        const segmentUsed = (attempt.hint_usage || []).filter(
          (row) => row.segment_index === dto.segment_index,
        ).length;
        const segmentLimit = source.settings?.max_hints_per_segment ?? 3;
        if (used >= 3 || segmentUsed >= segmentLimit)
          throw new BadRequestException('Đã hết gợi ý cho đoạn này');
        update.$push = {
          hint_usage: {
            segment_index: dto.segment_index,
            blank_index: dto.blank_index,
            hint_level: used + 1,
            used_at: new Date(),
          },
        };
        update.$inc = { total_hints_used: 1 };
        result = {
          hint: deps.generateHint(blank, used + 1, attempt.difficulty),
          hints_remaining: Math.max(
            0,
            Math.min(2 - used, segmentLimit - segmentUsed - 1),
          ),
        };
        update.$set = {
          [`practice_state.hints.${segment.segment_index}_${blank.blank_index}`]:
            result.hint,
        };
      } else {
        const previous = (attempt.segment_attempts || []).find(
          (row) => row.segment_index === dto.segment_index,
        );
        const answers: Record<string, string> = Object.fromEntries(
          (previous?.answers || []).map((row) => [
            String(row.blank_index),
            row.user_answer,
          ]),
        );
        const submitted = new Set<number>();
        for (const row of dto.answers || []) {
          if (
            !isRelaxedDictation(attempt.difficulty) &&
            spent >= (config.time_per_segment || 60) &&
            row.answer !==
              (attempt.practice_state?.draft?.answers?.[
                `${dto.segment_index}_${row.blank_index}`
              ] || '')
          )
            throw new ConflictException(
              'Đoạn đã hết thời gian, không thể đổi đáp án',
            );
          if (
            !segment.blanks.some(
              (blank) => blank.blank_index === row.blank_index,
            ) ||
            submitted.has(row.blank_index) ||
            typeof row.answer !== 'string' ||
            row.answer.length > 3000
          )
            throw new BadRequestException('Đáp án đoạn không hợp lệ');
          submitted.add(row.blank_index);
          answers[String(row.blank_index)] = row.answer;
        }
        const graded = segment.blanks
          .filter((blank) => hidden.includes(blank.blank_index))
          .map((blank) => {
            const answer = (answers[String(blank.blank_index)] || '').trim();
            return {
              segment_index: dto.segment_index,
              blank_index: blank.blank_index,
              user_answer: answer,
              correct_answer: blank.correct_answer,
              is_correct: Boolean(answer) && deps.checkAnswer(answer, blank),
              is_skipped: !answer,
              time_spent_seconds: 0,
            };
          });
        const good = graded.filter((row) => row.is_correct).length,
          missing = graded.filter((row) => row.is_skipped).length,
          score = graded.length ? Math.round((good / graded.length) * 100) : 0;
        const current = {
          segment_index: dto.segment_index,
          total_blanks: graded.length,
          correct_blanks: good,
          incorrect_blanks: graded.length - good - missing,
          skipped_blanks: missing,
          score_percent: score,
          answers: graded,
          replay_count: previous?.replay_count || 0,
          time_spent_seconds: dto.time_spent_seconds || 0,
          started_at: previous?.started_at || new Date(),
          completed_at: new Date(),
        };
        const all = [
          ...(attempt.segment_attempts || []).filter(
            (row) => row.segment_index !== dto.segment_index,
          ),
          current,
        ];
        const next = segments.find(
          (row) =>
            row.segment_index > dto.segment_index &&
            !all.some((entry) => entry.segment_index === row.segment_index),
        );
        update.$set = {
          segment_attempts: all,
          completed_segments: all.length,
          correct_blanks: all.reduce((sum, row) => sum + row.correct_blanks, 0),
          incorrect_blanks: all.reduce(
            (sum, row) => sum + row.incorrect_blanks,
            0,
          ),
          skipped_blanks: all.reduce((sum, row) => sum + row.skipped_blanks, 0),
          current_segment_index: next?.segment_index ?? dto.segment_index,
        };
        result = {
          success: true,
          segment_index: dto.segment_index,
          segment_score: score,
          correct_count: good,
          total_blanks: graded.length,
          has_next: Boolean(next),
          next_segment_index: next?.segment_index,
          answers:
            source.settings?.show_answers_immediately === true
              ? graded
              : undefined,
        };
      }
      if (action === 'segment')
        update.$set['practice_state.checked_results.' + dto.segment_index] = {
          score_percent: result.segment_score,
          answers: result.answers,
        };
      await deps.attempts.collection.updateOne(where, update, {
        session: transaction,
      });
    });
  } catch (error: any) {
    if (
      error?.code === 20 ||
      /Transaction numbers are only allowed/.test(error?.message || '')
    )
      throw new ServiceUnavailableException(
        'Lưu phiên Dictation cần MongoDB replica set/Atlas',
      );
    throw error;
  } finally {
    await transaction.endSession();
  }
  return result;
}
