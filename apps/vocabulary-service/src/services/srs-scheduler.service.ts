/**
 * @file srs-scheduler.service.ts
 * @description Lập lịch ôn tập lặp lại ngắt quãng (SRS Scheduler tích hợp Cognitive Weight)
 */

import { Injectable } from '@nestjs/common';
import { VocabDueType, VocabProgressStatus } from '../schemas/user-vocabulary-progress.schema';

export interface SrsCalculationInput {
  grade: number;            // 1 (Again), 2 (Hard), 3 (Good), 4 (Easy)
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  lapses: number;
  evidence_weight: number;  // 0.7 (Recognition) | 1.0 (Recall) | 1.2 (Production)
}

export interface SrsCalculationOutput {
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  lapses: number;
  due_at: Date;
  due_type: string;
  status: string;           // NEW | LEARNING | MASTERED
}

@Injectable()
export class SrsSchedulerService {
  /**
   * Lấy Cognitive Weight dựa trên Exercise Mode
   */
  getCognitiveWeight(mode: string): number {
    switch (mode) {
      case 'FLASHCARD':
      case 'MULTIPLE_CHOICE':
        return 0.7; // Recognition
      case 'REVERSE':
      case 'TYPE_WORD':
        return 1.0; // Active Recall
      case 'LISTEN_TYPE':
      case 'CONTEXT':
        return 1.2; // Application & Production
      default:
        return 1.0;
    }
  }

  /**
   * Tính toán các chỉ số SRS theo thuật toán SM-2 điều chỉnh Cognitive Weight
   */
  calculateNextReview(input: SrsCalculationInput): SrsCalculationOutput {
    let { repetitions, interval_days, ease_factor, lapses } = input;
    const { grade, evidence_weight } = input;
    const weight = Math.max(0.6, Math.min(evidence_weight || 1.0, 1.5));

    let dueType = VocabDueType.LEARNING;
    let status = VocabProgressStatus.LEARNING;

    if (grade >= 5) {
      // Thành thạo trực tiếp (Master)
      repetitions = Math.max(repetitions + 1, 5);
      interval_days = 30;
      dueType = VocabDueType.REVIEW;
      status = VocabProgressStatus.MASTERED;
      ease_factor = Math.min(3.0, Number((ease_factor + 0.15).toFixed(2)));
      const nextDueAt = new Date(Date.now() + interval_days * 24 * 60 * 60 * 1000);
      return {
        repetitions,
        interval_days,
        ease_factor,
        lapses,
        due_at: nextDueAt,
        due_type: dueType,
        status,
      };
    } else if (grade >= 3) {
      // Thành công (Good hoặc Easy)
      if (repetitions === 0) {
        interval_days = grade === 4 ? 3 : 1; // Easy: 3 ngày, Good: 1 ngày
      } else if (repetitions === 1) {
        interval_days = Math.max(2, Math.round((grade === 4 ? 7 : 4) * weight));
      } else {
        interval_days = Math.max(1, Math.round(interval_days * ease_factor * weight));
      }

      repetitions += 1;
      dueType = repetitions >= 3 ? VocabDueType.REVIEW : VocabDueType.LEARNING;

      // Mastered khi đã nhớ vững qua nhiều chu kỳ (interval >= 21 ngày hoặc repetitions >= 5)
      if (interval_days >= 21 || repetitions >= 5) {
        status = VocabProgressStatus.MASTERED;
      }
    } else if (grade === 2) {
      // Khó (Hard: 1-3 ngày)
      repetitions = Math.max(1, repetitions);
      interval_days = 1;
      lapses += 1;
      dueType = lapses >= 2 ? VocabDueType.RELEARNING : VocabDueType.LEARNING;
      status = VocabProgressStatus.LEARNING;
    } else {
      // Thất bại (Again / Học lại: 10 phút sau cho ôn lại)
      repetitions = 0;
      interval_days = 0;
      lapses += 1;
      dueType = VocabDueType.RELEARNING;
      status = VocabProgressStatus.LEARNING;
    }

    // Điều chỉnh Ease Factor: SM-2 formula
    ease_factor = Math.max(
      1.3,
      ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)),
    );
    ease_factor = Number(ease_factor.toFixed(2));

    // Nếu là Học lại (grade === 1): Lên lịch đúng 10 phút sau (10 * 60 * 1000 ms)
    const nextDueAt = grade === 1
      ? new Date(Date.now() + 10 * 60 * 1000)
      : new Date(Date.now() + interval_days * 24 * 60 * 60 * 1000);

    return {
      repetitions,
      interval_days,
      ease_factor,
      lapses,
      due_at: nextDueAt,
      due_type: dueType,
      status,
    };
  }
}
