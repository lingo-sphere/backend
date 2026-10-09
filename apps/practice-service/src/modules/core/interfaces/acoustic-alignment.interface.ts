/**
 * @file acoustic-alignment.interface.ts
 * @description Interface chuẩn hóa cho bộ phân tích âm học và gióng hàng âm vị (Acoustic Forced Alignment Engine)
 * Thiết kế theo nguyên tắc Adapter Pattern để sẵn sàng tích hợp wav2vec2 CTC / Kaldi GOP server
 */

export interface PhonemeAlignmentDetail {
  phoneme: string;            // Âm vị chuẩn, VD: "/θ/"
  observed_sound?: string;    // Âm vị người học phát ra nếu sai, VD: "/t/"
  start_ms: number;           // Mốc thời gian bắt đầu (miligiây)
  end_ms: number;             // Mốc thời gian kết thúc (miligiây)
  gop_score: number;          // Điểm Goodness of Pronunciation (0 - 100)
  is_accurate: boolean;       // Đạt chuẩn âm học hay không
  word_context: string;       // Thuộc từ nào, VD: "think"
}

export interface WordAlignmentDetail {
  word: string;
  start_ms: number;
  end_ms: number;
  duration_ms: number;
  accuracy_score: number;
  phonemes: PhonemeAlignmentDetail[];
}

export interface AcousticAlignmentRequest {
  audio_buffer: Buffer;
  reference_transcript: string;
  target_phonemes?: string[];
  sample_rate_hz?: number;
}

export interface AcousticAlignmentResponse {
  is_reliable: boolean;            // Đạt độ tin cậy để làm bằng chứng âm học hay không (confidence >= 85%)
  confidence_score: number;        // Độ tin cậy tổng thể của alignment (0 - 1)
  overall_pronunciation_score: number;
  speech_rate_wpm: number;
  word_alignments: WordAlignmentDetail[];
  phoneme_errors: PhonemeAlignmentDetail[];
}

export interface IAcousticAlignmentAdapter {
  alignAudio(request: AcousticAlignmentRequest): Promise<AcousticAlignmentResponse>;
}

/**
 * Adapter dự phòng mặc định khi hệ thống chưa bật dịch vụ GPU Forced Alignment
 */
export class NullAcousticAlignmentAdapter implements IAcousticAlignmentAdapter {
  async alignAudio(_request: AcousticAlignmentRequest): Promise<AcousticAlignmentResponse> {
    return {
      is_reliable: false,
      confidence_score: 0,
      overall_pronunciation_score: 70,
      speech_rate_wpm: 0,
      word_alignments: [],
      phoneme_errors: [],
    };
  }
}
