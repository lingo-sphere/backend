/** Conservative repair: never infer per-review order from aggregate SRS counters. */
export async function inspectWeaknessHistory(db: any, row: any) {
  if (row.history_version === 2 && row.stats_version === 2)
    return { reason: 'ALREADY_VERIFIED', patch: null };
  if (!row.target_id || !['grammar', 'context'].includes(row.weakness_type))
    return { reason: 'UNKNOWN_TOPIC', patch: null };
  const topicKey = `classification_snapshot.${
    row.weakness_type === 'grammar' ? 'grammar_knowledge_id' : 'context_id'
  }`;
  const topic = {
    user_id: row.user_id,
    [topicKey]: row.target_id,
    isDeleted: { $ne: true },
  };
  const reviewed = await db
    .collection('user_mistakes')
    .findOne({
      ...topic,
      $or: [
        { last_reviewed_at: { $type: 'date' } },
        { total_practice_correct: { $gt: 0 } },
      ],
    });
  if (reviewed) return { reason: 'REVIEW_HISTORY_NOT_RECORDED', patch: null };
  const match = {
    ...topic,
    ...(row.weakness_type === 'grammar' ? { domain: 'GRAMMAR' } : {}),
    is_correct: { $type: 'bool' },
  };
  const [stats] = await db
    .collection('practice_attempts')
    .aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          wrong: { $sum: { $cond: ['$is_correct', 0, 1] } },
          domains: { $addToSet: '$domain' },
        },
      },
    ])
    .toArray();
  if (
    !stats ||
    stats.wrong !== row.total_mistakes ||
    stats.total < row.total_attempts
  ) {
    return { reason: 'INCOMPLETE_OR_MISMATCHED_ATTEMPTS', patch: null };
  }
  const recent = await db
    .collection('practice_attempts')
    .find(match)
    .sort({ created_at: -1, _id: -1 })
    .limit(5)
    .toArray();
  const history = recent.reverse().map((a) => a.is_correct);
  const recentRate = history.slice(-3).filter(Boolean).length / 3;
  const olderRate = history.slice(0, 2).filter(Boolean).length / 2;
  const accuracy = Math.round(
    ((stats.total - stats.wrong) / stats.total) * 100,
  );
  const lastWrong = await db
    .collection('practice_attempts')
    .find({ ...match, is_correct: false })
    .sort({ created_at: -1, _id: -1 })
    .limit(1)
    .toArray();
  const lastMistake = lastWrong[0]?.created_at;
  const recency = lastMistake
    ? Math.max(
        0,
        1 - (Date.now() - new Date(lastMistake).getTime()) / 604800000,
      ) * 30
    : 0;
  const domains = stats.domains.map((d) => String(d).toLowerCase());
  return {
    reason: 'RECONSTRUCTED_FROM_RECORDED_ATTEMPTS',
    patch: {
      last_5_attempts: history,
      history_version: 2,
      stats_version: 2,
      total_attempts: stats.total,
      total_mistakes: stats.wrong,
      accuracy_rate: accuracy,
      trend:
        history.length < 5
          ? 'STABLE'
          : recentRate > olderRate
          ? 'IMPROVING'
          : recentRate < olderRate
          ? 'DECLINING'
          : 'STABLE',
      priority: Math.round(
        (1 - accuracy / 100) * 50 +
          recency +
          Math.min(stats.wrong / 10, 1) * 20,
      ),
      domain: domains.length === 1 ? domains[0] : 'mixed',
      history_repaired_at: new Date(),
    },
  };
}

export async function repairWeaknessHistory(db: any, row: any, patch: any) {
  // Backup first. A concurrent learner update prevents the compare-and-set below.
  await db.collection('dashboard_weakness_history_repairs').updateOne(
    { _id: row._id },
    {
      $setOnInsert: {
        user_id: row.user_id,
        saved_at: new Date(),
        before: {
          history_version: row.history_version,
          stats_version: row.stats_version,
          last_5_attempts: row.last_5_attempts,
          total_attempts: row.total_attempts,
          total_mistakes: row.total_mistakes,
          accuracy_rate: row.accuracy_rate,
          trend: row.trend,
          priority: row.priority,
          domain: row.domain,
        },
        proposed: patch,
      },
    },
    { upsert: true },
  );
  const result = await db
    .collection('user_weaknesses')
    .updateOne(
      {
        _id: row._id,
        updated_at: row.updated_at ?? { $exists: false },
        total_attempts: row.total_attempts,
        total_mistakes: row.total_mistakes,
        last_5_attempts: row.last_5_attempts ?? { $exists: false },
        history_version: row.history_version ?? { $exists: false },
        stats_version: row.stats_version ?? { $exists: false },
      },
      { $set: { ...patch, updated_at: new Date() } },
    );
  return result.modifiedCount === 1;
}
