/**
 * @file answer-evaluator.service.ts
 * @description Trọng tài chấm điểm câu trả lời phía server (Server-side Answer Evaluator)
 */

import { Injectable } from '@nestjs/common';
import { AnswerNormalizerService } from './answer-normalizer.service';
import { LearningAnswerResult, LearningMistakeType } from '../schemas/review-session-item.schema';

export interface EvaluationResult {
  result: LearningAnswerResult;
  is_correct: boolean;
  is_near_correct: boolean;
  mistake_type: LearningMistakeType;
  edit_distance: number;
  user_normalized: string;
  target_normalized: string;
  message?: string;
  srs_grade: number; // 1 (Again), 2 (Hard), 3 (Good), 4 (Easy)
}

@Injectable()
export class AnswerEvaluatorService {
  constructor(private readonly normalizer: AnswerNormalizerService) {}

  /**
   * Tính khoảng cách Levenshtein (Edit Distance) giữa 2 chuỗi
   */
  calculateLevenshteinDistance(a: string, b: string): number {
    if (a === b) return 0;
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // thay thế
            matrix[i][j - 1] + 1,     // chèn
            matrix[i - 1][j] + 1,     // xóa
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  /**
   * Đánh giá câu trả lời của học viên
   * @param rawAnswer Câu trả lời thô của người dùng
   * @param targetWord Từ mục tiêu cần trả lời
   * @param acceptedVariants Các biến thể được chấp nhận (synonyms, alternate spellings, short meaning)
   * @param mode Chế độ bài tập (TYPE_WORD, REVERSE, LISTEN_TYPE, etc.)
   */
  evaluate(
    rawAnswer: string,
    targetWord: string,
    acceptedVariants: string[] = [],
    mode: string = 'TYPE_WORD',
  ): EvaluationResult {
    const userNorm = this.normalizer.normalize(rawAnswer);
    const targetNorm = this.normalizer.normalize(targetWord);

    // 1. Exact match
    if (userNorm === targetNorm) {
      return {
        result: LearningAnswerResult.CORRECT,
        is_correct: true,
        is_near_correct: false,
        mistake_type: LearningMistakeType.NONE,
        edit_distance: 0,
        user_normalized: userNorm,
        target_normalized: targetNorm,
        srs_grade: 3, // Good
      };
    }

    // 2. Match with accepted variants
    for (const variant of acceptedVariants) {
      const variantNorm = this.normalizer.normalize(variant);
      if (variantNorm && userNorm === variantNorm) {
        return {
          result: LearningAnswerResult.CORRECT,
          is_correct: true,
          is_near_correct: false,
          mistake_type: LearningMistakeType.NONE,
          edit_distance: 0,
          user_normalized: userNorm,
          target_normalized: targetNorm,
          srs_grade: 3,
        };
      }
    }

    // 3. Typo Tolerance Check
    const targetLength = targetNorm.length;
    const distance = this.calculateLevenshteinDistance(userNorm, targetNorm);

    // Quy tắc: Từ có độ dài < 5 ký tự -> chỉ chấp nhận exact match, không typo tolerance
    if (targetLength < 5) {
      return {
        result: LearningAnswerResult.INCORRECT,
        is_correct: false,
        is_near_correct: false,
        mistake_type: mode === 'LISTEN_TYPE' ? LearningMistakeType.HEARING : LearningMistakeType.SPELLING,
        edit_distance: distance,
        user_normalized: userNorm,
        target_normalized: targetNorm,
        message: `Chưa chính xác! Đáp án đúng là: ${targetWord}`,
        srs_grade: 1, // Again
      };
    }

    // Quy tắc: Từ có độ dài >= 5 ký tự và distance == 1 -> NEAR_CORRECT
    if (distance === 1) {
      return {
        result: LearningAnswerResult.NEAR_CORRECT,
        is_correct: false, // NEAR_CORRECT không được coi hoàn toàn là CORRECT trong SRS
        is_near_correct: true,
        mistake_type: LearningMistakeType.SPELLING,
        edit_distance: 1,
        user_normalized: userNorm,
        target_normalized: targetNorm,
        message: `Suýt đúng rồi! Chú ý chính tả: ${targetWord}`,
        srs_grade: 2, // Hard
      };
    }

    // Distance > 1 -> INCORRECT
    return {
      result: LearningAnswerResult.INCORRECT,
      is_correct: false,
      is_near_correct: false,
      mistake_type: mode === 'LISTEN_TYPE' ? LearningMistakeType.HEARING : LearningMistakeType.MEANING,
      edit_distance: distance,
      user_normalized: userNorm,
      target_normalized: targetNorm,
      message: `Chưa chính xác! Đáp án đúng là: ${targetWord}`,
      srs_grade: 1, // Again
    };
  }
}
