import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { createHash } from 'crypto';
import { assertListeningTime } from './listening-policy';

export const PART_EXERCISE_TYPES = {
  1: 'PICTURE_DESCRIPTION',
  2: 'QUESTION_RESPONSE',
  3: 'SHORT_CONVERSATION',
  4: 'SHORT_TALK',
};

export function ownedPartSession(
  id: string,
  userId: string | undefined,
  part: number,
) {
  if (!userId || !Types.ObjectId.isValid(id))
    throw new NotFoundException('Không tìm thấy phiên luyện tập');
  return {
    _id: new Types.ObjectId(id),
    user_id: userId,
    domain: 'LISTENING',
    exercise_type: PART_EXERCISE_TYPES[part],
    isDeleted: { $ne: true },
  };
}

export async function finishListeningPart(
  part: 2 | 3 | 4,
  userId: string | undefined,
  dto: any,
  deps: {
    sessions: any;
    source: any;
    items: any;
    attempts: any;
    partAttempts: any;
    mistakes: any;
    profile: any;
    outbox: any;
    logger: any;
  },
): Promise<any> {
  const where = ownedPartSession(dto.session_id, userId, part);
  const transaction = await deps.sessions.db.startSession();
  let result: any,
    effects: any = null;
  try {
    await transaction.withTransaction(async () => {
      effects = null;
      const session = await deps.sessions.collection.findOne(where, {
        session: transaction,
      });
      if (!session)
        throw new NotFoundException('Không tìm thấy phiên luyện tập');
      if (
        session.status === 'COMPLETED' &&
        session.metadata?.listening_result
      ) {
        result = session.metadata.listening_result;
        return;
      }
      if (dto.expected_draft_revision !== undefined && (session.metadata?.listening_draft?.revision || 0) !== dto.expected_draft_revision) throw new ConflictException('Tiến độ đã thay đổi trước khi nộp. Hãy tải bản đã lưu.');
      if (session.status !== 'IN_PROGRESS')
        throw new BadRequestException('Phiên đã kết thúc');
      if (session.metadata == null)
        await deps.sessions.collection.updateOne(
          where,
          { $set: { metadata: {} } },
          { session: transaction },
        );
      assertListeningTime(session, dto.answers);
      const answers = {
        ...(session.answers || {}),
        ...(session.metadata?.listening_draft?.answers || {}),
        ...(dto.answers || {}),
      };
      const validKeys = new Set<string>();
      for (let i = 0; i < session.exercise_ids.length; i++)
        for (let q = 0; q < (part === 2 ? 1 : 3); q++)
          validKeys.add(part === 2 ? String(i) : `${i}_${q}`);
      for (const [key, answer] of Object.entries(answers))
        if (
          !validKeys.has(key) ||
          typeof answer !== 'string' ||
          ![
            ...(part === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']),
            '__SKIPPED__',
          ].includes(answer)
        )
          throw new BadRequestException(
            'Đáp án hoặc chỉ số câu hỏi không hợp lệ',
          );
      for (const key of dto.skipped_indices || []) {
        if (!validKeys.has(String(key)))
          throw new BadRequestException('Chỉ số câu bỏ qua không hợp lệ');
        if (!answers[String(key)]) answers[String(key)] = '__SKIPPED__';
      }
      await deps.sessions.collection.updateOne(
        where,
        { $set: { 'metadata.listening_submitting': true } },
        { session: transaction },
      );
      const dtoTime = Number(dto.total_time_seconds);
      const draftElapsed = Number(
        session.metadata?.listening_draft?.elapsed_seconds,
      );
      const totalTimeSeconds = Math.max(
        0,
        Math.round(
          Number.isFinite(dtoTime) && dtoTime > 0
            ? dtoTime
            : Number.isFinite(draftElapsed) && draftElapsed > 0
            ? draftElapsed
            : 0,
        ),
      );
      const totalQuestions = Math.max(
        1,
        session.exercise_ids.length * (part === 2 ? 1 : 3),
      );
      const details: any[] = [],
        itemIds: string[] = [],
        summaries: any[] = [],
        mistakes: any[] = [];
      const breakdown: Record<string, any> = {};
      let correct = 0,
        incorrect = 0,
        skipped = 0;
      for (let index = 0; index < session.exercise_ids.length; index++) {
        const source = await deps.source.collection.findOne(
          { _id: new Types.ObjectId(session.exercise_ids[index]) },
          { session: transaction },
        );
        if (!source)
          throw new NotFoundException('Nội dung của phiên không còn tồn tại');
        let groupCorrect = 0;
        const reviewQuestions: any[] = [];
        for (let q = 0; q < (part === 2 ? 1 : 3); q++) {
          const question =
            part === 2
              ? source
              : source.questions?.find((row) => row.question_index === q);
          if (!question)
            throw new BadRequestException(
              'Hội thoại/bài nói phải giữ đủ ba câu hỏi',
            );
          const key = part === 2 ? String(index) : `${index}_${q}`;
          const answer = answers[key] || '__SKIPPED__',
            wasSkipped = answer === '__SKIPPED__';
          const correctAnswer = question.correct_answer?.toUpperCase().trim();
          if (
            !correctAnswer ||
            !question.options?.some((option) => option.key === correctAnswer)
          )
            throw new BadRequestException('Đáp án nguồn chưa hợp lệ');
          const isCorrect = !wasSkipped && answer === correctAnswer;
          if (wasSkipped) skipped++;
          else if (isCorrect) {
            correct++;
            groupCorrect++;
          } else incorrect++;
          const sourceId = String(source._id);
          const legacyField = {
            2: 'listening_question_response_id',
            3: 'listening_conversation_id',
            4: 'listening_talk_id',
          }[part];
          const reference = {
            domain: 'LISTENING',
            exercise_type: PART_EXERCISE_TYPES[part],
            $or: [
              { listening_exercise_id: sourceId },
              { [legacyField]: sourceId },
              ...(part === 2
                ? []
                : [
                    {
                      [`question_data.${
                        part === 3 ? 'conversation_id' : 'talk_id'
                      }`]: sourceId,
                    },
                  ]),
            ],
          };
          const candidates = await deps.items.collection
            .find(reference, { session: transaction })
            .toArray();
          let item = candidates.find(
            (row) =>
              row.question_number === q ||
              row.question_data?.question_index === q ||
              (part === 2 && !row.isDeleted),
          );
          if (!item) {
            const stableId = new Types.ObjectId(
              createHash('sha256')
                .update(`listening:${part}:${sourceId}:${q}`)
                .digest('hex')
                .slice(0, 24),
            );
            const snapshot = new deps.items({
              _id: stableId,
              domain: 'LISTENING',
              exercise_type: PART_EXERCISE_TYPES[part],
              question_type: 'MULTIPLE_CHOICE',
              listening_exercise_id: sourceId,
              question_number: q,
              question_text_en:
                question.question_text || question.transcript || source.title,
              question_data: {
                options: question.options,
                correct_answer: correctAnswer,
                question_index: q,
              },
              context_id: source.context_id,
              cefr_level: source.cefr_level,
              status: source.status || 'PUBLISHED',
              isDeleted: Boolean(source.isDeleted),
              created_at: new Date(),
              updated_at: new Date(),
            });
            await snapshot.validate();
            await deps.items.collection.updateOne(
              { _id: stableId },
              { $setOnInsert: snapshot.toObject() },
              { upsert: true, session: transaction },
            );
            item = snapshot;
          }
          itemIds.push(String(item._id));
          const questionIdx = itemIds.length - 1;
          const questionTimeSpentSeconds =
            Math.floor(totalTimeSeconds / totalQuestions) +
            (questionIdx < totalTimeSeconds % totalQuestions ? 1 : 0);
          const classification = {
            domain: 'LISTENING',
            exercise_type: PART_EXERCISE_TYPES[part],
            context_id: source.context_id,
            cefr_level: source.cefr_level,
            listening_exercise_id: sourceId,
          };
          await deps.attempts.create(
            [
              {
                user_id: userId,
                session_id: dto.session_id,
                question_id: item._id,
                exercise_id: sourceId,
                user_answer: wasSkipped ? '' : answer,
                correct_answer: correctAnswer,
                is_correct: isCorrect,
                was_skipped: wasSkipped,
                question_index: questionIdx,
                time_spent_seconds: questionTimeSpentSeconds,
                domain: 'LISTENING',
                classification_snapshot: classification,
              },
            ],
            { session: transaction },
          );
          const detail: any = {
            question_index: part === 2 ? index : q,
            question_id: String(item._id),
            question_text: question.question_text || question.transcript || '',
            question_type: question.question_type,
            user_answer: wasSkipped ? '' : answer,
            correct_answer:
              question.options.find((option) => option.key === correctAnswer)
                ?.text || correctAnswer,
            is_correct: isCorrect,
            explanation: question.explanation,
            explanation_vi: question.explanation_vi,
            ...(part === 3
              ? { conversation_index: index, conversation_id: sourceId }
              : part === 4
              ? { talk_index: index, talk_id: sourceId }
              : {}),
          };
          if (part === 2 && !wasSkipped && !isCorrect) {
            const distractor = question.distractors?.find(
              (row) => row.option_key === answer,
            );
            detail.distractor_reason = distractor?.reason;
            detail.distractor_reason_vi = distractor?.reason_vi;
          }
          details.push(detail);
          const type = question.question_type || 'GENERAL';
          breakdown[type] ||= { total: 0, correct: 0, percent: 0 };
          breakdown[type].total++;
          if (isCorrect) breakdown[type].correct++;
          reviewQuestions.push({
            question_text: detail.question_text,
            options: question.options.map((option) => ({ key: option.key, text: option.text })),
            correct_answer: correctAnswer,
            user_answer: wasSkipped ? '' : answer,
            was_incorrect: !wasSkipped && !isCorrect,
            explanation: question.explanation,
          });
        }
        if (reviewQuestions.some(q => q.was_incorrect)) {
          const transcriptText = String(
            source.transcript ||
              (Array.isArray(source.segments)
                ? source.segments
                    .map((seg: any) =>
                      seg?.text
                        ? seg.speaker
                          ? `${seg.speaker}: ${seg.text}`
                          : String(seg.text)
                        : '',
                    )
                    .filter(Boolean)
                    .join('\n')
                : ''),
          ).trim();
          const fallbackContext = !transcriptText
            ? reviewQuestions
                .map((q) => {
                  const opts = Array.isArray(q.options)
                    ? q.options
                        .filter((o: any) => typeof o?.text === 'string' && o.text.trim())
                        .map((o: any) => `${o.key}. ${o.text.trim()}`)
                        .join(' | ')
                    : '';
                  return [q.question_text, opts].filter(Boolean).join(' — ');
                })
                .filter(Boolean)
                .join('\n')
                .trim() || String(source.title || '').trim()
            : '';
          mistakes.push({
            user_id: userId,
            question_id: `listening:${part}:${source._id}`,
            source_type: 'PRACTICE_SESSION',
            source_id: dto.session_id,
            source_title: source.title || `Part ${part}`,
            question_text: source.title || reviewQuestions[0].question_text || `Listening Part ${part}`,
            user_answer: JSON.stringify(reviewQuestions.map(q => q.user_answer)),
            correct_answer: JSON.stringify(reviewQuestions.map(q => q.correct_answer)),
            question_data: {
              ...(transcriptText
                ? { transcript: transcriptText.slice(0, 4000) }
                : fallbackContext
                ? { context: fallbackContext.slice(0, 4000) }
                : {}),
              listening_review: { part, audio_url: source.audio_url, image_url: source.image_url, questions: reviewQuestions },
            },
            classification_snapshot: { domain: 'LISTENING', exercise_type: PART_EXERCISE_TYPES[part], context_id: source.context_id, cefr_level: source.cefr_level, listening_exercise_id: String(source._id) },
          });
        }
        if (part !== 2)
          summaries.push({
            [`${part === 3 ? 'conversation' : 'talk'}_index`]: index,
            [`${part === 3 ? 'conversation' : 'talk'}_id`]: String(source._id),
            title: source.title,
            [`${part === 3 ? 'conversation' : 'talk'}_type`]:
              source[part === 3 ? 'conversation_type' : 'talk_type'],
            correct_count: groupCorrect,
            total_count: 3,
            score_percent: Math.round((groupCorrect / 3) * 100),
          });
      }
      const total = details.length,
        score = total ? Math.round((correct / total) * 100) : 0;
      for (const row of Object.values(breakdown))
        row.percent = Math.round((row.correct / row.total) * 100);
      const elapsed = totalTimeSeconds;
      result = {
        session_id: dto.session_id,
        part_number: part,
        total_questions: total,
        correct_count: correct,
        incorrect_count: incorrect,
        skipped_count: skipped,
        score_percent: score,
        total_time_seconds: elapsed,
        status: 'COMPLETED',
        completed_at: new Date(),
        details,
        question_type_breakdown: breakdown,
        ...(part === 3
          ? {
              total_conversations: summaries.length,
              conversation_results: summaries,
            }
          : part === 4
          ? { total_talks: summaries.length, talk_results: summaries }
          : {}),
      };
      const [partAttempt] = await deps.partAttempts.create(
        [
          {
            user_id: userId,
            session_id: dto.session_id,
            part_number: part,
            answers: details.map((detail) => ({
              question_index: detail.question_index,
              item_id:
                detail.conversation_id ||
                detail.talk_id ||
                session.exercise_ids[detail.question_index],
              item_type:
                part === 2
                  ? 'QUESTION_RESPONSE'
                  : part === 3
                  ? 'CONVERSATION'
                  : 'TALK',
              question_id: part === 2 ? undefined : detail.question_index,
              user_answer: detail.user_answer,
              correct_answer: detail.correct_answer,
              is_correct: detail.is_correct,
              was_skipped: !detail.user_answer,
              context_id: session.context_id,
            })),
            total_questions: total,
            correct_count: correct,
            incorrect_count: incorrect,
            skipped_count: skipped,
            score_percent: score,
            total_time_seconds: elapsed,
            question_type_breakdown: breakdown,
            status: 'COMPLETED',
          },
        ],
        { session: transaction },
      );
      await deps.sessions.collection.updateOne(
        where,
        {
          $set: {
            status: 'COMPLETED',
            answers,
            question_ids: itemIds,
            total_questions: total,
            answered_questions: total - skipped,
            correct_answers: correct,
            score_percent: score,
            ...(totalTimeSeconds > 0
              ? { time_spent_seconds: totalTimeSeconds }
              : {}),
            completed_at: result.completed_at,
            'metadata.listening_result': result,
          },
          $unset: { 'metadata.listening_submitting': '' },
        },
        { session: transaction },
      );
      for (const mistake of mistakes) await deps.mistakes.createMistake(mistake, transaction);
      effects = { id: String(partAttempt._id), session };
    });
  } catch (error: any) {
    if (
      error?.code === 20 ||
      /Transaction numbers are only allowed/.test(error?.message || '')
    )
      throw new ServiceUnavailableException(
        'Lưu kết quả Listening cần MongoDB replica set/Atlas',
      );
    throw error;
  } finally {
    await transaction.endSession();
  }
  if (effects) {
    try {
      await deps.outbox.createEvent('user_queue', 'PRACTICE_COMPLETED', {
        event: 'PRACTICE_COMPLETED',
        event_id: `LISTENING_PART${part}:${userId}:${effects.id}`,
        user_id: userId,
        exercise_id: effects.id,
        session_id: dto.session_id,
        domain: 'LISTENING',
        toeic_part: part,
        context_id: effects.session.context_id,
        xp_earned: Math.round(result.score_percent / 10),
        overall_score: result.score_percent,
        duration_seconds: result.total_time_seconds,
      });
    } catch (error: any) {
      deps.logger.warn('Failed to send outbox event', error);
    }
    try {
      await deps.profile.updateListeningStats(userId, {
        questionsAttempted: result.total_questions,
        questionsCorrect: result.correct_count,
        scorePercent: result.score_percent,
        timeSpentSeconds: result.total_time_seconds,
        cefrLevel: effects.session.cefr_level,
        part: `PART${part}`,
      });
    } catch (error: any) {
      deps.logger.warn('Failed to update profile', error);
    }
  }
  return result;
}
