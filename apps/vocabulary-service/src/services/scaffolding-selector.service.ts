/**
 * @file scaffolding-selector.service.ts
 * @description Bộ chọn bài tập thích ứng theo phương pháp sư phạm Dựng - Rút giàn giáo (Scaffolding Fading)
 */

import { Injectable } from '@nestjs/common';

export type AdaptiveExerciseMode =
  | 'FLASHCARD'
  | 'MULTIPLE_CHOICE'
  | 'REVERSE'
  | 'TYPE_WORD'
  | 'LISTEN_TYPE'
  | 'CONTEXT';

@Injectable()
export class ScaffoldingSelectorService {
  /**
   * Chọn dạng bài tập tối ưu nhất cho từ vựng dựa trên trạng thái học tập
   * @param progress Bản ghi tiến độ của từ vựng (UserVocabularyProgress)
   * @param sessionMode Chế độ học do user chọn (SMART_ADAPTIVE, FLASHCARD_ONLY, etc.)
   * @param queueStage Giai đoạn hiện tại của từ trong phiên học (NEW, REVIEW, LEARNING, MASTERED)
   * @param consecutiveCorrect Số lần làm đúng liên tiếp trong phiên
   * @param incorrectAttempts Số lần làm sai trong phiên
   * @param sessionType Loại phiên học (LEARN_NEW hoặc REVIEW)
   * @param sourceType Nguồn của phiên học (DECK, TOPIC, WRONG_WORDS, DUE_SRS)
   */
  selectExerciseMode(
    progress: any,
    sessionMode: string = 'SMART_ADAPTIVE',
    queueStage: string = 'NEW',
    consecutiveCorrect: number = 0,
    incorrectAttempts: number = 0,
    sessionType: string = 'LEARN_NEW',
    sourceType?: string,
  ): AdaptiveExerciseMode {
    // 1. Ưu tiên cao nhất: Lựa chọn chế độ học cụ thể của người dùng (Explicit Mode Override)
    if (sessionMode === 'FLASHCARD_ONLY' || sessionMode === 'FLASHCARD') {
      return 'FLASHCARD';
    }
    if (sessionMode === 'QUIZ_ONLY' || sessionMode === 'MULTIPLE_CHOICE') {
      return 'MULTIPLE_CHOICE';
    }
    if (sessionMode === 'TYPE_ONLY' || sessionMode === 'TYPE_WORD') {
      return 'TYPE_WORD';
    }
    if (sessionMode === 'LISTEN_ONLY' || sessionMode === 'LISTEN_TYPE') {
      return 'LISTEN_TYPE';
    }
    if (sessionMode === 'CONTEXT_ONLY' || sessionMode === 'CONTEXT') {
      return 'CONTEXT';
    }
    if (sessionMode === 'REVERSE') {
      return 'REVERSE';
    }

    // 2. Chặng PHỤC HỒI LỖI SAI (RECOVERY / SECOND CHANCE):
    // Khi người học đang sửa lại các câu làm sai ở cuối phiên.
    // Chuẩn sư phạm: KHÔNG lướt qua bằng Flashcard tự đánh giá thụ động,
    // mà yêu cầu Active Recall qua bài kiểm tra thực chất!
    if (queueStage === 'RECOVERY') {
      // Nếu đã sai nhiều lần (>= 2 lần) -> Dùng MULTIPLE_CHOICE (Scaffolding nhận diện) để hỗ trợ
      if (incorrectAttempts >= 2) {
        return 'MULTIPLE_CHOICE';
      }
      // Nếu mới sai 1 lần -> Dùng REVERSE (Nghĩa tiếng Việt -> chọn từ tiếng Anh)
      // Buộc não bộ truy xuất từ vựng, tránh hiện tượng nhớ vẹt vị trí đáp án cũ
      return 'REVERSE';
    }

    // 3. SMART_ADAPTIVE Rules:
    // Trường hợp 1: Vừa làm sai nhiều lần (>= 2 lần) trong phiên -> Dựng giàn giáo (Scaffolding)
    if (incorrectAttempts >= 2) {
      return 'MULTIPLE_CHOICE'; // Hạ cấp về trắc nghiệm nhận diện để hỗ trợ
    }

    // Trường hợp 2: Có gắn tag điểm yếu cụ thể trong lịch sử (ưu tiên củng cố kỹ năng yếu)
    const tags: string[] = progress?.weakness_tags || [];
    if (tags.includes('SPELLING') || progress?.last_mistake_type === 'SPELLING') {
      return 'TYPE_WORD';
    }
    if (tags.includes('LISTENING') || tags.includes('HEARING') || progress?.last_mistake_type === 'HEARING') {
      return 'LISTEN_TYPE';
    }
    if (tags.includes('CONTEXT') || progress?.last_mistake_type === 'GRAMMAR') {
      return 'CONTEXT';
    }

    // Trường hợp 3: Khi đang ở PHIÊN ÔN TẬP (REVIEW) hoặc từ này đã có lịch sử học tập (total_reviews > 0)
    const isReview = sessionType === 'REVIEW' || (progress && progress.total_reviews > 0);
    if (isReview) {
      // Nếu lần trước chọn Học lại hoặc vừa bấm Học lại trong phiên:
      // Không để Flashcard tự chấm mà chuyển thành bài test nhận diện
      if (progress?.due_type === 'RELEARNING' || queueStage === 'WEAK') {
        return 'MULTIPLE_CHOICE';
      }

      // Còn các options kia (Hard, Good, Easy, Master) -> Chuyển sang cơ chế học thích ứng!
      const reps = progress?.repetitions || 0;

      // Vòng 1 của phiên ôn tập (chưa đúng câu nào trong phiên):
      if (consecutiveCorrect === 0) {
        if (reps >= 4) {
          // Từ đã nhớ sâu (Level cao): Test thực chiến gõ từ hoặc ngữ cảnh
          return Math.random() > 0.5 ? 'TYPE_WORD' : 'CONTEXT';
        }
        if (reps >= 2) {
          // Từ trung cấp: Test đảo chiều tiếng Việt -> tiếng Anh hoặc Nghe & Gõ
          return Math.random() > 0.4 ? 'REVERSE' : 'LISTEN_TYPE';
        }
        // Từ sơ cấp / mới nhớ: Trắc nghiệm nhận diện
        return 'MULTIPLE_CHOICE';
      }

      // Vòng 2 củng cố (đã đúng 1 lần trong phiên):
      if (consecutiveCorrect === 1) {
        return reps >= 2 ? 'TYPE_WORD' : 'REVERSE';
      }

      // Vòng 3 trở lên: Hoàn thiện bằng Production
      return 'TYPE_WORD';
    }

    // Trường hợp 4: HỌC TỪ MỚI (LEARN_NEW)
    // Chỉ giới thiệu từ mới tinh (chưa review bao giờ và chưa thử lần nào) bằng FLASHCARD để nạp trí nhớ
    if ((!progress || progress.total_reviews === 0) && consecutiveCorrect === 0 && incorrectAttempts === 0) {
      return 'FLASHCARD';
    }

    // Đã qua Flashcard một lần -> Bắt đầu nhận diện (Recognition)
    if (consecutiveCorrect === 0) {
      return 'MULTIPLE_CHOICE';
    }

    // Đã nhận diện đúng 1 lần -> Rút giàn giáo sang Active Recall
    if (consecutiveCorrect === 1) {
      return 'REVERSE'; // Từ tiếng Việt truy xuất từ tiếng Anh
    }

    // Đã đúng 2 lần trở lên -> Kiểm tra thực chiến (Production)
    if (consecutiveCorrect >= 2) {
      return Math.random() > 0.5 ? 'TYPE_WORD' : 'CONTEXT';
    }

    return 'MULTIPLE_CHOICE';
  }
}
