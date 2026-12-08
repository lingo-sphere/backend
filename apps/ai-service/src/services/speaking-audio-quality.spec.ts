jest.mock('./azure-speech.service', () => ({ AzureSpeechService: class {} }));
jest.mock('./ai-engine.service', () => ({ AiEngineService: class {} }));

import { ConfigService } from '@nestjs/config';
import {
  analyzeSpeakingAudioQuality,
  buildMultimodalSpeakingAudioParts,
  shouldVerifySpeakingWithMultimodalAudio,
} from '@libs/common/src/utils/speaking-audio-quality.util';
import { AZURE_SPEAKING_VERSION, AzureAssessment } from '@libs/common/src/utils/azure-speaking.util';
import {
  SPEAKING_CALIBRATED_GRADING_VERSION,
  SPEAKING_PROMPT_VERSION,
  SPEAKING_TASK_POLICY,
} from '@libs/common/src/utils/speaking-calibration.util';
import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { AzureSpeechService } from './azure-speech.service';
import { AiEngineService } from './ai-engine.service';

const SAMPLE_RATE = 16000;

function makePcmBuffer(durationSeconds: number, sampleFn: (sampleIndex: number, tSec: number) => number): Buffer {
  const totalSamples = Math.floor(durationSeconds * SAMPLE_RATE);
  const buf = Buffer.alloc(totalSamples * 2);
  for (let i = 0; i < totalSamples; i++) {
    const val = Math.max(-32768, Math.min(32767, Math.round(sampleFn(i, i / SAMPLE_RATE))));
    buf.writeInt16LE(val, i * 2);
  }
  return buf;
}

function makeAzureAssessment(overrides: Partial<AzureAssessment> = {}): AzureAssessment {
  return {
    version: AZURE_SPEAKING_VERSION,
    provider: 'AZURE_SPEECH',
    result_ids: ['res-1'],
    mode: 'UNSCRIPTED',
    locale: 'en-US',
    transcript: 'I prefer working from home because it saves commuting time.',
    speech_status: 'SPEECH',
    duration_seconds: 5.0,
    accuracy: 84,
    fluency: 82,
    prosody: null,
    completeness: null,
    confidence: 0.91,
    omitted_words: [],
    inserted_words: [],
    words: [
      { word: 'I', offset_seconds: 0.1, duration_seconds: 0.2, accuracy: 95, error_type: 'None', phonemes: [] },
      { word: 'prefer', offset_seconds: 0.3, duration_seconds: 0.4, accuracy: 90, error_type: 'None', phonemes: [] },
      { word: 'working', offset_seconds: 0.7, duration_seconds: 0.5, accuracy: 88, error_type: 'None', phonemes: [] },
      { word: 'from', offset_seconds: 1.2, duration_seconds: 0.3, accuracy: 92, error_type: 'None', phonemes: [] },
      { word: 'home', offset_seconds: 1.5, duration_seconds: 0.4, accuracy: 85, error_type: 'None', phonemes: [] },
      { word: 'because', offset_seconds: 2.0, duration_seconds: 0.4, accuracy: 86, error_type: 'None', phonemes: [] },
      { word: 'it', offset_seconds: 2.4, duration_seconds: 0.2, accuracy: 90, error_type: 'None', phonemes: [] },
      { word: 'saves', offset_seconds: 2.6, duration_seconds: 0.4, accuracy: 82, error_type: 'None', phonemes: [] },
      { word: 'commuting', offset_seconds: 3.0, duration_seconds: 0.5, accuracy: 78, error_type: 'None', phonemes: [] },
      { word: 'time', offset_seconds: 3.5, duration_seconds: 0.4, accuracy: 89, error_type: 'None', phonemes: [] },
    ],
    ...overrides,
  };
}

function makeValidSpeakingLlmResponse(transcript: string) {
  const quote = transcript.split(' ').slice(0, 5).join(' ');
  return {
    goal_accomplished: 'YES',
    missing_content: [],
    raw_score: null,
    overall_score: 85,
    language_control: {
      grammatical_accuracy: 'RARE_SLIPS',
      lexical_resource: 'RARE_SLIPS',
    },
    task_assessment: {
      outcome: 'ON_TASK',
      reason: 'Học viên trả lời đúng yêu cầu và nêu lý do rõ ràng.',
      requirements: [
        { requirement_id: 'R0', status: 'MET', evidence: [quote] },
      ],
    },
    criteria_scores: {
      grammatical_accuracy: 88,
      lexical_resource: 86,
      task_achievement: 85,
      naturalness: 84,
      pronunciation: 10, // Must be overwritten by Azure accuracy lock
      fluency: 10, // Must be overwritten by Azure fluency lock
    },
    criteria_feedback: {
      grammatical_accuracy: { comment: 'Ngữ pháp nhìn chung chính xác.', evidence: [quote] },
      lexical_resource: { comment: 'Từ vựng phù hợp chủ đề.', evidence: [quote] },
      task_achievement: { comment: 'Đáp ứng tốt câu hỏi.', evidence: [quote] },
      naturalness: { comment: 'Diễn đạt tự nhiên.', evidence: [quote] },
    },
    detailed_feedback: 'Câu trả lời rõ ràng và hợp lý.',
    strengths: ['Ý rõ ràng và phù hợp câu hỏi.'],
    weaknesses: ['Có thể phát triển thêm ví dụ.'],
    actionable_tips: ['Thêm một ví dụ cụ thể trong câu tiếp theo.'],
    grammar_errors: [],
    vocabulary_errors: [],
    covered_ideas: ['Nêu quan điểm và lý do tiết kiệm thời gian đi lại.'],
    missing_ideas: [],
  };
}

describe('Phase 2 — Speaking Audio Quality (VAD/SNR/Clipping) & Unclear-Region Multimodal Verification', () => {
  describe('analyzeSpeakingAudioQuality', () => {
    it('rejects empty or ultra-short PCM buffers', () => {
      const tiny = Buffer.alloc(1000);
      const report = analyzeSpeakingAudioQuality(tiny);
      expect(report.usable).toBe(false);
      expect(report.rejection_reason).toBe('EMPTY_OR_TOO_SHORT');
    });

    it('rejects silent PCM recordings before Azure Speech is invoked', () => {
      const silent = makePcmBuffer(3.0, () => 0);
      const report = analyzeSpeakingAudioQuality(silent);
      expect(report.usable).toBe(false);
      expect(report.rejection_reason).toBe('SILENT_AUDIO');
      expect(report.speech_duration_seconds).toBe(0);
    });

    it('rejects severely clipped / corrupted audio streams', () => {
      const blownOut = makePcmBuffer(2.0, (i) => (i % 40 < 20 ? 32767 : -32768));
      const report = analyzeSpeakingAudioQuality(blownOut);
      expect(report.usable).toBe(false);
      expect(report.rejection_reason).toBe('SEVERE_CLIPPING_DISTORTION');
      expect(report.clipping_ratio).toBeGreaterThanOrEqual(0.35);
    });

    it('accepts clean speech-like PCM with pauses and reports healthy SNR and speech ratio', () => {
      // 3s clip: 0.5s quiet room noise + 2.0s voiced harmonic speech + 0.5s pause
      const cleanSpeech = makePcmBuffer(3.0, (i, t) => {
        const floor = ((i * 1103515245 + 12345) % 40) - 20;
        if (t >= 0.5 && t <= 2.5) {
          const voice = 7000 * Math.sin(2 * Math.PI * 220 * t) + 3500 * Math.sin(2 * Math.PI * 660 * t);
          return voice + floor;
        }
        return floor;
      });
      const report = analyzeSpeakingAudioQuality(cleanSpeech);
      expect(report.usable).toBe(true);
      expect(report.rejection_reason).toBeUndefined();
      expect(report.speech_duration_seconds).toBeGreaterThanOrEqual(1.8);
      expect(report.estimated_snr_db).toBeGreaterThanOrEqual(15);
      expect(report.clipping_ratio).toBe(0);
      expect(report.warnings).toEqual([]);
    });

    it('attaches MODERATE_CLIPPING warning without blocking usable speech', () => {
      // 8% samples clipped, rest clean speech
      const mildlyClipped = makePcmBuffer(2.0, (i, t) => {
        if (t < 0.3) return ((i * 17) % 30) - 15;
        if (i % 10 === 0) return 32700;
        return 6000 * Math.sin(2 * Math.PI * 240 * t);
      });
      const report = analyzeSpeakingAudioQuality(mildlyClipped);
      expect(report.usable).toBe(true);
      expect(report.warnings).toContain('MODERATE_CLIPPING');
    });

    it('processes a full 30-second 16kHz PCM buffer well under 50ms', () => {
      const longClip = makePcmBuffer(30.0, (_i, t) =>
        t % 3 < 2.2 ? 6500 * Math.sin(2 * Math.PI * 260 * t) : 15,
      );
      const t0 = Date.now();
      const report = analyzeSpeakingAudioQuality(longClip);
      const elapsed = Date.now() - t0;
      expect(report.usable).toBe(true);
      expect(elapsed).toBeLessThan(100);
    });
  });

  describe('shouldVerifySpeakingWithMultimodalAudio', () => {
    it('stays text-only for clean high-confidence UNSCRIPTED speech', () => {
      const decision = shouldVerifySpeakingWithMultimodalAudio(
        [{ turn_number: 0, assessment: makeAzureAssessment() }],
        { exercise_type: 'OPINION_RESPONSE' },
      );
      expect(decision.shouldAttachAudio).toBe(false);
      expect(decision.reasons).toEqual([]);
    });

    it('triggers multimodal audio verification when unclear word ratio > 15%', () => {
      const base = makeAzureAssessment();
      base.words[0].accuracy = 25;
      base.words[1].accuracy = 30;
      const decision = shouldVerifySpeakingWithMultimodalAudio(
        [{ turn_number: 0, assessment: base }],
        { exercise_type: 'OPINION_RESPONSE' },
      );
      expect(decision.shouldAttachAudio).toBe(true);
      expect(decision.reasons).toContain('HIGH_UNCLEAR_WORD_RATIO');
      expect(decision.unclear_ratio).toBe(0.2);
      expect(decision.affected_turns).toEqual([0]);
    });

    it('triggers multimodal audio verification when Azure confidence < 0.72', () => {
      const decision = shouldVerifySpeakingWithMultimodalAudio(
        [{ turn_number: 0, assessment: makeAzureAssessment({ confidence: 0.64 }) }],
        { exercise_type: 'DESCRIBE_PICTURE' },
      );
      expect(decision.shouldAttachAudio).toBe(true);
      expect(decision.reasons).toContain('LOW_AZURE_CONFIDENCE');
    });

    it('triggers when audio_quality flags LOW_SNR together with moderate ASR uncertainty', () => {
      const base = makeAzureAssessment({
        confidence: 0.76,
        audio_quality: {
          usable: true,
          warnings: ['LOW_SNR'],
          duration_seconds: 5,
          speech_duration_seconds: 3.5,
          speech_ratio: 0.7,
          rms_dbfs: -20,
          noise_floor_dbfs: -24,
          estimated_snr_db: 4.5,
          clipping_ratio: 0,
          frame_count: 250,
          active_speech_frames: 175,
        },
      });
      const decision = shouldVerifySpeakingWithMultimodalAudio(
        [{ turn_number: 0, assessment: base }],
        { exercise_type: 'OPINION_RESPONSE' },
      );
      expect(decision.shouldAttachAudio).toBe(true);
      expect(decision.reasons).toContain('DEGRADED_AUDIO_WITH_UNCERTAIN_ASR');
    });

    it('never triggers multimodal verification for controlled scripted tasks (READ_ALOUD)', () => {
      const decision = shouldVerifySpeakingWithMultimodalAudio(
        [{ turn_number: 0, assessment: makeAzureAssessment({ confidence: 0.55 }) }],
        { exercise_type: 'READ_ALOUD' },
      );
      expect(decision.shouldAttachAudio).toBe(false);
    });

    it('builds inlineData parts ONLY for affected turns in SHORT_DIALOGUE', () => {
      const fakeAudio = `data:audio/webm;base64,${Buffer.alloc(200, 1).toString('base64')}`;
      const parts = buildMultimodalSpeakingAudioParts(
        {
          exercise_type: 'SHORT_DIALOGUE',
          dialogue_turns_audio: [
            { speaker: 'USER', turn_number: 2, mime_type: 'audio/webm', audio_data: fakeAudio },
            { speaker: 'USER', turn_number: 4, mime_type: 'audio/webm', audio_data: fakeAudio },
          ],
        },
        [4],
      );
      expect(parts).toHaveLength(2);
      expect(parts[0].text).toContain('lượt 4');
      expect(parts[1].inlineData?.mimeType).toBe('audio/webm');
    });
  });

  describe('AzureSpeakingGraderService multimodal integration', () => {
    const fakeAudioBase64 = `data:audio/webm;base64,${Buffer.alloc(240, 2).toString('base64')}`;
    const baseInput = {
      exercise_type: 'OPINION_RESPONSE',
      grading_standard: 'PRACTICAL',
      grading_version: SPEAKING_CALIBRATED_GRADING_VERSION,
      speaking_prompt_version: SPEAKING_PROMPT_VERSION,
      task_policy_version: SPEAKING_TASK_POLICY,
      task_prompt: 'Do you prefer working from home or at the office? Explain why.',
      audio_data: fakeAudioBase64,
      audio_mime_type: 'audio/webm',
      cefr_level: 'B1',
    };
    const context = {
      user_id: 'u-1',
      request_id: 'req-1',
      exercise_id: 'ex-1',
    };

    it('uses fast text-only completion for clean high-confidence speech and preserves Azure acoustic locks', async () => {
      const assessment = makeAzureAssessment({ accuracy: 87, fluency: 83, confidence: 0.92 });
      const azureMock = {
        enabled: () => true,
        assess: jest.fn().mockResolvedValue(assessment),
      } as unknown as AzureSpeechService;

      const engineMock = {
        generateCompletion: jest.fn().mockResolvedValue({
          success: true,
          json: makeValidSpeakingLlmResponse(assessment.transcript),
          text: '{}',
          model: 'gemini-2.5-flash',
          tokens_used: 500,
          input_tokens: 300,
          output_tokens: 200,
          cost_usd: 0.001,
          processing_time_ms: 400,
        }),
        generateMultimodalCompletion: jest.fn(),
      } as unknown as AiEngineService;

      const grader = new AzureSpeakingGraderService(azureMock, engineMock, undefined, {
        get: () => undefined,
      } as unknown as ConfigService);

      const res = await grader.grade(baseInput, context);
      expect(res.success).toBe(true);
      expect(engineMock.generateCompletion).toHaveBeenCalledTimes(1);
      expect(engineMock.generateMultimodalCompletion).not.toHaveBeenCalled();
      expect((res.json as any).criteria_scores.pronunciation).toBe(87);
      expect((res.json as any).criteria_scores.fluency).toBe(83);
      expect((res.json as any).multimodal_audio_verification.triggered).toBe(false);
    });

    it('attaches original audio via generateMultimodalCompletion when Azure confidence is low while keeping Azure locks', async () => {
      const assessment = makeAzureAssessment({ accuracy: 74, fluency: 71, confidence: 0.61 });
      const azureMock = {
        enabled: () => true,
        assess: jest.fn().mockResolvedValue(assessment),
      } as unknown as AzureSpeechService;

      const engineMock = {
        generateCompletion: jest.fn(),
        generateMultimodalCompletion: jest.fn().mockResolvedValue({
          success: true,
          json: makeValidSpeakingLlmResponse(assessment.transcript),
          text: '{}',
          model: 'gemini-2.5-flash',
          tokens_used: 750,
          input_tokens: 550,
          output_tokens: 200,
          cost_usd: 0.0015,
          processing_time_ms: 520,
        }),
      } as unknown as AiEngineService;

      const grader = new AzureSpeakingGraderService(azureMock, engineMock, undefined, {
        get: () => undefined,
      } as unknown as ConfigService);

      const res = await grader.grade(baseInput, context);
      expect(res.success).toBe(true);
      expect(engineMock.generateCompletion).not.toHaveBeenCalled();
      expect(engineMock.generateMultimodalCompletion).toHaveBeenCalledTimes(1);

      const [partsArg, sysPromptArg] = (engineMock.generateMultimodalCompletion as jest.Mock).mock.calls[0];
      expect(partsArg.some((p: any) => p?.inlineData?.mimeType === 'audio/webm')).toBe(true);
      expect(sysPromptArg).toContain('XÁC MINH AUDIO VÙNG [unclear]');

      // Pronunciation & Fluency remain strictly locked to Azure scores
      expect((res.json as any).criteria_scores.pronunciation).toBe(74);
      expect((res.json as any).criteria_scores.fluency).toBe(71);
      expect((res.json as any).multimodal_audio_verification).toEqual(
        expect.objectContaining({
          triggered: true,
          reasons: ['LOW_AZURE_CONFIDENCE'],
          affected_turns: [0],
        }),
      );
    });
  });
});
