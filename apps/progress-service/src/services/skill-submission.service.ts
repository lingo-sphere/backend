// Service quản lý nộp bài và chấm điểm kỹ năng Speaking và Writing bao gồm Whisper STT và AI chấm luận.

import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { normalizeToRelativePath, OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { UserSkillSubmission, UserSkillSubmissionModel, SkillSubmissionType, SubmissionStatus } from '@apps/progress-service/src/schemas/user-skill-submission.schema';
import { SubmitSpeakingDto, SubmitWritingDto, TeacherReviewSubmissionDto } from '@apps/progress-service/src/dto/skill-submission.dto';

@Injectable()
export class SkillSubmissionService {
  constructor(
    @InjectModel(UserSkillSubmission.name) private readonly skillSubmissionModel: UserSkillSubmissionModel,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  private isVietnameseContent(text: string): boolean {
    if (!text) return false;
    const vietnameseDiacriticsRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/i;
    if (vietnameseDiacriticsRegex.test(text)) return true;

    const commonViWords = new Set([
      'toi', 'la', 'cua', 'nhung', 'cac', 'khong', 'duoc', 'voi', 'nguoi', 'trong',
      'cho', 'nay', 'mot', 'da', 'co', 'va', 've', 'khi', 'thi', 'se', 'den',
      'tren', 'tai', 'nhu', 'rat', 'nhieu', 'minh', 'ban', 'chung', 'em', 'anh'
    ]);
    const words = text.toLowerCase().split(/[\s,.;:!?\-()]+/);
    let viWordCount = 0;
    for (const w of words) {
      if (commonViWords.has(w)) viWordCount++;
    }
    return words.length > 4 && (viWordCount / words.length) >= 0.25;
  }

  async submitSpeakingSubmission(userId: string, courseId: string, dto: SubmitSpeakingDto) {
    const { audio_url, module_id, test_type, prompt, user_name, user_email } = dto;
    let whisperTranscript = '';

    let audioBuffer: Buffer | null = null;
    if (audio_url && typeof audio_url === 'string') {
      if (audio_url.startsWith('data:audio/')) {
        const base64Data = audio_url.split(';base64,').pop();
        if (base64Data) {
          audioBuffer = Buffer.from(base64Data, 'base64');
        }
      } else {
        let fetchUrl = audio_url;
        if (fetchUrl.startsWith('/')) {
          const gatewayBase = this.configService.getOrThrow<string>('gatewayUrl').replace(/\/+$/, '');
          fetchUrl = `${gatewayBase}${fetchUrl}`;
        }

        if (fetchUrl.startsWith('http')) {
          try {
            const audioRes = await firstValueFrom(
              this.httpService.get(fetchUrl, { responseType: 'arraybuffer', timeout: 8000 })
            );
            if (audioRes?.data && audioRes.data.byteLength > 500) {
              audioBuffer = Buffer.from(audioRes.data);
            }
          } catch {
            audioBuffer = null;
          }
        }
      }
    }

    if (!audioBuffer || audioBuffer.length < 500) {
      throw new BadRequestException('Không tìm thấy tệp ghi âm giọng nói hợp lệ. Vui lòng kiểm tra lại mic hoặc thử lại sau ít phút.');
    }

    const whisperRawUrl = this.configService.getOrThrow<string>('whisper.url');
    const whisperEndpoint = whisperRawUrl.endsWith('/inference') ? whisperRawUrl : `${whisperRawUrl.replace(/\/+$/, '')}/inference`;

    if (!whisperRawUrl) {
      throw new ServiceUnavailableException('Dịch vụ nhận diện giọng nói AI hiện chưa sẵn sàng. Vui lòng kiểm tra lại mic hoặc thử lại sau ít phút.');
    }

    try {
      const formData = new FormData();
      const audioBlob = new Blob([new Uint8Array(audioBuffer)], { type: 'audio/wav' });
      formData.append('file', audioBlob, 'speaking_input.wav');
      formData.append('temperature', '0.0');
      formData.append('response_format', 'json');

      const whisperResponse = await firstValueFrom(
        this.httpService.post(whisperEndpoint, formData, {
          timeout: 20000,
        })
      );
      if (whisperResponse?.data?.text) {
        whisperTranscript = String(whisperResponse.data.text).trim();
      }
    } catch {
      throw new ServiceUnavailableException('Dịch vụ nhận diện giọng nói AI hiện chưa sẵn sàng. Vui lòng kiểm tra lại mic hoặc thử lại sau ít phút.');
    }

    const words = whisperTranscript.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    let overallAiScore = 0;
    let pronunciationScore = 0;
    let fluencyScore = 0;
    let grammarScore = 0;
    let vocabularyScore = 0;
    let detailedComment = '';
    let improvementTips: string[] = [];

    if (!whisperTranscript || wordCount === 0 || whisperTranscript.toLowerCase().includes('[blank_audio]') || whisperTranscript.toLowerCase().includes('[silence]')) {
      whisperTranscript = '[Không phát hiện giọng nói / Silent Audio]';
      overallAiScore = 0;
      pronunciationScore = 0;
      fluencyScore = 0;
      grammarScore = 0;
      vocabularyScore = 0;
      detailedComment = 'Không phát hiện thấy giọng nói tiếng Anh trong tệp ghi âm hoặc âm lượng micro quá nhỏ / bị tắt tiếng. Vui lòng kiểm tra lại micro và thu âm lại bài nói bằng Tiếng Anh rõ ràng.';
      improvementTips = [
        'Đảm bảo micro đang hoạt động và quyền truy cập micro đã được cấp cho trình duyệt.',
        'Nói to, rõ ràng và trả lời đầy đủ theo yêu cầu của đề bài.',
      ];
    } else if (this.isVietnameseContent(whisperTranscript)) {
      overallAiScore = 0;
      pronunciationScore = 0;
      fluencyScore = 0;
      grammarScore = 0;
      vocabularyScore = 0;
      detailedComment = `Bài nói KHÔNG HỢP LỆ: Hệ thống phát hiện bài nói bằng Tiếng Việt ("${whisperTranscript}"). Đề bài yêu cầu bạn phải luyện nói hoàn toàn bằng Tiếng Anh (English) để AI chấm điểm phát âm.`;
      improvementTips = [
        'Vui lòng trả lời câu hỏi hoàn toàn bằng Tiếng Anh.',
        'Luyện tập phát âm chuẩn các từ khóa trước khi bấm thu âm.',
      ];
    } else {
      let aiEvaluated = false;
      try {
        interface AiSpeakingEvalResponse {
          output_data: {
            overall_score: number;
            criteria_scores?: {
              pronunciation?: number;
              task_achievement?: number;
              fluency?: number;
              coherence_cohesion?: number;
              grammatical_accuracy?: number;
              lexical_resource?: number;
            };
            detailed_feedback?: string;
            weaknesses?: string[];
          };
        }

        const aiResponse = await this.discoveryClientService.callService<AiSpeakingEvalResponse>(
          'ai-service',
          `/ai/evaluations/evaluate/${userId}`,
          {
            method: 'POST',
            body: {
              source_service: 'progress-service',
              source_type: 'COURSE_SPEAKING',
              source_id: courseId,
              evaluation_type: 'SPEAKING',
              input_data: {
                task_prompt: prompt || 'Answer the speaking prompt in English',
                student_submission: whisperTranscript,
                audio_transcription: whisperTranscript,
              },
            },
            timeout: 15000,
          },
        );

        if (aiResponse) {
          const aiData = aiResponse.output_data;
          overallAiScore = aiData.overall_score;
          pronunciationScore = aiData.criteria_scores?.pronunciation || aiData.criteria_scores?.task_achievement || overallAiScore;
          fluencyScore = aiData.criteria_scores?.fluency || aiData.criteria_scores?.coherence_cohesion || overallAiScore;
          grammarScore = aiData.criteria_scores?.grammatical_accuracy || overallAiScore;
          vocabularyScore = aiData.criteria_scores?.lexical_resource || overallAiScore;
          detailedComment = aiData.detailed_feedback || `AI đã đánh giá bài nói "${whisperTranscript}".`;
          improvementTips = Array.isArray(aiData.weaknesses) && aiData.weaknesses.length > 0
            ? aiData.weaknesses
            : ['Chú ý phát âm rõ các âm đuôi và ngữ điệu tự nhiên hơn.'];
          aiEvaluated = true;
        }
      } catch {
        aiEvaluated = false;
      }

      if (!aiEvaluated) {
        throw new ServiceUnavailableException('Dịch vụ nhận diện giọng nói AI hiện chưa sẵn sàng. Vui lòng kiểm tra lại mic hoặc thử lại sau ít phút.');
      }
    }

    const submission = await this.skillSubmissionModel.create({
      user_id: userId,
      user_name: user_name || 'Học viên',
      user_email: user_email,
      course_id: courseId,
      module_id,
      test_type: test_type || 'POST_MINI',
      skill: SkillSubmissionType.SPEAKING,
      audio_url: normalizeToRelativePath(audio_url),
      whisper_transcript: whisperTranscript,
      ai_score: overallAiScore,
      ai_feedback: {
        pronunciation_score: pronunciationScore,
        fluency_score: fluencyScore,
        grammar_score: grammarScore,
        vocabulary_score: vocabularyScore,
        detailed_comment: detailedComment,
        improvement_tips: improvementTips,
      },
      is_teacher_reviewed: false,
      final_score: overallAiScore,
      status: SubmissionStatus.AI_GRADED,
      submitted_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'SPEAKING_SUBMITTED', {
      event: 'SPEAKING_SUBMITTED',
      user_id: userId,
      course_id: courseId,
      submission_id: submission._id,
      ai_score: overallAiScore,
      timestamp: new Date().toISOString(),
    });

    return submission;
  }

  async submitWritingSubmission(userId: string, courseId: string, dto: SubmitWritingDto) {
    const { essay_text, module_id, test_type, prompt, user_name, user_email } = dto;
    const cleanText = (essay_text || '').trim();
    const words = cleanText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    let overallAiScore = 0;
    let grammarScore = 0;
    let vocabularyScore = 0;
    let coherenceScore = 0;
    let detailedComment = '';
    let improvementTips: string[] = [];

    if (!cleanText || wordCount === 0) {
      overallAiScore = 0;
      detailedComment = 'Không có nội dung bài viết. Vui lòng nhập hoặc tải file bài luận bằng Tiếng Anh để được chấm điểm.';
      improvementTips = ['Hãy soạn thảo bài viết bằng Tiếng Anh trước khi bấm nộp bài.'];
    } else if (this.isVietnameseContent(cleanText)) {
      overallAiScore = 0;
      grammarScore = 0;
      vocabularyScore = 0;
      coherenceScore = 0;
      detailedComment = 'Bài viết KHÔNG HỢP LỆ: Hệ thống phát hiện bài viết được soạn thảo bằng Tiếng Việt. Đề bài yêu cầu bạn phải viết hoàn toàn bằng Tiếng Anh (English) để AI đánh giá ngữ pháp, từ vựng và bố cục luận.';
      improvementTips = [
        'Vui lòng dịch và viết lại bài hoàn toàn bằng Tiếng Anh.',
        'Đảm bảo sử dụng vốn từ vựng và các cấu trúc câu Tiếng Anh phù hợp với chủ đề.',
      ];
    } else if (wordCount < 15) {
      overallAiScore = 15;
      grammarScore = 15;
      vocabularyScore = 15;
      coherenceScore = 10;
      detailedComment = `Bài viết quá ngắn (chỉ có ${wordCount} từ). Độ dài chưa đạt yêu cầu tối thiểu (từ 50 đến 150 từ) để đánh giá đầy đủ kỹ năng viết luận.`;
      improvementTips = [
        'Bổ sung thêm luận điểm, câu mở đoạn và các ví dụ minh họa để phát triển bài viết.',
        'Mục tiêu đạt độ dài tối thiểu từ 80 - 150 từ.',
      ];
    } else {
      let aiEvaluated = false;
      try {
        interface AiWritingEvalResponse {
          output_data: {
            overall_score: number;
            criteria_scores?: {
              coherence_cohesion?: number;
              grammatical_accuracy?: number;
              lexical_resource?: number;
            };
            detailed_feedback?: string;
            weaknesses?: string[];
          };
        }

        const aiResponse = await this.discoveryClientService.callService<AiWritingEvalResponse>(
          'ai-service',
          `/ai/evaluations/evaluate/${userId}`,
          {
            method: 'POST',
            body: {
              source_service: 'progress-service',
              source_type: 'COURSE_WRITING',
              source_id: courseId,
              evaluation_type: 'WRITING',
              input_data: {
                task_prompt: prompt || 'Write an essay in English based on the prompt',
                student_submission: cleanText,
              },
            },
            timeout: 20000,
          },
        );

        if (aiResponse) {
          const aiData = aiResponse.output_data;
          overallAiScore = aiData.overall_score;
          coherenceScore = aiData.criteria_scores?.coherence_cohesion || overallAiScore;
          grammarScore = aiData.criteria_scores?.grammatical_accuracy || overallAiScore;
          vocabularyScore = aiData.criteria_scores?.lexical_resource || overallAiScore;
          detailedComment = aiData.detailed_feedback || `AI đã chấm điểm và phân tích bài viết (${wordCount} từ).`;
          improvementTips = Array.isArray(aiData.weaknesses) && aiData.weaknesses.length > 0
            ? aiData.weaknesses
            : ['Chú ý đa dạng cấu trúc ngữ pháp và sử dụng từ nối linh hoạt.'];
          aiEvaluated = true;
        }
      } catch {
        aiEvaluated = false;
      }

      if (!aiEvaluated) {
        throw new ServiceUnavailableException('Dịch vụ chấm điểm AI hiện chưa sẵn sàng. Vui lòng thử lại sau ít phút.');
      }
    }

    const submission = await this.skillSubmissionModel.create({
      user_id: userId,
      user_name: user_name || 'Học viên',
      user_email: user_email,
      course_id: courseId,
      module_id,
      test_type: test_type || 'POST_MINI',
      skill: SkillSubmissionType.WRITING,
      essay_text: cleanText,
      ai_score: overallAiScore,
      ai_feedback: {
        pronunciation_score: 0,
        fluency_score: coherenceScore,
        grammar_score: grammarScore,
        vocabulary_score: vocabularyScore,
        detailed_comment: detailedComment,
        improvement_tips: improvementTips,
      },
      is_teacher_reviewed: false,
      final_score: overallAiScore,
      status: SubmissionStatus.AI_GRADED,
      submitted_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'WRITING_SUBMITTED', {
      event: 'WRITING_SUBMITTED',
      user_id: userId,
      course_id: courseId,
      submission_id: submission._id,
      ai_score: overallAiScore,
      timestamp: new Date().toISOString(),
    });

    return submission;
  }

  async getCourseSubmissions(courseId: string, moduleId?: string, userId?: string) {
    const filter: Record<string, unknown> = { course_id: courseId };
    if (moduleId) filter.module_id = moduleId;
    if (userId) filter.user_id = userId;
    return this.skillSubmissionModel.find(filter).sort({ created_at: -1 }).exec();
  }

  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
  ) {
    const submission = await this.skillSubmissionModel.findById(submissionId);
    if (!submission) {
      throw new NotFoundException('Không tìm thấy bài nộp của học viên.');
    }

    submission.teacher_score = dto.teacher_score;
    submission.teacher_feedback = dto.teacher_feedback || 'Giáo viên đã duyệt bài và chuẩn hóa điểm số.';
    submission.teacher_id = teacherId;
    submission.teacher_name = teacherName;
    submission.is_teacher_reviewed = true;
    submission.final_score = dto.teacher_score;
    submission.status = SubmissionStatus.TEACHER_REVIEWED;
    await submission.save();

    await this.outboxService.createEvent('user_queue', 'TEACHER_REVIEWED_SUBMISSION', {
      event: 'TEACHER_REVIEWED_SUBMISSION',
      user_id: submission.user_id,
      course_id: submission.course_id,
      submission_id: submission._id,
      teacher_score: dto.teacher_score,
      teacher_feedback: submission.teacher_feedback,
      timestamp: new Date().toISOString(),
    });

    return submission;
  }
}
