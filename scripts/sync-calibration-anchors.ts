/**
 * Offline CLI backfill & sync script: extracts finalized teacher-graded Speaking/Writing
 * submissions from BOTH practice_db (writing_submissions, speaking_attempts) and
 * progress_db (user_skill_submissions) into ai_db.calibration_anchors, then invalidates
 * Redis calibration anchor cache.
 *
 * Uses the exact same extraction helpers as the realtime RabbitMQ Outbox sync.
 *
 * Usage:
 *   npx ts-node -r tsconfig-paths/register scripts/sync-calibration-anchors.ts --dry-run
 *   npx ts-node -r tsconfig-paths/register scripts/sync-calibration-anchors.ts --limit=500
 *
 * Environment:
 *   MONGODB_URI_PRACTICE  (optional if MONGODB_URI_PROGRESS is set)
 *   MONGODB_URI_PROGRESS  (optional — syncs Course Test teacher grades too)
 *   MONGODB_URI_AI        (required unless --dry-run)
 *   REDIS_URL             (optional — invalidates cached anchors after upsert)
 */
import 'dotenv/config';
import * as dns from 'dns';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import {
  buildCourseSkillCalibrationAnchor,
  buildSpeakingCalibrationAnchor,
  buildWritingCalibrationAnchor,
  CalibrationAnchorRecord,
} from '@libs/common/src/utils/calibration-anchor.util';

export const extractWritingAnchorFromSubmission = buildWritingCalibrationAnchor;
export const extractSpeakingAnchorFromAttempt = buildSpeakingCalibrationAnchor;
export const extractCourseSkillAnchorFromSubmission = buildCourseSkillCalibrationAnchor;

interface CliOptions {
  dryRun: boolean;
  limit: number;
}

function parseArgs(argv: string[]): CliOptions {
  const dryRun = argv.includes('--dry-run');
  const limitArg = argv.find((a) => a.startsWith('--limit='));
  const parsedLimit = limitArg ? Number(limitArg.split('=')[1]) : 500;
  return {
    dryRun,
    limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(5000, parsedLimit) : 500,
  };
}

async function invalidateRedisAnchorCache(redisUrl?: string): Promise<number> {
  if (!redisUrl) return 0;
  const client = new Redis(redisUrl, { maxRetriesPerRequest: 2, connectTimeout: 5000 });
  let deleted = 0;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', 'ai:calibration_anchors:v1:*', 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length) {
        deleted += await client.del(...keys);
      }
    } while (cursor !== '0');
  } finally {
    await client.quit().catch(() => client.disconnect());
  }
  return deleted;
}

async function main() {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch {
    // Ignore on restricted environments
  }

  const opts = parseArgs(process.argv.slice(2));
  const practiceUri = process.env.MONGODB_URI_PRACTICE;
  const progressUri = process.env.MONGODB_URI_PROGRESS;
  const aiUri = process.env.MONGODB_URI_AI;

  if (!practiceUri && !progressUri) {
    throw new Error('Missing MONGODB_URI_PRACTICE and MONGODB_URI_PROGRESS in environment.');
  }
  if (!opts.dryRun && !aiUri) {
    throw new Error('Missing MONGODB_URI_AI in environment (or run with --dry-run).');
  }

  const practiceConn = practiceUri ? await mongoose.createConnection(practiceUri).asPromise() : null;
  const progressConn = progressUri ? await mongoose.createConnection(progressUri).asPromise() : null;
  const aiConn = !opts.dryRun && aiUri ? await mongoose.createConnection(aiUri).asPromise() : null;

  try {
    const practiceTeacherFilter = {
      isDeleted: { $ne: true },
      $or: [
        { score_source: { $in: ['TEACHER_INDEPENDENT', 'TEACHER_CONSENSUS'] } },
        { grading_origin: 'TEACHER' },
        { 'teacher_consensus_summary.method': 'SINGLE_TEACHER' },
        { 'practice_review.status': 'RESOLVED' },
        { 'official_score_approval.status': 'APPROVED' },
      ],
    };

    const courseTeacherFilter = {
      isDeleted: { $ne: true },
      skill: { $in: ['WRITING', 'SPEAKING'] },
      $or: [
        { score_source: { $in: ['TEACHER_INDEPENDENT', 'TEACHER_CONSENSUS'] } },
        { is_teacher_reviewed: true },
        { status: 'TEACHER_REVIEWED' },
      ],
    };

    const [writingRows, speakingRows, courseRows] = await Promise.all([
      practiceConn
        ? practiceConn
            .collection('writing_submissions')
            .find(practiceTeacherFilter)
            .sort({ created_at: -1 })
            .limit(opts.limit)
            .toArray()
        : Promise.resolve([]),
      practiceConn
        ? practiceConn
            .collection('speaking_attempts')
            .find(practiceTeacherFilter)
            .sort({ created_at: -1 })
            .limit(opts.limit)
            .toArray()
        : Promise.resolve([]),
      progressConn
        ? progressConn
            .collection('user_skill_submissions')
            .find(courseTeacherFilter)
            .sort({ updated_at: -1, created_at: -1 })
            .limit(opts.limit)
            .toArray()
        : Promise.resolve([]),
    ]);

    const anchors: CalibrationAnchorRecord[] = [];
    for (const row of writingRows) {
      const anchor = buildWritingCalibrationAnchor(row);
      if (anchor) anchors.push(anchor);
    }
    for (const row of speakingRows) {
      const anchor = buildSpeakingCalibrationAnchor(row);
      if (anchor) anchors.push(anchor);
    }
    for (const row of courseRows) {
      const anchor = buildCourseSkillCalibrationAnchor(row);
      if (anchor) anchors.push(anchor);
    }

    let upserted = 0;
    let redisKeysInvalidated = 0;
    if (!opts.dryRun && aiConn && anchors.length) {
      const col = aiConn.collection('calibration_anchors');
      const now = new Date();
      const ops = anchors.map((anchor) => ({
        updateOne: {
          filter: { skill: anchor.skill, source_submission_id: anchor.source_submission_id },
          update: {
            $set: { ...anchor, updated_at: now },
            $setOnInsert: { created_at: now },
          },
          upsert: true,
        },
      }));
      const res = await col.bulkWrite(ops, { ordered: false });
      upserted = (res.upsertedCount || 0) + (res.modifiedCount || 0);
      redisKeysInvalidated = await invalidateRedisAnchorCache(process.env.REDIS_URL).catch(() => 0);
    }

    console.log(
      JSON.stringify(
        {
          dry_run: opts.dryRun,
          scanned: {
            practice_writing: writingRows.length,
            practice_speaking: speakingRows.length,
            course_skill: courseRows.length,
          },
          extracted_anchors: anchors.length,
          by_skill: {
            WRITING: anchors.filter((a) => a.skill === 'WRITING').length,
            SPEAKING: anchors.filter((a) => a.skill === 'SPEAKING').length,
          },
          by_band: {
            LOW: anchors.filter((a) => a.score_band === 'LOW').length,
            MID: anchors.filter((a) => a.score_band === 'MID').length,
            HIGH: anchors.filter((a) => a.score_band === 'HIGH').length,
          },
          upserted_count: upserted,
          redis_keys_invalidated: redisKeysInvalidated,
        },
        null,
        2,
      ),
    );
  } finally {
    if (practiceConn) await practiceConn.close();
    if (progressConn) await progressConn.close();
    if (aiConn) await aiConn.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[sync-calibration-anchors] ERROR:', err.message);
    process.exit(1);
  });
}
