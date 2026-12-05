import { randomInt } from 'crypto';
import { Types } from 'mongoose';

export interface FairRandomAttemptStat {
  count: number;
  lastWrong?: boolean;
}

/**
 * Unbiased Fisher-Yates shuffle using crypto.randomInt.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Fair Distribution (No-Miss Round-Robin) Random Selection:
 * 1. Groups candidates by how many times the user has attempted them (0 -> 1 -> 2 -> ...).
 * 2. Tier 0 (unseen items) is shuffled uniformly and always picked before any seen item.
 *    => With N items and K per session, ceil(N / K) sessions cover 100% of items with 0 omissions.
 * 3. For tiers with count > 0, items answered wrong most recently are prioritized ahead of
 *    previously-correct items within the same tier, while still randomly shuffled within each bucket.
 */
export function selectFairRandom<T>(
  items: readonly T[],
  limit: number,
  getKey: (item: T) => string,
  statsMap: Map<string, FairRandomAttemptStat>,
): T[] {
  if (!items.length || limit <= 0) return [];

  const buckets = new Map<number, { wrong: T[]; other: T[] }>();

  for (const item of items) {
    const stat = statsMap.get(getKey(item));
    const count = stat?.count ?? 0;
    let bucket = buckets.get(count);
    if (!bucket) {
      bucket = { wrong: [], other: [] };
      buckets.set(count, bucket);
    }
    if (count > 0 && stat?.lastWrong) {
      bucket.wrong.push(item);
    } else {
      bucket.other.push(item);
    }
  }

  const sortedCounts = Array.from(buckets.keys()).sort((a, b) => a - b);
  const selected: T[] = [];

  for (const count of sortedCounts) {
    if (selected.length >= limit) break;
    const bucket = buckets.get(count)!;
    const ordered =
      count > 0
        ? [...cryptoShuffle(bucket.wrong), ...cryptoShuffle(bucket.other)]
        : cryptoShuffle(bucket.other);
    for (const item of ordered) {
      selected.push(item);
      if (selected.length >= limit) break;
    }
  }

  return selected;
}

function toMixedIdList(rawIds: readonly (string | Types.ObjectId)[]): (string | Types.ObjectId)[] {
  const seen = new Set<string>();
  const result: (string | Types.ObjectId)[] = [];
  for (const raw of rawIds) {
    if (!raw) continue;
    const str = String(raw);
    if (seen.has(str)) continue;
    seen.add(str);
    result.push(str);
    if (Types.ObjectId.isValid(str)) {
      result.push(new Types.ObjectId(str));
    }
  }
  return result;
}

/**
 * Loads per-question attempt counts and latest-wrong flag from practice_attempts.
 * Matches both ObjectId and string question_id values safely.
 */
export async function loadAttemptStatsByQuestionId(
  attemptModel: any,
  userId: string | undefined,
  questionIds: readonly (string | Types.ObjectId)[],
  domain?: string,
): Promise<Map<string, FairRandomAttemptStat>> {
  const map = new Map<string, FairRandomAttemptStat>();
  if (!userId || !questionIds.length || typeof attemptModel?.aggregate !== 'function') {
    return map;
  }

  const mixedIds = toMixedIdList(questionIds);
  if (!mixedIds.length) return map;

  const match: Record<string, any> = {
    user_id: userId,
    question_id: { $in: mixedIds },
  };
  if (domain) {
    match.domain = domain;
  }

  const rows = await attemptModel.aggregate([
    { $match: match },
    { $sort: { created_at: -1, _id: -1 } },
    {
      $group: {
        _id: { $toString: '$question_id' },
        count: { $sum: 1 },
        latestCorrect: { $first: '$is_correct' },
      },
    },
  ]);

  for (const row of rows || []) {
    if (!row?._id) continue;
    map.set(String(row._id), {
      count: Number(row.count) || 0,
      lastWrong: row.latestCorrect === false,
    });
  }

  return map;
}

/**
 * Loads per-exercise attempt counts (counting distinct sessions so multi-question
 * exercises like Listening Part 3/4 count as 1 attempt per session) and whether any
 * question was wrong in the most recent session for that exercise.
 */
export async function loadAttemptStatsByExerciseId(
  attemptModel: any,
  userId: string | undefined,
  exerciseIds: readonly (string | Types.ObjectId)[],
  domain?: string,
): Promise<Map<string, FairRandomAttemptStat>> {
  const map = new Map<string, FairRandomAttemptStat>();
  if (!userId || !exerciseIds.length || typeof attemptModel?.aggregate !== 'function') {
    return map;
  }

  const stringIds = Array.from(new Set(exerciseIds.map((id) => String(id)).filter(Boolean)));
  const mixedIds = toMixedIdList(stringIds);
  if (!stringIds.length) return map;

  const match: Record<string, any> = {
    user_id: userId,
    $or: [
      { exercise_id: { $in: stringIds } },
      { question_id: { $in: mixedIds } },
    ],
  };
  if (domain) {
    match.domain = domain;
  }

  const rows = await attemptModel.aggregate([
    { $match: match },
    { $sort: { created_at: -1, _id: -1 } },
    {
      $addFields: {
        _fairExerciseKey: {
          $ifNull: ['$exercise_id', { $toString: '$question_id' }],
        },
        _fairSessionKey: {
          $ifNull: [{ $toString: '$session_id' }, { $toString: '$_id' }],
        },
      },
    },
    {
      $group: {
        _id: {
          exerciseKey: '$_fairExerciseKey',
          sessionKey: '$_fairSessionKey',
        },
        latestAt: { $first: '$created_at' },
        anyWrong: {
          $max: {
            $cond: [{ $eq: ['$is_correct', false] }, 1, 0],
          },
        },
      },
    },
    { $sort: { latestAt: -1 } },
    {
      $group: {
        _id: '$_id.exerciseKey',
        count: { $sum: 1 },
        lastWrongNum: { $first: '$anyWrong' },
      },
    },
  ]);

  for (const row of rows || []) {
    if (!row?._id) continue;
    map.set(String(row._id), {
      count: Number(row.count) || 0,
      lastWrong: Number(row.lastWrongNum) === 1,
    });
  }

  return map;
}
