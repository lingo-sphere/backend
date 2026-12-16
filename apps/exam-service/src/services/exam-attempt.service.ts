import { archiveExamAnswers, ArchivedExamAnswer, loadExamAudio } from '../utils/exam-recording.util';
// Service quản lý phiên thi TOEIC của học viên, tính điểm quy đổi và chi tiết kết quả từng câu hỏi.
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { parseCsvFilter, parseCsvScoreBrackets } from '@libs/common/src/utils/multi-filter.util';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ExamAnswer, ExamAnswerModel } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { AttemptStatus, AttemptType, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { ToeicPartAnalysis, ToeicPartAnalysisModel } from '@apps/exam-service/src/schemas/toeic-part-analysis.schema';
import { ToeicQuestionDocument } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { StartExamAttemptDto } from '@apps/exam-service/src/dto/attempt/start-exam-attempt.dto';
import { SubmitExamAttemptDto } from '@apps/exam-service/src/dto/attempt/submit-exam-attempt.dto';
import { SyncExamAnswersDto } from '@apps/exam-service/src/dto/attempt/sync-exam-answers.dto';
import { UpdateAttemptScoreDto } from '@apps/exam-service/src/dto/attempt/update-attempt-score.dto';
import { ToeicScoringUtil } from '@apps/exam-service/src/utils/toeic-scoring.util';
import { TOEIC_SCORING_VERSION, normalizeObjectiveScore } from '@libs/common/src/utils/toeic-scoring.util';
import {
  calculateExamSkillSectionScore,
  classifyExamAnswerForAi,
  extractAudioMimeType,
  extractExamPictureKeywords,
  extractExamReadAloudReference,
  inferExamSpeakingExerciseType,
  inferExamWritingExerciseType,
  isImageMediaRef,
} from '@apps/exam-service/src/utils/exam-sw-grading.util';
import { ExamService } from '@apps/exam-service/src/services/exam.service';
import { ExamProfileService } from '@apps/exam-service/src/services/exam-profile.service';
import {
  ASSESSMENT_BEING_EDITED_MESSAGE,
  getExamEditLock,
  OutboxService,
  RedisService,
} from '@libs/common/src';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import {
  WRITING_GRADING_VERSION,
  WRITING_PROMPT_VERSION,
} from '@libs/common/src/utils/writing-grading.util';
import { assertWritingInput } from '@libs/common/src/utils/writing-input.util';
import { DiscoveryClientService } from '@libs/config/src';

interface EmbeddedQuestionItem {
  id?: string;
  _id?: string;
  question_number?: number;
  question_text?: string;
  question_text_vi?: string;
  options?: Array<string | { key?: string; text?: string; textEn?: string }>;
  explanation?: string;
  correct_answer?: string;
  correct_option?: string;
  image_url?: string;
  media_url?: string;
  audio_url?: string;
  skill_type?: string;
  part_number?: number;
}

@Injectable()
export class ExamAttemptService {
  private readonly logger = new Logger(ExamAttemptService.name);

  constructor(
    @InjectModel(ExamAttempt.name) private readonly attemptModel: ExamAttemptModel,
    @InjectModel(ExamAnswer.name) private readonly answerModel: ExamAnswerModel,
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    @InjectModel(ToeicPartAnalysis.name) private readonly partAnalysisModel: ToeicPartAnalysisModel,
    private readonly examService: ExamService,
    private readonly examProfileService: ExamProfileService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async startExamAttempt(examId: string, userId: string, dto?: StartExamAttemptDto) {
    const { attempt_type, target_part, target_parts } = dto || {};
    const exam = await this.examService.resolveExamByIdOrPlacementSlug(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }
    if (exam.is_published === false) {
      throw new BadRequestException(`Đề thi "${exam.title || examId}" đang ở trạng thái bản nháp hoặc đã tạm ẩn.`);
    }

    const realExamId = String(exam._id);
    const isPlacement = Boolean(
      attempt_type === AttemptType.PLACEMENT ||
      exam.is_system_placement ||
      exam.exam_type === 'DIAGNOSTIC_TEST' ||
      examId.includes('placement'),
    );
    const resolvedAttemptType = isPlacement ? AttemptType.PLACEMENT : (attempt_type || AttemptType.FULL_TEST);

    const existingAttempt = await this.attemptModel.findOne({
      exam_id: realExamId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
    });

    const is4Skills =
      exam.skills_enabled === 'ALL' ||
      exam.placement_type === '4SKILLS' ||
      examId.includes('4skills');
    const is2Skills =
      exam.skills_enabled === 'LR' ||
      exam.placement_type === '2SKILLS' ||
      examId.includes('2skills');

    const defaultDuration = is4Skills ? 60 : is2Skills ? 40 : 120;
    const durationMinutes = (typeof exam.duration_minutes === 'number' && exam.duration_minutes > 0)
      ? exam.duration_minutes
      : defaultDuration;

    let attempt = existingAttempt;
    if (attempt) {
      if (!attempt.is_submitting && attempt.expires_at && attempt.expires_at.getTime() <= Date.now()) {
        attempt.status = AttemptStatus.EXPIRED;
        attempt.submitted_at = new Date();
        await attempt.save();
        attempt = null;
      }
    }

    if (!attempt) {
      const editLock = await getExamEditLock(this.redisService, realExamId);
      if (editLock) {
        throw new ConflictException({
          code: 'EXAM_BEING_EDITED',
          message: ASSESSMENT_BEING_EDITED_MESSAGE,
          edit_lock: editLock,
        });
      }
      const startedAt = new Date();
      const expiresAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
      attempt = await this.attemptModel.create({
        exam_id: realExamId,
        user_id: userId,
        status: AttemptStatus.IN_PROGRESS,
        started_at: startedAt,
        expires_at: expiresAt,
        attempt_type: resolvedAttemptType,
        target_part,
        target_parts,
        exam_title: exam.title,
        exam_code: exam.code,
        exam_type: isPlacement ? 'DIAGNOSTIC_TEST' : exam.exam_type,
        interim_answers: [],
      });
    } else if (!attempt.expires_at && attempt.started_at) {
      attempt.expires_at = new Date(new Date(attempt.started_at).getTime() + durationMinutes * 60 * 1000);
      await attempt.save();
    }

    const structure = await this.examService.getExamStructure(realExamId);

    return {
      attempt_id: attempt._id,
      exam,
      structure,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at,
      is_submitting: attempt.is_submitting === true,
      status: attempt.status,
      expires_at: attempt.expires_at,
      interim_answers: attempt.interim_answers || [],
    };
  }

  async syncExamAnswers(attemptId: string, userId: string, dto: SyncExamAnswersDto) {
    const attempt = await this.attemptModel.findOne({
      _id: attemptId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
      is_submitting: { $ne: true },
    });
    if (!attempt) {
      return { success: false, message: 'Không tìm thấy phiên làm bài đang diễn ra' };
    }

    if (!attempt.is_submitting && attempt.expires_at && attempt.expires_at.getTime() <= Date.now()) {
      return { success: false, is_expired: true, message: 'Bài thi đã hết thời gian làm bài' };
    }

    const currentMap = new Map<string, ArchivedExamAnswer & { updated_at?: Date }>();
    if (Array.isArray(attempt.interim_answers)) {
      attempt.interim_answers.forEach((ans) => {
        if (ans.question_id) currentMap.set(ans.question_id, ans);
      });
    }

    if (Array.isArray(dto.answers)) {
      const archived = await archiveExamAnswers(this.discoveryClientService, attemptId, userId, dto.answers);
      archived.forEach((ans) => {
        if (ans.question_id) {
          currentMap.set(ans.question_id, {
            ...ans,
            question_id: ans.question_id,
            selected_option: ans.selected_option,
            question_number: ans.question_number,
            updated_at: new Date(),
          });
        }
      });
    }

    attempt.interim_answers = Array.from(currentMap.values());
    if (typeof dto.time_spent_seconds === 'number') {
      attempt.total_time_seconds = dto.time_spent_seconds;
    }
    const saved = await this.attemptModel.updateOne(
      { _id: attemptId, user_id: userId, status: AttemptStatus.IN_PROGRESS, is_submitting: { $ne: true } },
      { $set: { interim_answers: attempt.interim_answers, total_time_seconds: attempt.total_time_seconds } },
    );
    return {
      success: saved.matchedCount > 0,
      saved_count: saved.matchedCount > 0 ? attempt.interim_answers.length : 0,
      expires_at: attempt.expires_at,
    };
  }

  async getActiveExamAttempt(examId: string, userId: string) {
    const exam = await this.examService.resolveExamByIdOrPlacementSlug(examId);
    if (!exam) return null;
    const realExamId = String(exam._id);

    const attempt = await this.attemptModel.findOne({
      exam_id: realExamId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
    });

    if (!attempt) return null;

    if (!attempt.is_submitting && attempt.expires_at && attempt.expires_at.getTime() <= Date.now()) {
      return {
        is_expired: true,
        attempt_id: attempt._id,
        status: AttemptStatus.EXPIRED,
      };
    }

    return {
      attempt_id: attempt._id,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at,
      is_submitting: attempt.is_submitting === true,
      expires_at: attempt.expires_at,
      total_time_seconds: attempt.total_time_seconds,
      interim_answers: attempt.interim_answers || [],
      status: attempt.status,
    };
  }

  async autoSubmitExpiredAttempts() {
    const expiredAttempts = await this.attemptModel
      .find({
        status: AttemptStatus.IN_PROGRESS,
        is_submitting: { $ne: true },
        expires_at: { $lte: new Date() },
      })
      .limit(20)
      .exec();

    for (const attempt of expiredAttempts) {
      try {
        const answers = (attempt.interim_answers || []).map((ans) => ({
          question_id: ans.question_id,
          selected_option: ans.selected_option,
        }));
        await this.submitExamAttempt(
          String(attempt._id),
          attempt.user_id,
          {
            answers,
            time_spent_seconds: attempt.total_time_seconds || 7200,
          },
          true,
        );
      } catch (err: unknown) {
        if (err instanceof ConflictException) {
          continue;
        }
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`[AutoSubmitExpired] Không thể tự chấm attempt ${String(attempt._id)}: ${msg}`);
        if (!(err instanceof BadRequestException) && !(err instanceof NotFoundException)) {
          // Media/network outages must not discard a timed-out attempt's saved recordings.
          await this.attemptModel.updateOne({ _id: attempt._id, status: AttemptStatus.IN_PROGRESS }, { $set: { is_submitting: false } });
          continue;
        }
        await this.attemptModel.updateOne(
          { _id: attempt._id },
          { status: AttemptStatus.EXPIRED, submitted_at: new Date(), is_submitting: false },
        );
      }
    }
  }

  @AiWorkflow('EXAM', 'MIXED', 'GRADING', a => ({ source_id: a[0], user_id: a[1] }))
  async submitExamAttempt(
    attemptId: string,
    userId: string,
    dto: SubmitExamAttemptDto,
    isAutoSubmit = false,
  ) {
    const { time_spent_seconds } = dto;
    let answers: ArchivedExamAnswer[] = dto.answers;
    const attempt = await this.attemptModel.findOneAndUpdate(
      {
        _id: attemptId,
        user_id: userId,
        status: AttemptStatus.IN_PROGRESS,
        is_submitting: { $ne: true },
      },
      { $set: { is_submitting: true, submitted_at: new Date(),
        ...(typeof time_spent_seconds === 'number' ? { total_time_seconds: time_spent_seconds } : {}),
      } },
      { new: true },
    );
    if (!attempt) {
      const existing = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
      if (!existing) {
        throw new NotFoundException(`Không tìm thấy bài thi cho ID: ${attemptId}`);
      }
      if (existing.status === AttemptStatus.SUBMITTED || existing.status === AttemptStatus.EXPIRED) {
        throw new BadRequestException('Bài thi này đã được nộp hoặc đã kết thúc trước đó.');
      }
      if (existing.is_submitting) {
        throw new ConflictException('Bài thi đang được hệ thống chấm điểm, vui lòng chờ giây lát.');
      }
      throw new BadRequestException('Bài thi không ở trạng thái có thể nộp.');
    }

    let finalized = false;
    try {
    answers = await archiveExamAnswers(this.discoveryClientService, attemptId, userId, answers);
    await this.attemptModel.updateOne({ _id: attemptId, user_id: userId, is_submitting: true }, { $set: { interim_answers: answers } });
    const exam = await this.examModel.findById(attempt.exam_id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi cho bài làm: ${attempt.exam_id}`);
    }

    if (!isAutoSubmit && exam && typeof exam.duration_minutes === 'number' && exam.duration_minutes > 0 && attempt.started_at) {
      const bufferMinutes = 5;
      const maxAllowedMs = (exam.duration_minutes + bufferMinutes) * 60 * 1000;
      const elapsedMs = Date.now() - new Date(attempt.started_at).getTime();
      if (elapsedMs > maxAllowedMs) {
        throw new BadRequestException('Bài thi đã vượt quá thời gian quy định cho phép nộp bài.');
      }
    }
    const examQuestions = await this.examQuestionModel
      .find({ exam_id: attempt.exam_id })
      .populate({
        path: 'question_id',
        populate: { path: 'passage_id' },
      })
      .exec();

    const userAnswersMap = new Map<string, string>();
    answers.forEach((ans) => {
      if (ans.selected_option !== undefined && ans.selected_option !== null) {
        userAnswersMap.set(ans.question_id, String(ans.selected_option).trim());
      }
    });

    let correctCount = 0;
    let listeningRawScore = 0;
    let readingRawScore = 0;
    let skippedCount = 0;

    const partStats: Record<number, { total: number; correct: number; skipped: number; section: string }> = {};
    const savedAnswers = [];

    if (examQuestions.length > 0) {
      for (const eq of examQuestions) {
        const q = eq.question_id as unknown as ToeicQuestionDocument;
        if (!q) continue;

        const partNum = eq.part_number;
        const skillType = String((q as unknown as { skill_type?: string }).skill_type || '').toUpperCase();
        const section =
          skillType === 'SPEAKING' || skillType === 'WRITING'
            ? skillType
            : partNum === 8
              ? 'SPEAKING'
              : partNum === 9
                ? 'WRITING'
                : partNum <= 4
                  ? 'LISTENING'
                  : 'READING';
        if (!partStats[partNum]) {
          partStats[partNum] = {
            total: 0,
            correct: 0,
            skipped: 0,
            section,
          };
        }
        partStats[partNum].total += 1;

        const isSpeakingOrWriting = section === 'SPEAKING' || section === 'WRITING';
        const selected = userAnswersMap.get(q._id.toString()) || userAnswersMap.get(String(eq.question_number));
        const isSkipped = !selected;
        const normalizedSelected = selected ? selected.trim().toUpperCase() : '';
        const normalizedExpected = (q.correct_option || '').trim().toUpperCase();
        const isCorrect = !isSkipped && !isSpeakingOrWriting && normalizedExpected.length > 0 && normalizedSelected === normalizedExpected;

        if (isSkipped) {
          skippedCount += 1;
          partStats[partNum].skipped += 1;
        } else if (isCorrect) {
          correctCount += 1;
          partStats[partNum].correct += 1;
          if (section === 'LISTENING') {
            listeningRawScore += 1;
          } else if (section === 'READING') {
            readingRawScore += 1;
          }
        }

        savedAnswers.push({
          attempt_id: attemptId,
          question_id: q._id.toString(),
          exam_question_id: eq._id.toString(),
          part_number: partNum,
          question_number: eq.question_number,
          selected_option: selected,
          correct_option: q.correct_option,
          is_correct: isCorrect,
          is_skipped: isSkipped,
          confidence_level: 3,
        });
      }
    } else if (exam && Array.isArray(exam.questions) && exam.questions.length > 0) {
      const embeddedQuestions = exam.questions as EmbeddedQuestionItem[];
      embeddedQuestions.forEach((q, idx) => {
        const qId = String(q.id ?? q._id ?? `q-${idx + 1}`);
        const qNum = Number(q.question_number ?? idx + 1);
        const rawPartStr = String(q.part_number ?? '').toLowerCase();
        const skillType = String(q.skill_type || '').toUpperCase();
        const isSpeaking = skillType === 'SPEAKING' || rawPartStr.includes('speak');
        const isWriting = !isSpeaking && (skillType === 'WRITING' || rawPartStr.includes('writ'));
        const isListening = !isSpeaking && !isWriting && (skillType === 'LISTENING' || (!skillType && Boolean(q.media_url || q.audio_url)));
        const numericPart =
          typeof q.part_number === 'number'
            ? q.part_number
            : /^\d+$/.test(rawPartStr)
              ? Number(rawPartStr)
              : undefined;
        const partNum = isSpeaking
          ? 8
          : isWriting
            ? 9
            : numericPart ?? (isListening ? 1 : 5);
        const section = isSpeaking ? 'SPEAKING' : isWriting ? 'WRITING' : (isListening ? 'LISTENING' : 'READING');

        if (!partStats[partNum]) {
          partStats[partNum] = {
            total: 0,
            correct: 0,
            skipped: 0,
            section,
          };
        }
        partStats[partNum].total += 1;

        const isSpeakingOrWriting = isSpeaking || isWriting;
        const selected = userAnswersMap.get(qId) || userAnswersMap.get(String(qNum));
        const isSkipped = !selected;
        const expectedAnswer = String(q.correct_answer || q.correct_option || '').trim().toUpperCase();
        const normalizedSelected = selected ? selected.trim().toUpperCase() : '';
        const isCorrect = !isSkipped && !isSpeakingOrWriting && expectedAnswer.length > 0 && normalizedSelected === expectedAnswer;

        if (isSkipped) {
          skippedCount += 1;
          partStats[partNum].skipped += 1;
        } else if (isCorrect) {
          correctCount += 1;
          partStats[partNum].correct += 1;
          if (isListening) {
            listeningRawScore += 1;
          } else {
            readingRawScore += 1;
          }
        }

        savedAnswers.push({
          attempt_id: attemptId,
          question_id: qId,
          exam_question_id: qId,
          part_number: partNum,
          question_number: qNum,
          selected_option: selected,
          correct_option: expectedAnswer,
          is_correct: isCorrect,
          is_skipped: isSkipped,
          confidence_level: 3,
        });
      });
    }

    for (const saved of savedAnswers) {
      const archived = answers.find(a => a.question_id === saved.question_id);
      if (archived?.recording_media_id) Object.assign(saved, { recording_media_id: archived.recording_media_id,
        recording_storage_key: archived.recording_storage_key, recording_sha256: archived.recording_sha256 });
    }
    const speakingAiScores: number[] = [];
    const writingAiScores: number[] = [];
    let speakingAnsweredCount = 0;
    let writingAnsweredCount = 0;
    let speakingAiFailedCount = 0;
    let writingAiFailedCount = 0;
    const failedAiItems: Array<{
      ansItem: (typeof savedAnswers)[number];
      aiKind: 'SPEAKING_AUDIO' | 'WRITING_TEXT';
      rawSel: string;
      promptText: string;
      questionSourceId: string;
      questionContext: { instruction?: string; sourceText?: string; imageUrl?: string };
    }> = [];

    await this.runWithConcurrency(savedAnswers, 3, async (ansItem) => {
      const rawSel = ansItem.selected_option;
      if (!rawSel) return;

      const section = partStats[ansItem.part_number]?.section;
      const aiKind = classifyExamAnswerForAi({
        section,
        rawSelected: rawSel,
        partNumber: ansItem.part_number,
        correctOption: ansItem.correct_option,
      });
      if (aiKind === 'NONE') return;

      let promptText = '';
      let questionContext: { instruction?: string; sourceText?: string; imageUrl?: string } = {};
      try {
        let instructionText = '';
        let sourceText = '';
        let imageUrl = '';
        if (examQuestions.length > 0) {
          const foundEq = examQuestions.find((eq) => String(eq.question_number) === String(ansItem.question_number));
          const qDoc = foundEq?.question_id as unknown as ToeicQuestionDocument | undefined;
          const rawPassage = (qDoc as { passage_id?: unknown } | undefined)?.passage_id;
          const passage =
            rawPassage && typeof rawPassage === 'object'
              ? (rawPassage as {
                  title?: string;
                  content_en?: string;
                  content_vi?: string;
                  transcript_en?: string;
                  image_url?: string;
                })
              : undefined;
          const passageContent = [
            passage?.title,
            passage?.content_en || passage?.transcript_en || passage?.content_vi,
          ]
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .join('\n')
            .trim();
          const questionInstruction = (qDoc?.instruction_en || qDoc?.instruction_vi || '').trim();
          const basePrompt = (qDoc?.question_text_en || qDoc?.question_text_vi || '').trim();
          instructionText = questionInstruction;
          sourceText = passageContent;
          const rawImg =
            (qDoc as any)?.image_url ||
            (qDoc as any)?.prompt_image_url ||
            passage?.image_url ||
            (isImageMediaRef((qDoc as any)?.media_url) ? (qDoc as any)?.media_url : '');
          if (isImageMediaRef(rawImg)) imageUrl = String(rawImg).trim();
          promptText = [questionInstruction, passageContent, basePrompt]
            .filter((part, idx, arr) => part.length > 0 && arr.indexOf(part) === idx)
            .join('\n\n');
        } else if (exam && Array.isArray(exam.questions)) {
          const emb = (exam.questions as EmbeddedQuestionItem[]).find((q, idx) => Number(q.question_number ?? idx + 1) === ansItem.question_number);
          promptText = emb?.question_text || emb?.question_text_vi || '';
          const rawImg =
            emb?.image_url ||
            (isImageMediaRef(emb?.media_url) ? emb?.media_url : '');
          if (isImageMediaRef(rawImg)) imageUrl = String(rawImg).trim();
        }

        questionContext = {
          instruction: instructionText || undefined,
          sourceText: sourceText || undefined,
          imageUrl: imageUrl || undefined,
        };
        const questionSourceId = `${attemptId}:q:${ansItem.question_number}`;
        if (aiKind === 'SPEAKING_NO_AUDIO') {
          speakingAnsweredCount += 1;
          speakingAiScores.push(0);
          ansItem.ai_score = 0;
          ansItem.ai_feedback = {
            detailed_comment:
              'Bạn mới nhập ghi chú/dàn ý mà chưa thu âm giọng nói. Phần Speaking cần bản ghi âm thực tế để AI chấm điểm phát âm và độ trôi chảy.',
            improvement_tips: ['Hãy bấm thu âm giọng nói cho câu hỏi Speaking trước khi nộp bài.'],
          };
          return;
        }

        if (aiKind === 'SPEAKING_AUDIO') {
          speakingAnsweredCount += 1;
          if (partStats[ansItem.part_number]?.section === 'LISTENING' || partStats[ansItem.part_number]?.section === 'READING') {
            partStats[ansItem.part_number].section = 'SPEAKING';
          }
          const evalResult = await this.evaluateSpeakingAnswer(
            rawSel,
            promptText,
            userId,
            questionSourceId,
            questionContext,
          );
          if (evalResult && typeof evalResult.ai_score === 'number') {
            ansItem.whisper_transcript = evalResult.whisper_transcript;
            ansItem.ai_score = evalResult.ai_score;
            ansItem.ai_feedback = evalResult.ai_feedback;
            speakingAiScores.push(evalResult.ai_score);
            if (evalResult.ai_score >= 50) {
              ansItem.is_correct = true;
              correctCount += 1;
              if (partStats[ansItem.part_number]) partStats[ansItem.part_number].correct += 1;
            }
          } else {
            failedAiItems.push({
              ansItem,
              aiKind: 'SPEAKING_AUDIO',
              rawSel,
              promptText,
              questionSourceId,
              questionContext,
            });
          }
        } else if (aiKind === 'WRITING_TEXT') {
          writingAnsweredCount += 1;
          if (partStats[ansItem.part_number]?.section === 'LISTENING' || partStats[ansItem.part_number]?.section === 'READING') {
            partStats[ansItem.part_number].section = 'WRITING';
          }
          const evalResult = await this.evaluateWritingAnswer(
            rawSel,
            promptText,
            userId,
            questionSourceId,
            questionContext,
          );
          if (evalResult && typeof evalResult.ai_score === 'number') {
            ansItem.ai_score = evalResult.ai_score;
            ansItem.ai_feedback = evalResult.ai_feedback;
            writingAiScores.push(evalResult.ai_score);
            if (evalResult.ai_score >= 50) {
              ansItem.is_correct = true;
              correctCount += 1;
              if (partStats[ansItem.part_number]) partStats[ansItem.part_number].correct += 1;
            }
          } else {
            failedAiItems.push({
              ansItem,
              aiKind: 'WRITING_TEXT',
              rawSel,
              promptText,
              questionSourceId,
              questionContext,
            });
          }
        }
      } catch (err: unknown) {
        this.logger.warn(
          `[ExamAI] Lỗi chấm câu ${ansItem.question_number} (${aiKind}) ở lượt 1: ${err instanceof Error ? err.message : String(err)}`,
        );
        if (aiKind === 'SPEAKING_AUDIO' || aiKind === 'WRITING_TEXT') {
          failedAiItems.push({
            ansItem,
            aiKind,
            rawSel,
            promptText,
            questionSourceId: `${attemptId}:q:${ansItem.question_number}`,
            questionContext,
          });
        }
      }
    });

    if (failedAiItems.length > 0) {
      this.logger.warn(
        `[ExamAI] Thử chấm lại tuần tự ${failedAiItems.length} câu gặp lỗi tạm thời (attempt ${attemptId})...`,
      );
      await new Promise((resolve) => setTimeout(resolve, 1500));
      for (const item of failedAiItems) {
        try {
          if (item.aiKind === 'SPEAKING_AUDIO') {
            const evalResult = await this.evaluateSpeakingAnswer(
              item.rawSel,
              item.promptText,
              userId,
              item.questionSourceId,
              item.questionContext,
            );
            if (evalResult && typeof evalResult.ai_score === 'number') {
              item.ansItem.whisper_transcript = evalResult.whisper_transcript;
              item.ansItem.ai_score = evalResult.ai_score;
              item.ansItem.ai_feedback = evalResult.ai_feedback;
              speakingAiScores.push(evalResult.ai_score);
              if (evalResult.ai_score >= 50) {
                item.ansItem.is_correct = true;
                correctCount += 1;
                if (partStats[item.ansItem.part_number]) partStats[item.ansItem.part_number].correct += 1;
              }
              continue;
            }
            speakingAiFailedCount += 1;
            item.ansItem.ai_feedback = {
              evaluation_failed: true,
              detailed_comment:
                'Không thể hoàn tất chấm điểm AI cho câu Speaking này do gián đoạn dịch vụ AI. Điểm phần nói chưa được ghi nhận cho câu này.',
            };
          } else {
            const evalResult = await this.evaluateWritingAnswer(
              item.rawSel,
              item.promptText,
              userId,
              item.questionSourceId,
              item.questionContext,
            );
            if (evalResult && typeof evalResult.ai_score === 'number') {
              item.ansItem.ai_score = evalResult.ai_score;
              item.ansItem.ai_feedback = evalResult.ai_feedback;
              writingAiScores.push(evalResult.ai_score);
              if (evalResult.ai_score >= 50) {
                item.ansItem.is_correct = true;
                correctCount += 1;
                if (partStats[item.ansItem.part_number]) partStats[item.ansItem.part_number].correct += 1;
              }
              continue;
            }
            writingAiFailedCount += 1;
            item.ansItem.ai_feedback = {
              evaluation_failed: true,
              detailed_comment:
                'Không thể hoàn tất chấm điểm AI cho câu Writing này do gián đoạn dịch vụ AI. Điểm phần viết chưa được ghi nhận cho câu này.',
            };
          }
        } catch (err: unknown) {
          this.logger.warn(
            `[ExamAI] Lỗi chấm lại câu ${item.ansItem.question_number} (${item.aiKind}): ${err instanceof Error ? err.message : String(err)}`,
          );
          if (item.aiKind === 'SPEAKING_AUDIO') speakingAiFailedCount += 1;
          if (item.aiKind === 'WRITING_TEXT') writingAiFailedCount += 1;
          item.ansItem.ai_feedback = {
            evaluation_failed: true,
            detailed_comment:
              'Không thể hoàn tất chấm điểm AI cho câu này do lỗi hệ thống.',
          };
        }
      }
    }

    if (savedAnswers.length > 0) {
      await this.answerModel.deleteMany({ attempt_id: attemptId });
      await this.answerModel.insertMany(savedAnswers);
    }

    const totalQuestionsCount = examQuestions.length > 0
      ? examQuestions.length
      : (exam && Array.isArray(exam.questions) ? exam.questions.length : 0);

    const isPlacement = Boolean(
      attempt.attempt_type === AttemptType.PLACEMENT ||
      attempt.exam_type === 'DIAGNOSTIC_TEST' ||
      exam?.is_system_placement ||
      exam?.exam_type === 'DIAGNOSTIC_TEST'
    );

    const listeningQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'LISTENING')
      .reduce((sum, p) => sum + p.total, 0);
    const readingQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'READING')
      .reduce((sum, p) => sum + p.total, 0);

    const scaledScores = ToeicScoringUtil.calculateTotalScore(
      normalizeObjectiveScore(listeningRawScore, listeningQuestionsCount) ?? 0,
      normalizeObjectiveScore(readingRawScore, readingQuestionsCount) ?? 0,
    );

    attempt.status = isAutoSubmit ? AttemptStatus.EXPIRED : AttemptStatus.SUBMITTED;
    // Keep the time the learner submitted, excluding AI grading latency.
    attempt.submitted_at ||= new Date();
    attempt.total_time_seconds = time_spent_seconds;
    attempt.total_questions = totalQuestionsCount;
    attempt.answered_questions = answers.length;
    attempt.skipped_questions = skippedCount;
    attempt.correct_questions = correctCount;
    attempt.incorrect_questions = Math.max(0, totalQuestionsCount - correctCount - skippedCount);
    attempt.listening_raw_score = listeningRawScore;
    attempt.reading_raw_score = readingRawScore;
    attempt.listening_scaled_score = scaledScores.listening_scaled;
    attempt.reading_scaled_score = scaledScores.reading_scaled;
    attempt.total_scaled_score = scaledScores.total_scaled;
    attempt.scoring_version = TOEIC_SCORING_VERSION;

    const speakingQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'SPEAKING')
      .reduce((sum, p) => sum + p.total, 0);
    const writingQuestionsCount = Object.values(partStats)
      .filter((p) => p.section === 'WRITING')
      .reduce((sum, p) => sum + p.total, 0);

    const speakingSectionScore = calculateExamSkillSectionScore({
      aiScores: speakingAiScores,
      totalQuestionsInSection: speakingQuestionsCount,
      answeredQuestionsInSection: speakingAnsweredCount,
      failedAiCount: speakingAiFailedCount,
    });
    const writingSectionScore = calculateExamSkillSectionScore({
      aiScores: writingAiScores,
      totalQuestionsInSection: writingQuestionsCount,
      answeredQuestionsInSection: writingAnsweredCount,
      failedAiCount: writingAiFailedCount,
    });

    if (speakingSectionScore.raw_score !== undefined) {
      attempt.speaking_raw_score = speakingSectionScore.raw_score;
      attempt.speaking_scaled_score = speakingSectionScore.scaled_score;
    }
    if (writingSectionScore.raw_score !== undefined) {
      attempt.writing_raw_score = writingSectionScore.raw_score;
      attempt.writing_scaled_score = writingSectionScore.scaled_score;
    }
    if (
      attempt.speaking_scaled_score !== undefined &&
      attempt.writing_scaled_score !== undefined
    ) {
      attempt.sw_total_scaled_score =
        (attempt.speaking_scaled_score ?? 0) + (attempt.writing_scaled_score ?? 0);
    } else {
      attempt.sw_total_scaled_score = undefined;
    }

    if (exam) {
      attempt.exam_title = exam.title;
      attempt.exam_code = exam.code;
      attempt.exam_type = isPlacement ? 'DIAGNOSTIC_TEST' : exam.exam_type;
    }
    if (isPlacement) {
      attempt.attempt_type = AttemptType.PLACEMENT;
    }
    attempt.is_submitting = false;
    await attempt.save();
    finalized = true;

    try {
      const statsMap = await this.examService.aggregateExamAttemptStats([attempt.exam_id, String(attempt.exam_id)]);
      const liveStats = statsMap.get(String(attempt.exam_id));
      if (liveStats) {
        await this.examModel.findByIdAndUpdate(attempt.exam_id, {
          total_attempts: liveStats.total_attempts,
          total_participants: liveStats.total_participants,
          avg_score: liveStats.avg_score,
        });
      }
    } catch {}

    const partAnalysisList = [];
    for (const [partNumStr, stats] of Object.entries(partStats)) {
      const partNum = Number(partNumStr);
      const accPercent = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
      const partAnalysis = await this.partAnalysisModel.create({
        attempt_id: attemptId,
        user_id: userId,
        part_number: partNum,
        section: stats.section,
        total_questions: stats.total,
        correct_count: stats.correct,
        incorrect_count: stats.total - stats.correct - stats.skipped,
        skipped_count: stats.skipped,
        raw_score: stats.correct,
        accuracy_percent: accPercent,
      });
      partAnalysisList.push(partAnalysis);
    }

    await this.examProfileService.updateUserLearningProfile(
      userId,
      scaledScores.total_scaled,
      scaledScores.listening_scaled,
      scaledScores.reading_scaled,
      partAnalysisList.map((pa) => ({
        part_number: pa.part_number,
        raw_score: pa.raw_score,
        accuracy_percent: pa.accuracy_percent,
        section: pa.section,
      })),
    );

    const eventPayload = {
      event_id: `toeic:${attemptId}`,
      event: 'TOEIC_ATTEMPT_SUBMITTED',
      user_id: userId,
      attempt_id: attemptId,
      exam_id: attempt.exam_id.toString(),
      total_scaled_score: scaledScores.total_scaled,
      listening_scaled_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      correct_questions: correctCount,
      total_questions: totalQuestionsCount,
      duration_seconds: attempt.total_time_seconds,
      timestamp: new Date().toISOString(),
    };

    await this.outboxService.createEvent('user_queue', 'TOEIC_ATTEMPT_SUBMITTED', eventPayload);
    await this.outboxService.createEvent('notification_queue', 'TOEIC_ATTEMPT_SUBMITTED', {
      ...eventPayload,
      event_id: `exam-result:${attemptId}`,
      idempotency_key: `exam-result:${attemptId}`,
      exam_title: attempt.exam_title || exam?.title || 'Bài thi TOEIC',
      speaking_scaled_score: attempt.speaking_scaled_score,
      writing_scaled_score: attempt.writing_scaled_score,
      action_url: `/exam-history/${attemptId}`,
    });

    if (!isPlacement) {
      const resolvedExamId = attempt.exam_id ? String(attempt.exam_id) : '';
      const resolvedExamTitle = exam?.title || attempt.exam_title || 'Bài thi TOEIC';
      void this.syncExamMistakesToSrs(
        attemptId,
        userId,
        resolvedExamId,
        resolvedExamTitle,
        savedAnswers,
        examQuestions,
        Array.isArray(exam?.questions) ? (exam.questions as EmbeddedQuestionItem[]) : [],
      ).catch(() => {});
      void this.syncExamWritingToSrs(
        attemptId,
        userId,
        resolvedExamId,
        resolvedExamTitle,
        savedAnswers,
        attempt.submitted_at || new Date(),
      ).catch(() => {});
      void this.syncExamSpeakingToSrs(
        attemptId,
        userId,
        resolvedExamId,
        resolvedExamTitle,
        savedAnswers,
        attempt.submitted_at || new Date(),
      ).catch(() => {});
    }

    if (isPlacement) {
      const placementEventPayload = {
        event_id: `placement:${attemptId}`,
        event: 'USER_PLACEMENT_COMPLETED',
        user_id: userId,
        attempt_id: attemptId,
        placement_test_score: scaledScores.total_scaled,
        placement_listening_score: scaledScores.listening_scaled,
        placement_reading_score: scaledScores.reading_scaled,
        placement_speaking_score: attempt.speaking_scaled_score,
        placement_writing_score: attempt.writing_scaled_score,
        placement_skills_type: exam?.placement_type || (exam?.skills_enabled === 'ALL' ? '4SKILLS' : '2SKILLS'),
        placement_tested_at: new Date().toISOString(),
      };
      await this.outboxService.createEvent('user_queue', 'USER_PLACEMENT_COMPLETED', placementEventPayload);
    }

    const explanationByNum = new Map<number, string>();
    const explanationById = new Map<string, string>();
    for (const eq of examQuestions) {
      const rawQ: unknown = eq.question_id;
      if (rawQ && typeof rawQ === 'object') {
        const q = rawQ as Partial<ToeicQuestionDocument>;
        const exp =
          typeof q.explanation_en === 'string' && q.explanation_en.trim()
            ? q.explanation_en.trim()
            : typeof q.explanation_vi === 'string' && q.explanation_vi.trim()
              ? q.explanation_vi.trim()
              : '';
        if (exp) {
          explanationByNum.set(eq.question_number, exp);
          if (q._id) explanationById.set(String(q._id), exp);
        }
      }
    }
    if (exam && Array.isArray(exam.questions)) {
      (exam.questions as EmbeddedQuestionItem[]).forEach((q, idx) => {
        const exp = typeof q.explanation === 'string' ? q.explanation.trim() : '';
        if (!exp) return;
        const qNum = Number(q.question_number ?? idx + 1);
        const qId = String(q.id ?? q._id ?? `q-${idx + 1}`);
        explanationByNum.set(qNum, exp);
        explanationById.set(qId, exp);
      });
    }

    const responseAnswers = savedAnswers.map((ans) => ({
      ...ans,
      explanation:
        explanationById.get(String(ans.question_id)) ||
        explanationByNum.get(ans.question_number) ||
        undefined,
    }));

    return {
      attempt_id: attemptId,
      submission_id: attemptId,
      exam_id: attempt.exam_id ? String(attempt.exam_id) : '',
      total_scaled_score: scaledScores.total_scaled,
      total_score: scaledScores.total_scaled,
      scoring_version: TOEIC_SCORING_VERSION,
      listening_scaled_score: scaledScores.listening_scaled,
      listening_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      reading_score: scaledScores.reading_scaled,
      listening_raw_score: listeningRawScore,
      reading_raw_score: readingRawScore,
      speaking_raw_score: attempt.speaking_raw_score,
      speaking_scaled_score: attempt.speaking_scaled_score,
      writing_raw_score: attempt.writing_raw_score,
      writing_scaled_score: attempt.writing_scaled_score,
      sw_total_scaled_score: attempt.sw_total_scaled_score,
      correct_questions: correctCount,
      total_correct: correctCount,
      total_questions: totalQuestionsCount,
      skipped_questions: skippedCount,
      total_skipped: skippedCount,
      total_incorrect: Math.max(0, totalQuestionsCount - correctCount - skippedCount),
      accuracy_percent: totalQuestionsCount > 0 ? Math.round((correctCount / totalQuestionsCount) * 100) : 0,
      part_analysis: partAnalysisList,
      answers: responseAnswers,
    };
    } finally {
      if (!finalized) {
        await this.attemptModel
          .updateOne(
            { _id: attemptId, user_id: userId, status: AttemptStatus.IN_PROGRESS },
            { $set: { is_submitting: false }, $unset: { submitted_at: 1 } },
          )
          .catch(() => {});
      }
    }
  }

  async getAttemptResult(attemptId: string, userId: string) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy kết quả cho ID: ${attemptId}`);
    }

    const answers = await this.answerModel
      .find({ attempt_id: attemptId })
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const partAnalysis = await this.partAnalysisModel
      .find({ attempt_id: attemptId })
      .sort({ part_number: 1 })
      .exec();

    const exam = await this.examModel.findById(attempt.exam_id);
    const mappedAnswers = answers.map((ans) => {
      const rawAns: Record<string, unknown> = ans.toObject();
      let questionDetail: unknown = rawAns.question_id;

      if ((!questionDetail || typeof questionDetail === 'string') && exam && Array.isArray(exam.questions)) {
        const targetQId = String(ans.question_id);
        const embeddedList = exam.questions as EmbeddedQuestionItem[];
        const foundQ = embeddedList.find(
          (eq, idx) =>
            String(eq.id ?? eq._id ?? `q-${idx + 1}`) === targetQId ||
            Number(eq.question_number ?? idx + 1) === ans.question_number,
        );
        if (foundQ) {
          const optKeys = ['A', 'B', 'C', 'D'];
          const rawOpts = Array.isArray(foundQ.options) ? foundQ.options : [];
          const opts = rawOpts.map((o, idx) => {
            if (typeof o === 'string') return { key: optKeys[idx] ?? 'A', text_en: o };
            return {
              key: String(o.key ?? optKeys[idx] ?? 'A'),
              text_en: String(o.text ?? o.textEn ?? ''),
            };
          });
          questionDetail = {
            question_text_en: foundQ.question_text,
            question_text_vi: foundQ.question_text_vi,
            options: opts,
            explanation_en: foundQ.explanation,
            correct_option: String(foundQ.correct_answer ?? foundQ.correct_option ?? ''),
            image_url: foundQ.image_url,
            audio_url: foundQ.media_url ?? foundQ.audio_url,
          };
        }
      }
      return {
        ...rawAns,
        question_id: questionDetail,
      };
    });

    return {
      attempt,
      part_analysis: partAnalysis,
      answers: mappedAnswers,
    };
  }

  async getAdminPlacementAttempts(query: {
    page?: number;
    limit?: number;
    search?: string;
    minScore?: number;
    maxScore?: number;
    scoreBrackets?: string;
    fromDate?: string;
    toDate?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = query.limit && Number(query.limit) > 0 ? Math.min(100, Number(query.limit)) : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      status: { $in: [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED] },
      isDeleted: { $ne: true },
      $or: [
        { attempt_type: AttemptType.PLACEMENT },
        { exam_type: 'DIAGNOSTIC_TEST' },
        { exam_code: { $regex: 'placement', $options: 'i' } },
        { exam_title: { $regex: 'đầu vào', $options: 'i' } },
        { exam_title: { $regex: 'placement', $options: 'i' } },
      ],
    };

    const scoreRanges = parseCsvScoreBrackets(query.scoreBrackets);
    if (scoreRanges.length === 1) {
      filter.total_scaled_score = scoreRanges[0];
    } else if (scoreRanges.length > 1) {
      const existingAnd = Array.isArray(filter.$and) ? filter.$and : [];
      filter.$and = [
        ...existingAnd,
        { $or: scoreRanges.map((range) => ({ total_scaled_score: range })) },
      ];
    } else if (query.minScore !== undefined || query.maxScore !== undefined) {
      const scoreFilter: Record<string, number> = {};
      if (query.minScore !== undefined && !isNaN(Number(query.minScore))) {
        scoreFilter.$gte = Number(query.minScore);
      }
      if (query.maxScore !== undefined && !isNaN(Number(query.maxScore))) {
        scoreFilter.$lte = Number(query.maxScore);
      }
      if (Object.keys(scoreFilter).length > 0) {
        filter.total_scaled_score = scoreFilter;
      }
    }

    if (query.fromDate || query.toDate) {
      const dateFilter: Record<string, Date> = {};
      if (query.fromDate) {
        dateFilter.$gte = new Date(query.fromDate);
      }
      if (query.toDate) {
        dateFilter.$lte = new Date(query.toDate);
      }
      filter.submitted_at = dateFilter;
    }

    if (query.search && query.search.trim()) {
      const searchRegex = { $regex: query.search.trim(), $options: 'i' };
      const existingAnd = Array.isArray(filter.$and) ? filter.$and : [];
      filter.$and = [
        ...existingAnd,
        {
          $or: [
            { exam_title: searchRegex },
            { exam_code: searchRegex },
            { user_id: searchRegex },
          ],
        },
      ];
    }

    const sortField = query.sortBy || 'submitted_at';
    const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortDirection };

    const [total, attempts, statsAggregation] = await Promise.all([
      this.attemptModel.countDocuments(filter),
      this.attemptModel.find(filter).sort(sort).skip(skip).limit(limit).exec(),
      this.attemptModel.aggregate([
        {
          $match: {
            status: { $in: [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED] },
            isDeleted: { $ne: true },
            $or: [
              { attempt_type: AttemptType.PLACEMENT },
              { exam_type: 'DIAGNOSTIC_TEST' },
              { exam_code: { $regex: 'placement', $options: 'i' } },
              { exam_title: { $regex: 'đầu vào', $options: 'i' } },
              { exam_title: { $regex: 'placement', $options: 'i' } },
            ],
          },
        },
        {
          $group: {
            _id: null,
            total_attempts: { $sum: 1 },
            unique_learners: { $addToSet: '$user_id' },
            avg_total_score: { $avg: '$total_scaled_score' },
            avg_listening_score: { $avg: '$listening_scaled_score' },
            avg_reading_score: { $avg: '$reading_scaled_score' },
            highest_score: { $max: '$total_scaled_score' },
            lowest_score: { $min: '$total_scaled_score' },
          },
        },
      ]),
    ]);

    const statsRaw = statsAggregation[0];
    const stats = {
      total_attempts: statsRaw?.total_attempts ?? total,
      unique_learners_count: Array.isArray(statsRaw?.unique_learners) ? statsRaw.unique_learners.length : 0,
      avg_total_score: Math.round(statsRaw?.avg_total_score ?? 0),
      avg_listening_score: Math.round(statsRaw?.avg_listening_score ?? 0),
      avg_reading_score: Math.round(statsRaw?.avg_reading_score ?? 0),
      highest_score: statsRaw?.highest_score ?? 0,
      lowest_score: statsRaw?.lowest_score ?? 0,
    };

    const userIds: string[] = Array.from(new Set(attempts.map((a) => a.user_id).filter((id): id is string => Boolean(id))));
    const userProfilesMap = new Map<string, { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number }>();

    await Promise.all(
      userIds.map(async (uId) => {
        try {
          const userRes = await this.discoveryClientService.callService<{
            profile?: { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number };
          }>('user-service', `/users/profile/${uId}`, { timeout: 3000 });
          if (userRes?.profile) {
            userProfilesMap.set(uId, userRes.profile);
          }
        } catch {}
      }),
    );

    const enrichedResult = attempts.map((a) => {
      const uInfo = userProfilesMap.get(a.user_id);
      return {
        _id: String(a._id),
        attempt_id: String(a._id),
        user_id: a.user_id,
        learner_name: uInfo?.full_name,
        learner_email: uInfo?.email,
        learner_avatar_url: uInfo?.avatar_url,
        learner_target_score: uInfo?.target_toeic_score,
        exam_id: String(a.exam_id),
        exam_title: a.exam_title,
        exam_code: a.exam_code,
        exam_type: 'PLACEMENT',
        attempt_type: 'PLACEMENT',
        total_scaled_score: a.total_scaled_score ?? 0,
        listening_scaled_score: a.listening_scaled_score ?? 0,
        reading_scaled_score: a.reading_scaled_score ?? 0,
        listening_raw_score: a.listening_raw_score ?? 0,
        reading_raw_score: a.reading_raw_score ?? 0,
        speaking_raw_score: a.speaking_raw_score,
        speaking_scaled_score: a.speaking_scaled_score,
        writing_raw_score: a.writing_raw_score,
        writing_scaled_score: a.writing_scaled_score,
        sw_total_scaled_score: a.sw_total_scaled_score,
        correct_questions: a.correct_questions ?? 0,
        incorrect_questions: a.incorrect_questions ?? 0,
        skipped_questions: a.skipped_questions ?? 0,
        total_questions: a.total_questions ?? 0,
        total_time_seconds: a.total_time_seconds ?? 0,
        started_at: a.started_at,
        submitted_at: a.submitted_at,
        created_at: a.created_at,
        status: a.status,
      };
    });

    return {
      meta: {
        current: page,
        pageSize: limit,
        pages: total > 0 ? Math.ceil(total / limit) : 1,
        total,
      },
      result: enrichedResult,
      stats,
    };
  }

  async getAdminToeicAttempts(query: {
    page?: number;
    limit?: number;
    search?: string;
    examId?: string;
    skills?: string;
    minScore?: number;
    maxScore?: number;
    scoreBrackets?: string;
    fromDate?: string;
    toDate?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = query.limit && Number(query.limit) > 0 ? Math.min(100, Number(query.limit)) : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      status: { $in: [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED] },
      isDeleted: { $ne: true },
      attempt_type: { $ne: AttemptType.PLACEMENT },
      exam_type: { $ne: 'DIAGNOSTIC_TEST' },
      $and: [
        { exam_code: { $not: { $regex: 'placement', $options: 'i' } } },
        { exam_title: { $not: { $regex: 'đầu vào', $options: 'i' } } },
      ],
    };

    if (query.examId && query.examId.trim() && query.examId !== 'ALL') {
      filter.exam_id = query.examId.trim();
    }

    const requestedSkills = parseCsvFilter(query.skills).map((s) => s.toUpperCase());
    if (requestedSkills.length > 0) {
      const wants4Skills = requestedSkills.some((s) => s === '4SKILLS' || s === 'LRSW');
      const wants2Skills = requestedSkills.some((s) => s !== '4SKILLS' && s !== 'LRSW');
      if (wants4Skills !== wants2Skills) {
        const skillFilter = wants4Skills
          ? { skills_enabled: { $in: ['ALL', '4SKILLS', 'LRSW'] } }
          : { skills_enabled: { $nin: ['ALL', '4SKILLS', 'LRSW'] } };
        const matchedExams = await this.examModel.find(skillFilter, { _id: 1 }).lean().exec();
        const matchedExamIds = matchedExams.map((e) => e._id);
        filter.exam_id = { $in: matchedExamIds };
      }
    }

    const scoreRanges = parseCsvScoreBrackets(query.scoreBrackets);
    if (scoreRanges.length === 1) {
      filter.total_scaled_score = scoreRanges[0];
    } else if (scoreRanges.length > 1) {
      const existingAnd = Array.isArray(filter.$and) ? filter.$and : [];
      filter.$and = [
        ...existingAnd,
        { $or: scoreRanges.map((range) => ({ total_scaled_score: range })) },
      ];
    } else if (query.minScore !== undefined || query.maxScore !== undefined) {
      const scoreFilter: Record<string, number> = {};
      if (query.minScore !== undefined && !isNaN(Number(query.minScore))) {
        scoreFilter.$gte = Number(query.minScore);
      }
      if (query.maxScore !== undefined && !isNaN(Number(query.maxScore))) {
        scoreFilter.$lte = Number(query.maxScore);
      }
      if (Object.keys(scoreFilter).length > 0) {
        filter.total_scaled_score = scoreFilter;
      }
    }

    if (query.fromDate || query.toDate) {
      const dateFilter: Record<string, Date> = {};
      if (query.fromDate) {
        dateFilter.$gte = new Date(query.fromDate);
      }
      if (query.toDate) {
        dateFilter.$lte = new Date(query.toDate);
      }
      filter.submitted_at = dateFilter;
    }

    if (query.search && query.search.trim()) {
      let matchedUserIds: string[] = [];
      try {
        const usersRes = await this.discoveryClientService.callService<{
          result?: Array<{ user_id: string }>;
        }>('user-service', `/users/admin/users?search=${encodeURIComponent(query.search.trim())}&limit=50`, { timeout: 3000 });
        if (Array.isArray(usersRes?.result)) {
          matchedUserIds = usersRes.result.map((u) => u.user_id).filter(Boolean);
        }
      } catch {}

      const searchRegex = { $regex: query.search.trim(), $options: 'i' };
      const searchConditions: Array<Record<string, unknown>> = [
        { exam_title: searchRegex },
        { exam_code: searchRegex },
        { user_id: searchRegex },
      ];
      if (matchedUserIds.length > 0) {
        searchConditions.push({ user_id: { $in: matchedUserIds } });
      }
      (filter.$and as Array<Record<string, unknown>>).push({
        $or: searchConditions,
      });
    }

    const sortField = query.sortBy || 'submitted_at';
    const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortDirection };

    const [total, attempts, statsAggregation] = await Promise.all([
      this.attemptModel.countDocuments(filter),
      this.attemptModel.find(filter).sort(sort).skip(skip).limit(limit).exec(),
      this.attemptModel.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total_attempts: { $sum: 1 },
            unique_learners: { $addToSet: '$user_id' },
            avg_total_score: { $avg: '$total_scaled_score' },
            avg_listening_score: { $avg: '$listening_scaled_score' },
            avg_reading_score: { $avg: '$reading_scaled_score' },
            highest_score: { $max: '$total_scaled_score' },
            lowest_score: { $min: '$total_scaled_score' },
          },
        },
      ]),
    ]);

    const statsRaw = statsAggregation[0];
    const stats = {
      total_attempts: statsRaw?.total_attempts ?? total,
      unique_learners_count: Array.isArray(statsRaw?.unique_learners) ? statsRaw.unique_learners.length : 0,
      avg_total_score: Math.round(statsRaw?.avg_total_score ?? 0),
      avg_listening_score: Math.round(statsRaw?.avg_listening_score ?? 0),
      avg_reading_score: Math.round(statsRaw?.avg_reading_score ?? 0),
      highest_score: statsRaw?.highest_score ?? 0,
      lowest_score: statsRaw?.lowest_score ?? 0,
    };

    const userIds: string[] = Array.from(new Set(attempts.map((a) => a.user_id).filter((id): id is string => Boolean(id))));
    const examIds = Array.from(new Set(attempts.map((a) => a.exam_id).filter(Boolean)));
    const userProfilesMap = new Map<string, { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number }>();
    const examsMap = new Map<string, { title?: string; code?: string; skills_enabled?: string }>();

    const [examsList] = await Promise.all([
      this.examModel.find({ _id: { $in: examIds } }, { title: 1, code: 1, skills_enabled: 1 }).lean().exec(),
      Promise.all(
        userIds.map(async (uId) => {
          try {
            const userRes = await this.discoveryClientService.callService<{
              profile?: { full_name?: string; email?: string; avatar_url?: string; target_toeic_score?: number };
            }>('user-service', `/users/profile/${uId}`, { timeout: 3000 });
            if (userRes?.profile) {
              userProfilesMap.set(uId, userRes.profile);
            }
          } catch {}
        }),
      ),
    ]);

    examsList.forEach((e) => {
      examsMap.set(String(e._id), e);
    });

    const enrichedResult = attempts.map((a) => {
      const uInfo = userProfilesMap.get(a.user_id);
      const eInfo = examsMap.get(String(a.exam_id));
      const skillsMode = eInfo?.skills_enabled === 'ALL' || eInfo?.skills_enabled === '4SKILLS' || eInfo?.skills_enabled === 'LRSW'
        ? '4SKILLS'
        : '2SKILLS';

      return {
        _id: String(a._id),
        attempt_id: String(a._id),
        user_id: a.user_id,
        learner_name: uInfo?.full_name,
        learner_email: uInfo?.email,
        learner_avatar_url: uInfo?.avatar_url,
        learner_target_score: uInfo?.target_toeic_score,
        exam_id: String(a.exam_id),
        exam_title: a.exam_title,
        exam_code: a.exam_code,
        skills_enabled: skillsMode,
        exam_type: a.exam_type || a.attempt_type || 'FULL_TEST',
        attempt_type: a.attempt_type || 'FULL_TEST',
        total_scaled_score: a.total_scaled_score ?? 0,
        listening_scaled_score: a.listening_scaled_score ?? 0,
        reading_scaled_score: a.reading_scaled_score ?? 0,
        listening_raw_score: a.listening_raw_score ?? 0,
        reading_raw_score: a.reading_raw_score ?? 0,
        speaking_raw_score: a.speaking_raw_score,
        speaking_scaled_score: a.speaking_scaled_score,
        writing_raw_score: a.writing_raw_score,
        writing_scaled_score: a.writing_scaled_score,
        sw_total_scaled_score: a.sw_total_scaled_score,
        correct_questions: a.correct_questions ?? 0,
        incorrect_questions: a.incorrect_questions ?? 0,
        skipped_questions: a.skipped_questions ?? 0,
        total_questions: a.total_questions ?? 0,
        total_time_seconds: a.total_time_seconds ?? 0,
        started_at: a.started_at,
        submitted_at: a.submitted_at,
        created_at: a.created_at,
        status: a.status,
      };
    });

    return {
      meta: {
        current: page,
        pageSize: limit,
        pages: total > 0 ? Math.ceil(total / limit) : 1,
        total,
      },
      result: enrichedResult,
      stats,
    };
  }

  async getAdminAttemptResult(attemptId: string) {
    const attempt = await this.attemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy kết quả bài thi cho ID: ${attemptId}`);
    }

    const answers = await this.answerModel
      .find({ attempt_id: attemptId })
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const partAnalysis = await this.partAnalysisModel
      .find({ attempt_id: attemptId })
      .sort({ part_number: 1 })
      .exec();

    const exam = await this.examModel.findById(attempt.exam_id);
    const mappedAnswers = answers.map((ans) => {
      const rawAns: Record<string, unknown> = ans.toObject();
      let questionDetail: unknown = rawAns.question_id;

      if ((!questionDetail || typeof questionDetail === 'string') && exam && Array.isArray(exam.questions)) {
        const targetQId = String(ans.question_id);
        const embeddedList = exam.questions as EmbeddedQuestionItem[];
        const foundQ = embeddedList.find(
          (eq, idx) =>
            String(eq.id ?? eq._id ?? `q-${idx + 1}`) === targetQId ||
            Number(eq.question_number ?? idx + 1) === ans.question_number,
        );
        if (foundQ) {
          const optKeys = ['A', 'B', 'C', 'D'];
          const rawOpts = Array.isArray(foundQ.options) ? foundQ.options : [];
          const opts = rawOpts.map((o, idx) => {
            if (typeof o === 'string') return { key: optKeys[idx] ?? 'A', text_en: o };
            return {
              key: String(o.key ?? optKeys[idx] ?? 'A'),
              text_en: String(o.text ?? o.textEn ?? ''),
            };
          });
          questionDetail = {
            question_text_en: foundQ.question_text,
            question_text_vi: foundQ.question_text_vi,
            options: opts,
            explanation_en: foundQ.explanation,
            correct_option: String(foundQ.correct_answer ?? foundQ.correct_option ?? ''),
            image_url: foundQ.image_url,
            audio_url: foundQ.media_url ?? foundQ.audio_url,
          };
        }
      }
      return {
        ...rawAns,
        question_id: questionDetail,
      };
    });

    let learnerInfo: Record<string, unknown> = { user_id: attempt.user_id };
    try {
      const userRes = await this.discoveryClientService.callService<{
        profile?: Record<string, unknown>;
      }>('user-service', `/users/profile/${attempt.user_id}`, { timeout: 3000 });
      if (userRes?.profile) {
        learnerInfo = userRes.profile;
      }
    } catch {}

    return {
      attempt,
      part_analysis: partAnalysis,
      answers: mappedAnswers,
      learner: learnerInfo,
      exam: exam
        ? {
            _id: exam._id,
            title: exam.title,
            code: exam.code,
            duration_minutes: exam.duration_minutes,
            total_questions: exam.total_questions,
          }
        : null,
    };
  }

  async getAdminUserAttempts(userId: string) {
    return this.examProfileService.getUserExamHistory(userId);
  }

  async updateAdminAttemptScore(
    attemptId: string,
    dto: UpdateAttemptScoreDto,
    adminUser: { user_id?: string; email?: string; full_name?: string },
  ) {
    const attempt = await this.attemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy bài làm với ID: ${attemptId}`);
    }

    const listeningScore =
      dto.listening_scaled_score !== undefined ? dto.listening_scaled_score : attempt.listening_scaled_score;
    const readingScore =
      dto.reading_scaled_score !== undefined ? dto.reading_scaled_score : attempt.reading_scaled_score;
    const totalScore =
      dto.total_scaled_score !== undefined ? dto.total_scaled_score : listeningScore + readingScore;

    attempt.listening_scaled_score = listeningScore;
    attempt.reading_scaled_score = readingScore;
    attempt.total_scaled_score = totalScore;
    if (dto.speaking_scaled_score !== undefined) {
      attempt.speaking_scaled_score = dto.speaking_scaled_score;
    }
    if (dto.writing_scaled_score !== undefined) {
      attempt.writing_scaled_score = dto.writing_scaled_score;
    }
    if (dto.speaking_scaled_score !== undefined || dto.writing_scaled_score !== undefined) {
      attempt.sw_total_scaled_score =
        (attempt.speaking_scaled_score ?? 0) + (attempt.writing_scaled_score ?? 0);
    }
    if (dto.teacher_feedback !== undefined) {
      attempt.teacher_feedback = dto.teacher_feedback;
    }
    attempt.is_score_manually_edited = true;
    attempt.score_edited_by = adminUser.user_id;
    attempt.score_edited_at = new Date();
    await attempt.save();

    if (attempt.attempt_type === AttemptType.PLACEMENT) {
      try {
        await this.discoveryClientService.callService(
          'user-service',
          `/users/profile/${attempt.user_id}/placement-score`,
          {
            method: 'PATCH',
            body: {
              placement_test_score: totalScore,
              placement_listening_score: listeningScore,
              placement_reading_score: readingScore,
              ...(attempt.speaking_scaled_score !== undefined
                ? { placement_speaking_score: attempt.speaking_scaled_score }
                : {}),
              ...(attempt.writing_scaled_score !== undefined
                ? { placement_writing_score: attempt.writing_scaled_score }
                : {}),
              current_estimated_score: totalScore,
              is_score_manually_edited: true,
            },
          },
        );
      } catch {}
    }

    let learnerEmail = '';
    let learnerName = '';
    try {
      const userRes = await this.discoveryClientService.callService<{
        profile?: { email?: string; full_name?: string };
      }>('user-service', `/users/profile/${attempt.user_id}`, { timeout: 3000 });
      if (userRes?.profile?.email) {
        learnerEmail = userRes.profile.email;
      }
      if (userRes?.profile?.full_name) {
        learnerName = userRes.profile.full_name;
      }
    } catch {}

    const exam = await this.examModel.findById(attempt.exam_id);
    const examTitle = attempt.exam_title || exam?.title;

    await this.outboxService.createEvent('notification_queue', 'EXAM_SCORE_UPDATED', {
        event: 'EXAM_SCORE_UPDATED',
        event_id: `exam-score-updated:${String(attempt._id)}:${Date.now()}`,
        user_id: attempt.user_id,
        ...(dto.send_email !== false && learnerEmail ? { email: learnerEmail } : {}),
        full_name: learnerName,
        exam_title: examTitle,
        attempt_id: String(attempt._id),
        total_scaled_score: totalScore,
        listening_scaled_score: listeningScore,
        reading_scaled_score: readingScore,
        speaking_scaled_score: attempt.speaking_scaled_score,
        writing_scaled_score: attempt.writing_scaled_score,
        action_url: `/exam-history/${encodeURIComponent(String(attempt._id))}`,
        teacher_feedback: attempt.teacher_feedback || '',
        updated_by: adminUser.full_name || adminUser.email || 'Ban Quản Trị LingoSphere',
      });

    return this.getAdminAttemptResult(attemptId);
  }

  async resetUserData(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.attemptModel.deleteMany({ user_id: userId }).exec(),
      this.answerModel.deleteMany({ user_id: userId }).exec(),
      this.partAnalysisModel.deleteMany({ user_id: userId }).exec(),
      this.examProfileService.resetUserProfile(userId),
    ]);
    return { success: true, message: 'Đã xóa toàn bộ lịch sử thi của người dùng thành công' };
  }

  private async runWithConcurrency<T>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<void>,
  ): Promise<void> {
    const maxWorkers = Math.max(1, Math.min(limit, items.length));
    let nextIndex = 0;
    const runners = Array.from({ length: maxWorkers }, async () => {
      while (nextIndex < items.length) {
        const current = nextIndex++;
        await worker(items[current]);
      }
    });
    await Promise.all(runners);
  }

  private async loadExamQuestionImage(
    imageRef?: string,
  ): Promise<{ data: string; mime_type: string } | undefined> {
    const ref = String(imageRef || '').trim();
    if (!ref || !isImageMediaRef(ref)) return undefined;
    if (/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.test(ref)) {
      const m = ref.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i)!;
      const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
      return { data: m[2].replace(/\s/g, ''), mime_type: mime };
    }
    if (/^[a-f\d]{24}$/i.test(ref)) {
      try {
        const res = await this.discoveryClientService.callService<{ data?: string; mime_type?: string }>(
          'media',
          `/media/files/${encodeURIComponent(ref)}/assessment-image`,
          { timeout: 12000 },
        );
        if (res?.data && res?.mime_type && /^image\/(jpeg|png|webp)$/.test(res.mime_type)) {
          return { data: res.data, mime_type: res.mime_type };
        }
      } catch (err) {
        this.logger.warn(`[ExamAI] Không tải được ảnh từ media-service (${ref}): ${err instanceof Error ? err.message : String(err)}`);
      }
      return undefined;
    }
    const publicBase = (
      this.configService.get<string>('MEDIA_PUBLIC_URL') ||
      this.configService.get<string>('R2_PUBLIC_URL') ||
      ''
    ).replace(/\/+$/, '');
    const isRelativeKeyOrManagedMedia =
      !/^https?:\/\//i.test(ref) ||
      /\/media\/stream\//i.test(ref) ||
      (publicBase.length > 0 && ref.startsWith(publicBase));

    if (isRelativeKeyOrManagedMedia) {
      try {
        const res = await this.discoveryClientService.callService<{ data?: string; mime_type?: string }>(
          'media',
          '/media/internal/assessment-image',
          {
            method: 'POST',
            body: { key: ref },
            timeout: 15000,
          },
        );
        if (res?.data && res?.mime_type && /^image\/(jpeg|png|webp)$/.test(res.mime_type)) {
          return { data: res.data, mime_type: res.mime_type };
        }
      } catch (err) {
        this.logger.warn(
          `[ExamAI] Không tải được ảnh qua media-service (${ref}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (!/^https?:\/\//i.test(ref)) return undefined;
    }

    const resolvedUrl = ref;
    try {
      const response = await fetch(resolvedUrl, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) return undefined;
      const rawMime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const inferredMime = rawMime === 'image/jpg'
        ? 'image/jpeg'
        : /^image\/(jpeg|png|webp)$/.test(rawMime)
          ? rawMime
          : /\.png(\?|$)/i.test(resolvedUrl)
            ? 'image/png'
            : /\.webp(\?|$)/i.test(resolvedUrl)
              ? 'image/webp'
              : 'image/jpeg';
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) return undefined;
      return { data: buffer.toString('base64'), mime_type: inferredMime };
    } catch (err) {
      this.logger.warn(`[ExamAI] Không tải được ảnh đề thi (${resolvedUrl}): ${err instanceof Error ? err.message : String(err)}`);
      return undefined;
    }
  }

  private async evaluateSpeakingAnswer(
    audioData: string,
    prompt: string,
    userId: string,
    sourceId: string,
    context?: { instruction?: string; sourceText?: string; imageUrl?: string },
  ): Promise<{ whisper_transcript?: string; ai_score?: number; ai_feedback?: Record<string, unknown> } | null> {
    if (!audioData) return null;
    try {
      const original = await loadExamAudio(this.discoveryClientService, userId, audioData);
      audioData = original.data;
      const taskPrompt = (prompt || 'Answer the question clearly in English.').slice(0, 20000);
      const inferredType = inferExamSpeakingExerciseType(taskPrompt, Boolean(context?.imageUrl));
      const readAloudRef = inferredType === 'READ_ALOUD'
        ? extractExamReadAloudReference(taskPrompt, context?.sourceText)
        : '';
      const taskImage = inferredType === 'DESCRIBE_PICTURE'
        ? await this.loadExamQuestionImage(context?.imageUrl)
        : undefined;
      // Fallback gracefully if a READ_ALOUD question has no extractable reference text or DESCRIBE_PICTURE has no image.
      const exerciseType =
        inferredType === 'READ_ALOUD' && readAloudRef.length < 15
          ? 'ANSWER_QUESTION'
          : inferredType === 'DESCRIBE_PICTURE' && !taskImage
            ? 'ANSWER_QUESTION'
            : inferredType;
      const resolvedSourceText =
        exerciseType === 'READ_ALOUD'
          ? readAloudRef
          : context?.sourceText?.trim() || (exerciseType === 'RESPOND_USING_INFORMATION' ? taskPrompt : '');
      const aiResponse = await this.discoveryClientService.callService<{
        _id?: string;
        status?: string;
        output_data?: {
          overall_score?: number;
          transcript?: string;
          grading_version?: string;
          criteria_scores?: {
            pronunciation?: number;
            task_achievement?: number;
            fluency?: number;
            grammatical_accuracy?: number;
            lexical_resource?: number;
            naturalness?: number;
          };
          criteria_feedback?: Record<string, unknown>;
          azure_assessments?: unknown[];
          learning_issues?: unknown[];
          task_assessment?: Record<string, unknown>;
          score_policy?: Record<string, unknown>;
          detailed_feedback?: string;
          weaknesses?: string[];
          actionable_tips?: string[];
          strengths?: string[];
          grammar_errors?: unknown[];
          vocabulary_errors?: unknown[];
          mispronounced_words?: string[];
        };
      }>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'EXAM',
            source_type: 'SPEAKING_ATTEMPT',
            source_id: sourceId,
            evaluation_type: 'SPEAKING',
            input_data: currentSpeakingTask({
              exercise_type: exerciseType,
              grading_standard: 'PRACTICAL',
              cefr_level: 'B1',
              task_prompt: taskPrompt,
              ...(exerciseType === 'READ_ALOUD' ? { reference_text: readAloudRef.slice(0, 15000) } : {}),
              ...(taskImage ? { task_image: taskImage } : {}),
              ...(context?.instruction ? { instruction: context.instruction.slice(0, 20000) } : {}),
              ...(resolvedSourceText ? { source_text: resolvedSourceText.slice(0, 20000) } : {}),
              audio_data: audioData,
              audio_mime_type: original.mime,
              audio_recordings: original.refs,
            }),
          },
          timeout: 75000,
          throwOnHttpError: true,
        },
      );

      if (aiResponse?.status !== 'COMPLETED') return null;
      const aiData = aiResponse?.output_data;
      if (!aiData || typeof aiData.overall_score !== 'number') return null;

      return {
        whisper_transcript: aiData.transcript || '',
        ai_score: aiData.overall_score,
        ai_feedback: {
          pronunciation_score: aiData.criteria_scores?.pronunciation ?? aiData.overall_score,
          fluency_score: aiData.criteria_scores?.fluency ?? aiData.overall_score,
          task_achievement_score: aiData.criteria_scores?.task_achievement ?? aiData.overall_score,
          grammar_score: aiData.criteria_scores?.grammatical_accuracy ?? aiData.overall_score,
          vocabulary_score: aiData.criteria_scores?.lexical_resource ?? aiData.overall_score,
          detailed_comment: aiData.detailed_feedback || '',
          improvement_tips: Array.isArray(aiData.actionable_tips) && aiData.actionable_tips.length > 0
            ? aiData.actionable_tips
            : Array.isArray(aiData.weaknesses)
              ? aiData.weaknesses
              : [],
          strengths: aiData.strengths || [],
          weaknesses: aiData.weaknesses || [],
          grammar_errors: aiData.grammar_errors || [],
          vocabulary_errors: aiData.vocabulary_errors || [],
          mispronounced_words: aiData.mispronounced_words || [],
          criteria_scores: aiData.criteria_scores,
          criteria_feedback: aiData.criteria_feedback,
          azure_assessments: aiData.azure_assessments,
          learning_issues: aiData.learning_issues,
          task_assessment: aiData.task_assessment,
          score_policy: aiData.score_policy,
          evaluation_id: aiResponse._id ? String(aiResponse._id) : undefined,
          grading_version: aiData.grading_version,
          exercise_type: exerciseType,
          prompt_text_en: taskPrompt.slice(0, 400),
        },
      };
    } catch (err: unknown) {
      this.logger.warn(
        `[ExamAI] Speaking evaluation failed (${sourceId}): ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  private async evaluateWritingAnswer(
    textAnswer: string,
    prompt: string,
    userId: string,
    sourceId: string,
    context?: { instruction?: string; sourceText?: string; imageUrl?: string },
  ): Promise<{ ai_score?: number; ai_feedback?: Record<string, unknown> } | null> {
    try {
      assertWritingInput(textAnswer);
    } catch (err: unknown) {
      const reasonMessage =
        err instanceof Error && err.message
          ? err.message
          : 'Bài viết không hợp lệ hoặc chưa có nội dung tiếng Anh để chấm điểm.';
      return {
        ai_score: 0,
        ai_feedback: {
          task_achievement_score: 0,
          coherence_score: 0,
          grammar_score: 0,
          vocabulary_score: 0,
          detailed_comment: reasonMessage,
          improvement_tips: ['Hãy viết câu trả lời bằng tiếng Anh rõ ràng, đúng yêu cầu đề bài.'],
        },
      };
    }

    try {
      const taskPrompt = (prompt || 'Write a response in English.').slice(0, 20000);
      const inferredWritingType = inferExamWritingExerciseType(taskPrompt, Boolean(context?.imageUrl));
      const taskImage = inferredWritingType === 'DESCRIBE_PICTURE'
        ? await this.loadExamQuestionImage(context?.imageUrl)
        : undefined;
      const exerciseType = inferredWritingType === 'DESCRIBE_PICTURE' && !taskImage ? 'EXPRESS_OPINION' : inferredWritingType;
      const pictureKeywords = exerciseType === 'DESCRIBE_PICTURE' ? extractExamPictureKeywords(taskPrompt) : [];
      const resolvedSourceText = (
        context?.sourceText?.trim() || (exerciseType === 'WRITE_EMAIL' ? taskPrompt : '')
      ).slice(0, 20000);
      const combinedDirective = `${context?.instruction || ''}\n${taskPrompt}`;
      const minWordsMatch = combinedDirective.match(
        /(?:at least|minimum(?:\s+of)?|no fewer than|tối thiểu)\s+(\d{2,3})\s*(?:words|từ)|(\d{2,3})\s*[-–]\s*\d{2,3}\s*(?:words|từ)/i,
      );
      const parsedMinWords = Number(minWordsMatch?.[1] || minWordsMatch?.[2] || 0);
      const minWords =
        inferredWritingType === 'DESCRIBE_PICTURE' || exerciseType === 'DESCRIBE_PICTURE'
          ? 0
          : Number.isInteger(parsedMinWords) && parsedMinWords >= 10 && parsedMinWords <= 600
            ? parsedMinWords
            : exerciseType === 'EXPRESS_OPINION'
              ? 150
              : exerciseType === 'WRITE_EMAIL'
                ? 50
                : 0;
      const cefrMatch = combinedDirective.match(/\b(A1|A2|B1|B2|C1|C2)\b/i);
      const writingLevel = cefrMatch ? cefrMatch[1].toUpperCase() : 'B1';

      const aiResponse = await this.discoveryClientService.callService<{
        _id?: string;
        status?: string;
        output_data?: {
          overall_score?: number;
          estimated_cefr?: string;
          score_reason?: string;
          detailed_feedback?: string;
          grading_version?: string;
          criteria_bands?: Record<string, string | null>;
          criteria_scores?: {
            task_achievement?: number | null;
            grammatical_accuracy?: number | null;
            lexical_resource?: number | null;
            coherence?: number | null;
            naturalness?: number | null;
            register?: number | null;
          };
          criteria_feedback?: Record<string, unknown>;
          task_assessment?: Record<string, unknown>;
          score_policy?: Record<string, unknown>;
          strengths?: string[];
          weaknesses?: string[];
          actionable_tips?: string[];
          grammar_errors?: unknown[];
          vocabulary_errors?: unknown[];
          improved_version?: string;
        };
      }>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'EXAM',
            source_type: 'WRITING_SUBMISSION',
            source_id: sourceId,
            evaluation_type: 'WRITING',
            input_data: {
              grading_version: WRITING_GRADING_VERSION,
              prompt_version: WRITING_PROMPT_VERSION,
              grading_standard: 'PRACTICAL',
              exercise_type: exerciseType,
              writing_level: writingLevel,
              ...(minWords > 0 ? { min_words: minWords } : {}),
              ...(taskImage ? { task_image: taskImage } : {}),
              ...(pictureKeywords.length ? { keywords: pictureKeywords } : {}),
              task_prompt: taskPrompt,
              ...(context?.instruction ? { instruction: context.instruction.slice(0, 20000) } : {}),
              ...(resolvedSourceText ? { source_text: resolvedSourceText } : {}),
              student_submission: textAnswer,
            },
          },
          timeout: 75000,
          throwOnHttpError: true,
        },
      );

      if (aiResponse?.status !== 'COMPLETED') return null;
      const aiData = aiResponse?.output_data;
      if (!aiData || !aiData.criteria_scores) return null;

      const c = aiData.criteria_scores;
      const [wTask, wGrammar, wLexical, wCoherence, wNaturalness, wRegister] =
        exerciseType === 'WRITE_EMAIL'
          ? [30, 25, 15, 12, 8, 10]
          : [30, 20, 15, 15, 10, 10];
      const weighted = Math.round(
        ((c.task_achievement ?? 0) * wTask +
          (c.grammatical_accuracy ?? 0) * wGrammar +
          (c.lexical_resource ?? 0) * wLexical +
          (c.coherence ?? 0) * wCoherence +
          (c.naturalness ?? 0) * wNaturalness +
          (c.register ?? 0) * wRegister) /
          100,
      );
      const finalScore = typeof aiData.overall_score === 'number' ? aiData.overall_score : weighted;

      return {
        ai_score: finalScore,
        ai_feedback: {
          task_achievement_score: c.task_achievement ?? finalScore,
          coherence_score: c.coherence ?? finalScore,
          grammar_score: c.grammatical_accuracy ?? finalScore,
          vocabulary_score: c.lexical_resource ?? finalScore,
          detailed_comment: aiData.score_reason || aiData.detailed_feedback || '',
          improvement_tips: Array.isArray(aiData.actionable_tips) && aiData.actionable_tips.length > 0
            ? aiData.actionable_tips
            : Array.isArray(aiData.weaknesses)
              ? aiData.weaknesses
              : [],
          strengths: aiData.strengths || [],
          weaknesses: aiData.weaknesses || [],
          grammar_errors: aiData.grammar_errors || [],
          vocabulary_errors: aiData.vocabulary_errors || [],
          improved_version: aiData.improved_version,
          criteria_bands: aiData.criteria_bands,
          criteria_scores: c,
          criteria_feedback: aiData.criteria_feedback,
          task_assessment: aiData.task_assessment,
          score_policy: aiData.score_policy,
          estimated_cefr: aiData.estimated_cefr,
          exercise_type: exerciseType,
          evaluation_id: aiResponse._id ? String(aiResponse._id) : undefined,
          grading_version: aiData.grading_version,
        },
      };
    } catch (err: unknown) {
      this.logger.warn(
        `[ExamAI] Writing evaluation failed (${sourceId}): ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  private async syncExamMistakesToSrs(
    attemptId: string,
    userId: string,
    examId: string,
    examTitle: string,
    savedAnswers: Array<{
      question_id: string;
      part_number: number;
      question_number: number;
      selected_option?: string;
      correct_option?: string;
      is_correct: boolean;
    }>,
    examQuestions: Array<{ question_number: number; question_id: unknown }>,
    embeddedQuestions: EmbeddedQuestionItem[],
  ) {
    if (!attemptId || !examId || !userId) return;

    const eqByNum = new Map<number, ToeicQuestionDocument>();
    for (const eq of examQuestions) {
      if (eq?.question_id) {
        eqByNum.set(Number(eq.question_number), eq.question_id as ToeicQuestionDocument);
      }
    }
    const embByNum = new Map<number, EmbeddedQuestionItem>();
    embeddedQuestions.forEach((q, idx) => {
      embByNum.set(Number(q.question_number ?? idx + 1), q);
    });

    const mistakes = savedAnswers.flatMap((ans) => {
      if (ans.is_correct || ans.part_number >= 8) return [];
      const expectedKey = String(ans.correct_option || '').trim();
      if (!expectedKey || expectedKey === 'WRITING' || expectedKey === 'SPEAKING') return [];

      const qDoc = eqByNum.get(Number(ans.question_number));
      const emb = embByNum.get(Number(ans.question_number));
      const rawText = qDoc?.question_text_en || qDoc?.question_text_vi || emb?.question_text || emb?.question_text_vi || `Câu ${ans.question_number}`;
      const questionText = /^\s*\[/.test(rawText) ? rawText : `[Part ${ans.part_number}] ${rawText}`;

      const rawOptions = qDoc?.options || emb?.options || [];
      const options = Array.isArray(rawOptions)
        ? rawOptions.map((opt: any, i: number) => {
            if (typeof opt === 'string') return { key: String.fromCharCode(65 + i), text: opt };
            const key = String(opt?.option_key || opt?.key || String.fromCharCode(65 + i));
            const text = String(opt?.option_text || opt?.text || opt?.textEn || key);
            return { key, text };
          })
        : [];

      const matchedOpt = options.find((o) => o.key.toUpperCase() === expectedKey.toUpperCase());
      const correctAnswer = matchedOpt ? matchedOpt.text : expectedKey;
      const selectedOpt = ans.selected_option
        ? options.find((o) => o.key.toUpperCase() === String(ans.selected_option).trim().toUpperCase())
        : undefined;
      const userAnswer = selectedOpt ? selectedOpt.text : (ans.selected_option || 'Chưa làm');

      const domain = ans.part_number <= 4 ? 'LISTENING' : 'READING';
      const audioUrl = emb?.audio_url || (domain === 'LISTENING' ? emb?.media_url : undefined);
      const imageUrl = emb?.image_url;

      return [{
        question_id: `exam:${examId}:q:${ans.question_id || ans.question_number}`,
        question_text: questionText,
        options,
        user_answer: userAnswer,
        correct_answer: correctAnswer,
        explanation: qDoc?.explanation_vi || qDoc?.explanation_en || emb?.explanation || '',
        domain,
        exercise_type: `TOEIC_PART_${ans.part_number}`,
        question_data: {
          part_number: ans.part_number,
          question_number: ans.question_number,
          ...(audioUrl ? { audio_url: audioUrl } : {}),
          ...(imageUrl ? { image_url: imageUrl } : {}),
        },
      }];
    });

    if (mistakes.length === 0) return;

    const payload = {
      status: 'PENDING',
      event_id: `exam-attempt:${attemptId}`,
      user_id: userId,
      exam_id: examId,
      exam_title: examTitle,
      mistakes,
    };

    await this.attemptModel.updateOne(
      { _id: attemptId },
      { $set: { mistake_sync: payload } },
    );

    try {
      const result = await this.discoveryClientService.callService<{ accepted: boolean; event_id: string }>(
        'practice',
        '/practice/internal/exam-mistakes/sync',
        {
          method: 'POST',
          body: payload,
          timeout: 10000,
        },
      );
      if (result?.accepted && result.event_id === payload.event_id) {
        await this.attemptModel.updateOne(
          { _id: attemptId, 'mistake_sync.event_id': payload.event_id, 'mistake_sync.status': 'PENDING' },
          { $set: { 'mistake_sync.status': 'COMPLETE', 'mistake_sync.completed_at': new Date() } },
        );
      }
    } catch {}
  }

  private async syncExamWritingToSrs(
    attemptId: string,
    userId: string,
    examId: string,
    examTitle: string,
    savedAnswers: Array<{
      question_id: string;
      part_number: number;
      question_number: number;
      correct_option?: string;
      ai_feedback?: Record<string, unknown>;
    }>,
    submittedAt: Date,
  ) {
    if (!attemptId || !userId) return;
    const entries = savedAnswers.flatMap((ans) => {
      const fb = ans.ai_feedback as Record<string, any> | undefined;
      if (!fb || typeof fb !== 'object') return [];
      const isSpeaking =
        String(ans.correct_option || '').toUpperCase() === 'SPEAKING' ||
        'pronunciation_score' in fb ||
        'azure_assessments' in fb;
      if (isSpeaking) return [];
      const isWriting =
        String(ans.correct_option || '').toUpperCase() === 'WRITING' ||
        'improved_version' in fb ||
        'task_achievement_score' in fb;
      if (!isWriting) return [];
      const hasEvidence =
        (Array.isArray(fb.grammar_errors) && fb.grammar_errors.length > 0) ||
        (fb.criteria_scores && typeof fb.criteria_scores === 'object') ||
        (fb.task_assessment && typeof fb.task_assessment === 'object');
      if (!hasEvidence) return [];
      return [
        {
          submission_id: `exam-writing:${attemptId}:q:${ans.question_number}`,
          exercise_id: `exam:${examId || attemptId}:q:${ans.question_number}`,
          exercise_title: `${examTitle} · Câu ${ans.question_number}`,
          exercise_type: String(fb.exercise_type || 'EXPRESS_OPINION'),
          grading_standard: 'PRACTICAL',
          cefr_level:
            typeof fb.estimated_cefr === 'string' ? fb.estimated_cefr : 'B1',
          context_id: null,
          observed_at: submittedAt.toISOString(),
          ai_evaluation: {
            grammar_errors: Array.isArray(fb.grammar_errors)
              ? fb.grammar_errors
              : [],
            criteria_scores: fb.criteria_scores || {},
            criteria_feedback: fb.criteria_feedback || {},
            task_assessment: fb.task_assessment,
            score_reason:
              typeof fb.detailed_comment === 'string'
                ? fb.detailed_comment
                : '',
          },
          source_meta: {
            exam_id: examId,
            attempt_id: attemptId,
            question_number: ans.question_number,
          },
        },
      ];
    });

    if (entries.length === 0) return;

    const payload = {
      status: 'PENDING',
      event_id: `exam-writing-srs:${attemptId}`,
      user_id: userId,
      source_type: 'EXAM' as const,
      entries,
    };

    await this.attemptModel.updateOne(
      { _id: attemptId },
      { $set: { writing_srs_sync: payload } },
    );

    try {
      const result = await this.discoveryClientService.callService<{
        accepted: boolean;
        event_id: string;
      }>('practice', '/practice/writing/srs/internal/ingest', {
        method: 'POST',
        body: payload,
        timeout: 15000,
      });
      if (result?.accepted && result.event_id === payload.event_id) {
        await this.attemptModel.updateOne(
          {
            _id: attemptId,
            'writing_srs_sync.event_id': payload.event_id,
            'writing_srs_sync.status': 'PENDING',
          },
          {
            $set: {
              'writing_srs_sync.status': 'COMPLETE',
              'writing_srs_sync.completed_at': new Date(),
            },
          },
        );
      }
    } catch {}
  }

  private async syncExamSpeakingToSrs(
    attemptId: string,
    userId: string,
    examId: string,
    examTitle: string,
    savedAnswers: Array<{
      question_number: number;
      correct_option?: string;
      ai_score?: number;
      ai_feedback?: Record<string, unknown>;
    }>,
    submittedAt: Date,
  ) {
    if (!attemptId || !userId) return;
    const entries = savedAnswers.flatMap((ans) => {
      const fb = ans.ai_feedback as Record<string, any> | undefined;
      if (!fb || typeof fb !== 'object') return [];
      const isSpeaking =
        String(ans.correct_option || '').toUpperCase() === 'SPEAKING' ||
        'pronunciation_score' in fb ||
        'azure_assessments' in fb;
      if (!isSpeaking || typeof ans.ai_score !== 'number') return [];
      return [
        {
          submission_id: `exam-speaking:${attemptId}:q:${ans.question_number}`,
          exercise_id: `exam-speaking:${examId || attemptId}:q:${ans.question_number}`,
          exercise_title: `${examTitle} · Câu ${ans.question_number}`,
          exercise_type: String(fb.exercise_type || 'ANSWER_QUESTION'),
          cefr_level:
            typeof fb.estimated_cefr === 'string' ? fb.estimated_cefr : 'B1',
          prompt_text_en:
            typeof fb.prompt_text_en === 'string' ? fb.prompt_text_en : '',
          context_id: null,
          observed_at: submittedAt.toISOString(),
          overall_score: ans.ai_score,
          pronunciation_score:
            typeof fb.pronunciation_score === 'number'
              ? fb.pronunciation_score
              : null,
          learning_issues: Array.isArray(fb.learning_issues)
            ? fb.learning_issues
            : [],
          mispronounced_words: Array.isArray(fb.mispronounced_words)
            ? fb.mispronounced_words
            : [],
          grammar_errors: Array.isArray(fb.grammar_errors)
            ? fb.grammar_errors
            : [],
          vocabulary_errors: Array.isArray(fb.vocabulary_errors)
            ? fb.vocabulary_errors
            : [],
          source_meta: {
            exam_id: examId,
            attempt_id: attemptId,
            question_number: ans.question_number,
          },
        },
      ];
    });

    if (entries.length === 0) return;

    const payload = {
      status: 'PENDING',
      event_id: `exam-speaking-srs:${attemptId}`,
      user_id: userId,
      source_type: 'EXAM' as const,
      entries,
    };

    await this.attemptModel.updateOne(
      { _id: attemptId },
      { $set: { speaking_srs_sync: payload } },
    );

    try {
      const result = await this.discoveryClientService.callService<{
        accepted: boolean;
        event_id: string;
      }>('practice', '/practice/speaking/internal/srs/ingest', {
        method: 'POST',
        body: payload,
        timeout: 15000,
      });
      if (result?.accepted && result.event_id === payload.event_id) {
        await this.attemptModel.updateOne(
          {
            _id: attemptId,
            'speaking_srs_sync.event_id': payload.event_id,
            'speaking_srs_sync.status': 'PENDING',
          },
          {
            $set: {
              'speaking_srs_sync.status': 'COMPLETE',
              'speaking_srs_sync.completed_at': new Date(),
            },
          },
        );
      }
    } catch {}
  }

  async syncPendingExamMistakes() {
    const pending = await this.attemptModel
      .find({ 'mistake_sync.status': 'PENDING' })
      .select('+mistake_sync')
      .sort({ submitted_at: 1 })
      .limit(20)
      .lean();
    for (const row of pending) {
      const payload = row.mistake_sync;
      if (!payload?.event_id) continue;
      try {
        const result = await this.discoveryClientService.callService<{ accepted: boolean; event_id: string }>(
          'practice',
          '/practice/internal/exam-mistakes/sync',
          { method: 'POST', body: payload, timeout: 15000 },
        );
        if (result?.accepted && result.event_id === payload.event_id) {
          await this.attemptModel.updateOne(
            { _id: row._id, 'mistake_sync.event_id': payload.event_id, 'mistake_sync.status': 'PENDING' },
            { $set: { 'mistake_sync.status': 'COMPLETE', 'mistake_sync.completed_at': new Date() } },
          );
        }
      } catch {}
    }

    const pendingWritingSrs = await this.attemptModel
      .find({ 'writing_srs_sync.status': 'PENDING' })
      .select('+writing_srs_sync')
      .sort({ submitted_at: 1 })
      .limit(20)
      .lean();
    for (const row of pendingWritingSrs) {
      const payload = (row as any).writing_srs_sync;
      if (!payload?.event_id) continue;
      try {
        const result = await this.discoveryClientService.callService<{
          accepted: boolean;
          event_id: string;
        }>('practice', '/practice/writing/srs/internal/ingest', {
          method: 'POST',
          body: payload,
          timeout: 15000,
        });
        if (result?.accepted && result.event_id === payload.event_id) {
          await this.attemptModel.updateOne(
            {
              _id: row._id,
              'writing_srs_sync.event_id': payload.event_id,
              'writing_srs_sync.status': 'PENDING',
            },
            {
              $set: {
                'writing_srs_sync.status': 'COMPLETE',
                'writing_srs_sync.completed_at': new Date(),
              },
            },
          );
        }
      } catch {}
    }

    const pendingSpeakingSrs = await this.attemptModel
      .find({ 'speaking_srs_sync.status': 'PENDING' })
      .select('+speaking_srs_sync')
      .sort({ submitted_at: 1 })
      .limit(20)
      .lean();
    for (const row of pendingSpeakingSrs) {
      const payload = (row as any).speaking_srs_sync;
      if (!payload?.event_id) continue;
      try {
        const result = await this.discoveryClientService.callService<{
          accepted: boolean;
          event_id: string;
        }>('practice', '/practice/speaking/internal/srs/ingest', {
          method: 'POST',
          body: payload,
          timeout: 15000,
        });
        if (result?.accepted && result.event_id === payload.event_id) {
          await this.attemptModel.updateOne(
            {
              _id: row._id,
              'speaking_srs_sync.event_id': payload.event_id,
              'speaking_srs_sync.status': 'PENDING',
            },
            {
              $set: {
                'speaking_srs_sync.status': 'COMPLETE',
                'speaking_srs_sync.completed_at': new Date(),
              },
            },
          );
        }
      } catch {}
    }
  }
}
