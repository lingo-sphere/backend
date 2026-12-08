import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '@libs/common/src/redis/redis.service';
import {
  CalibrationAnchorPromptItem,
  CalibrationAnchorRecord,
  CalibrationScoreBand,
  CalibrationSkill,
  formatCalibrationAnchorsForPrompt,
  selectBalancedCalibrationAnchors,
} from '@libs/common/src/utils/calibration-anchor.util';
import {
  CalibrationAnchor,
  CalibrationAnchorDocument,
} from '../schemas/calibration-anchor.schema';

export interface CalibrationAnchorLookup {
  skill: CalibrationSkill;
  exercise_id?: string;
  exercise_type: string;
  cefr_level?: string;
  grading_standard?: string;
}

const DEFAULT_CACHE_TTL_SECONDS = 21600; // 6 hours
const CACHE_KEY_PREFIX = 'ai:calibration_anchors:v2';
const ALL_SCORE_BANDS: CalibrationScoreBand[] = ['LOW', 'MID', 'HIGH'];

@Injectable()
export class CalibrationAnchorService {
  private readonly logger = new Logger(CalibrationAnchorService.name);

  constructor(
    @InjectModel(CalibrationAnchor.name)
    private readonly anchorModel: Model<CalibrationAnchorDocument>,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private getSetting(key: string): string | undefined {
    const val = this.configService?.get<string>(key);
    return val !== undefined ? String(val) : process.env[key];
  }

  enabled(): boolean {
    return this.getSetting('CALIBRATION_ANCHORS_ENABLED') !== 'false';
  }

  private cacheTtlSeconds(): number {
    const parsed = Number(this.getSetting('CALIBRATION_ANCHORS_CACHE_TTL_SEC'));
    return Number.isFinite(parsed) && parsed >= 60 ? parsed : DEFAULT_CACHE_TTL_SECONDS;
  }

  buildCacheKey(query: CalibrationAnchorLookup): string {
    const standard = query.grading_standard === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
    const exId = (query.exercise_id || '_').trim().slice(0, 64);
    const exType = (query.exercise_type || 'UNKNOWN').trim().toUpperCase().slice(0, 48);
    const cefr = (query.cefr_level || 'ANY').trim().toUpperCase().slice(0, 16);
    return `${CACHE_KEY_PREFIX}:${query.skill}:${exId}:${exType}:${cefr}:${standard}`;
  }

  private async findBestForMissingBands(
    baseFilter: Record<string, any>,
    missingBands: CalibrationScoreBand[],
    tier: number,
  ): Promise<Array<CalibrationAnchorRecord & { _tier: number }>> {
    if (!missingBands.length) return [];
    const rows = await Promise.all(
      missingBands.map((band) =>
        this.anchorModel
          .findOne({ ...baseFilter, score_band: band })
          .sort({ verified_by_teachers_count: -1, updated_at: -1 })
          .lean()
          .exec(),
      ),
    );
    return rows
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .map((row) => ({ ...(row as unknown as CalibrationAnchorRecord), _tier: tier }));
  }

  /**
   * Three-tier O(log N) per-band lookup (NO vector DB, ZERO in-memory sort):
   *   Tier 1: Exact { skill, is_active, grading_standard, exercise_id, score_band }
   *   Tier 2: Missing bands from { skill, is_active, grading_standard, exercise_type, cefr_level, score_band }
   *   Tier 3: Remaining missing bands from { skill, is_active, grading_standard, exercise_type, score_band }
   * Reads at most 1 best document per band via ESR compound index, preventing skewed HIGH datasets
   * (1,000–100,000+ rows) from ever crowding out rare LOW/MID calibration anchors.
   * Cached in Redis (6h TTL). Fails open with [] on DB/Redis errors.
   */
  async findAnchors(query: CalibrationAnchorLookup): Promise<CalibrationAnchorPromptItem[]> {
    if (!this.enabled() || !query?.exercise_type) return [];

    const standard: 'PRACTICAL' | 'TOEIC' =
      query.grading_standard === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
    const cacheKey = this.buildCacheKey(query);

    if (this.redisService) {
      try {
        const cached = await this.redisService.get<CalibrationAnchorPromptItem[]>(cacheKey);
        if (Array.isArray(cached)) {
          return cached;
        }
      } catch {
        // Redis failure falls through to MongoDB safely
      }
    }

    try {
      const candidates: Array<CalibrationAnchorRecord & { _tier: number }> = [];
      const foundBands = new Set<CalibrationScoreBand>();
      const getMissingBands = () => ALL_SCORE_BANDS.filter((b) => !foundBands.has(b));
      const collect = (rows: Array<CalibrationAnchorRecord & { _tier: number }>) => {
        for (const row of rows) {
          candidates.push(row);
          foundBands.add(row.score_band);
        }
      };

      // Tier 1: exact exercise_id match (1 best doc per band in parallel)
      if (query.exercise_id?.trim()) {
        const exactRows = await this.findBestForMissingBands(
          {
            skill: query.skill,
            is_active: true,
            grading_standard: standard,
            exercise_id: query.exercise_id.trim(),
          },
          getMissingBands(),
          1,
        );
        collect(exactRows);
      }

      // Tier 2: fill only missing bands from exercise_type + cefr_level + grading_standard
      const missingAfterTier1 = getMissingBands();
      if (missingAfterTier1.length > 0) {
        const structuralFilter: Record<string, any> = {
          skill: query.skill,
          is_active: true,
          grading_standard: standard,
          exercise_type: query.exercise_type,
        };
        if (query.cefr_level?.trim()) {
          structuralFilter.cefr_level = query.cefr_level.trim().toUpperCase();
        }
        const structuralRows = await this.findBestForMissingBands(
          structuralFilter,
          missingAfterTier1,
          2,
        );
        collect(structuralRows);
      }

      // Tier 3 (relaxed CEFR): fill any remaining missing bands within same exercise_type & standard
      const missingAfterTier2 = getMissingBands();
      if (missingAfterTier2.length > 0 && query.cefr_level?.trim()) {
        const relaxedRows = await this.findBestForMissingBands(
          {
            skill: query.skill,
            is_active: true,
            grading_standard: standard,
            exercise_type: query.exercise_type,
          },
          missingAfterTier2,
          3,
        );
        collect(relaxedRows);
      }

      const balanced = selectBalancedCalibrationAnchors(candidates, 3);
      const formatted = formatCalibrationAnchorsForPrompt(balanced);

      if (this.redisService) {
        await this.redisService.set(cacheKey, formatted, this.cacheTtlSeconds()).catch(() => {});
      }

      return formatted;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`CalibrationAnchorService lookup failed (fail-open): ${msg}`);
      return [];
    }
  }

  async upsertAnchor(anchor: CalibrationAnchorRecord): Promise<{ upserted: boolean }> {
    if (
      !anchor ||
      !['SPEAKING', 'WRITING'].includes(anchor.skill) ||
      !anchor.exercise_type?.trim() ||
      !['LOW', 'MID', 'HIGH'].includes(anchor.score_band) ||
      !anchor.excerpt?.trim() ||
      !anchor.reviewer_rationale_short?.trim() ||
      !anchor.source_submission_id?.trim()
    ) {
      return { upserted: false };
    }

    await this.anchorModel.updateOne(
      {
        skill: anchor.skill,
        source_submission_id: anchor.source_submission_id.trim(),
      },
      {
        $set: {
          skill: anchor.skill,
          ...(anchor.exercise_id ? { exercise_id: String(anchor.exercise_id) } : {}),
          exercise_type: anchor.exercise_type.trim(),
          cefr_level: (anchor.cefr_level || 'B1').trim().toUpperCase(),
          grading_standard: anchor.grading_standard === 'TOEIC' ? 'TOEIC' : 'PRACTICAL',
          score_band: anchor.score_band,
          overall_score: anchor.overall_score,
          raw_score: anchor.raw_score ?? null,
          criteria_scores: anchor.criteria_scores || {},
          ...(anchor.task_outcome ? { task_outcome: anchor.task_outcome } : {}),
          excerpt: anchor.excerpt.trim().slice(0, 400),
          reviewer_rationale_short: anchor.reviewer_rationale_short.trim().slice(0, 300),
          source_submission_id: anchor.source_submission_id.trim(),
          verified_by_teachers_count: Math.max(1, Number(anchor.verified_by_teachers_count) || 1),
          is_active: anchor.is_active !== false,
          ...(anchor.rubric_version ? { rubric_version: anchor.rubric_version } : {}),
        },
      },
      { upsert: true },
    );

    await this.invalidateSkillCache(anchor.skill);
    return { upserted: true };
  }

  async invalidateSkillCache(skill: CalibrationSkill): Promise<void> {
    if (!this.redisService) return;
    await this.redisService.delByPattern(`${CACHE_KEY_PREFIX}:${skill}:*`).catch(() => {});
  }

  async invalidateCache(): Promise<void> {
    if (!this.redisService) return;
    await this.redisService.delByPattern(`${CACHE_KEY_PREFIX}:*`);
  }
}
