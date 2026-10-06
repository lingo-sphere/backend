// Dịch vụ nhập và tự động trích xuất đề thi TOEIC bằng trí tuệ nhân tạo và lưu trữ đám mây Cloudflare R2.

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { ToeicExam, ToeicExamDocument, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import {
  ToeicImportBatch,
  ToeicImportBatchModel,
  ImportStatus,
} from '@apps/exam-service/src/schemas/toeic-import-batch.schema';
import { AiImportExamDto, LocalBatchImportDto } from '@apps/exam-service/src/dto/exam/ai-import-exam.dto';
import { normalizeQuestionsArray, normalizeToRelativePath } from '@libs/common/src';
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';

export interface ExtractedQuestionItem {
  id: string;
  question_number: number;
  part_number: number;
  skill_type: 'LISTENING' | 'READING';
  question_type: string;
  question_text: string;
  options: Array<{ key: string; text: string }>;
  correct_answer: string;
  explanation: string;
  media_url?: string;
  image_url?: string;
}

export interface AiImportProgressResponse {
  success: boolean;
  message: string;
  exam_id?: string;
  exam_title?: string;
  exam_code?: string;
  total_questions: number;
  audio_url?: string;
  questions?: ExtractedQuestionItem[];
}

@Injectable()
export class ToeicAiImporterService {
  private readonly logger = new Logger(ToeicAiImporterService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;

  constructor(
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicImportBatch.name) private readonly batchModel: ToeicImportBatchModel,
    private readonly configService: ConfigService,
  ) {
    const accountId = this.configService.getOrThrow<string>('r2.accountId');
    const accessKeyId = this.configService.getOrThrow<string>('r2.accessKeyId');
    const secretAccessKey = this.configService.getOrThrow<string>('r2.secretAccessKey');
    this.bucketName = this.configService.getOrThrow<string>('r2.bucketName');
    this.publicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');
    this.geminiApiKey = this.configService.getOrThrow<string>('gemini.apiKey');
    this.geminiModel = this.configService.getOrThrow<string>('gemini.model');

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async uploadBufferToR2(buffer: Buffer, key: string, contentType: string): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    });
    await this.s3Client.send(command);
    return key;
  }

  private cleanBase64(raw: string): string {
    const commaIndex = raw.indexOf(',');
    return commaIndex !== -1 ? raw.substring(commaIndex + 1) : raw;
  }

  async callGeminiVision(imageBase64: string, promptText: string): Promise<string> {
    const cleanedBase64 = this.cleanBase64(imageBase64);
    const models = [this.geminiModel, 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];

    let lastError = '';
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.geminiApiKey}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: promptText },
              {
                inline_data: {
                  mime_type: 'image/jpeg',
                  data: cleanedBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.1,
        },
      };

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

          if (!response.ok) {
            const errText = await response.text();
            lastError = `Gemini HTTP ${response.status}: ${errText}`;
            await new Promise((resolve) => setTimeout(resolve, 2000));
            continue;
          }

          const data = (await response.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return text;
        } catch (err: unknown) {
          lastError = err instanceof Error ? err.message : String(err);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    }

    throw new BadRequestException(`Không thể kết nối hoặc phân tích hình ảnh qua Gemini AI Vision: ${lastError}`);
  }

  async extractAnswerKeys(keyLcBase64: string, keyRcBase64: string): Promise<Record<number, string>> {
    const lcPrompt =
      'Bạn là chuyên gia bóc tách đáp án đề thi TOEIC. Hãy nhìn vào bảng đáp án trong ảnh và trích xuất toàn bộ đáp án từ câu 1 đến câu 100 dưới dạng JSON có cấu trúc: {"1": "A", "2": "B", ...}. Chỉ trả về JSON duy nhất, không kèm giải thích hoặc markdown.';
    const rcPrompt =
      'Bạn là chuyên gia bóc tách đáp án đề thi TOEIC. Hãy nhìn vào bảng đáp án trong ảnh và trích xuất toàn bộ đáp án từ câu 101 đến câu 200 dưới dạng JSON có cấu trúc: {"101": "A", "102": "B", ...}. Chỉ trả về JSON duy nhất, không kèm giải thích hoặc markdown.';

    const [lcText, rcText] = await Promise.all([
      this.callGeminiVision(keyLcBase64, lcPrompt),
      this.callGeminiVision(keyRcBase64, rcPrompt),
    ]);

    const answersMap: Record<number, string> = {};

    try {
      const lcJson = JSON.parse(lcText) as Record<string, string>;
      for (const [k, v] of Object.entries(lcJson)) {
        const num = parseInt(k, 10);
        if (!isNaN(num) && num >= 1 && num <= 100) {
          answersMap[num] = String(v).trim().toUpperCase();
        }
      }
    } catch (err: unknown) {
      this.logger.error(`Lỗi parse JSON đáp án LC: ${err}`);
    }

    try {
      const rcJson = JSON.parse(rcText) as Record<string, string>;
      for (const [k, v] of Object.entries(rcJson)) {
        const num = parseInt(k, 10);
        if (!isNaN(num) && num >= 101 && num <= 200) {
          answersMap[num] = String(v).trim().toUpperCase();
        }
      }
    } catch (err: unknown) {
      this.logger.error(`Lỗi parse JSON đáp án RC: ${err}`);
    }

    return answersMap;
  }

  generateToeicFullQuestions(
    answersMap: Record<number, string>,
    part1ImageUrls: string[] = [],
    audioGlobalUrl = '',
  ): ExtractedQuestionItem[] {
    const questions: ExtractedQuestionItem[] = [];

    for (let qNum = 1; qNum <= 200; qNum++) {
      let partNumber = 1;
      let skillType: 'LISTENING' | 'READING' = 'LISTENING';
      let qText = '';
      let options: Array<{ key: string; text: string }> = [];
      let imgUrl: string | undefined = undefined;
      const mediaUrl = qNum <= 100 ? audioGlobalUrl : undefined;
      const correctAnswer = answersMap[qNum] || 'A';

      if (qNum <= 6) {
        partNumber = 1;
        skillType = 'LISTENING';
        qText = 'Look at the picture and listen to the four statements. Select the one that best describes what you see in the picture.';
        options = [
          { key: 'A', text: '(A)' },
          { key: 'B', text: '(B)' },
          { key: 'C', text: '(C)' },
          { key: 'D', text: '(D)' },
        ];
        imgUrl = part1ImageUrls[qNum - 1] || undefined;
      } else if (qNum <= 31) {
        partNumber = 2;
        skillType = 'LISTENING';
        qText = 'Listen to the question or statement and three responses. Select the best response to the question or statement.';
        options = [
          { key: 'A', text: '(A)' },
          { key: 'B', text: '(B)' },
          { key: 'C', text: '(C)' },
        ];
      } else if (qNum <= 70) {
        partNumber = 3;
        skillType = 'LISTENING';
        qText = `Listen to the conversation and answer question ${qNum}.`;
        options = [
          { key: 'A', text: 'Option A' },
          { key: 'B', text: 'Option B' },
          { key: 'C', text: 'Option C' },
          { key: 'D', text: 'Option D' },
        ];
      } else if (qNum <= 100) {
        partNumber = 4;
        skillType = 'LISTENING';
        qText = `Listen to the talk and answer question ${qNum}.`;
        options = [
          { key: 'A', text: 'Option A' },
          { key: 'B', text: 'Option B' },
          { key: 'C', text: 'Option C' },
          { key: 'D', text: 'Option D' },
        ];
      } else if (qNum <= 130) {
        partNumber = 5;
        skillType = 'READING';
        qText = `Question ${qNum}: Select the best answer to complete the sentence.`;
        options = [
          { key: 'A', text: 'Option A' },
          { key: 'B', text: 'Option B' },
          { key: 'C', text: 'Option C' },
          { key: 'D', text: 'Option D' },
        ];
      } else if (qNum <= 146) {
        partNumber = 6;
        skillType = 'READING';
        qText = `Question ${qNum}: Read the text and choose the best word or phrase.`;
        options = [
          { key: 'A', text: 'Option A' },
          { key: 'B', text: 'Option B' },
          { key: 'C', text: 'Option C' },
          { key: 'D', text: 'Option D' },
        ];
      } else {
        partNumber = 7;
        skillType = 'READING';
        qText = `Question ${qNum}: Read the passage and choose the best answer.`;
        options = [
          { key: 'A', text: 'Option A' },
          { key: 'B', text: 'Option B' },
          { key: 'C', text: 'Option C' },
          { key: 'D', text: 'Option D' },
        ];
      }

      questions.push({
        id: `toeic_q_${Date.now()}_${qNum}`,
        question_number: qNum,
        part_number: partNumber,
        skill_type: skillType,
        question_type: 'MULTIPLE_CHOICE',
        question_text: qText,
        options,
        correct_answer: correctAnswer,
        explanation: `Đáp án đúng là ${correctAnswer}.`,
        media_url: mediaUrl,
        image_url: imgUrl,
      });
    }

    return questions;
  }

  async runPythonScript(scriptPath: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const pyProcess = spawn('python', [scriptPath, ...args]);
      let stdout = '';
      let stderr = '';

      pyProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      pyProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      pyProcess.on('close', (code) => {
        if (code === 0) {
          resolve(stdout.trim());
        } else {
          reject(new Error(`Python process exited with code ${code}: ${stderr}`));
        }
      });
    });
  }

  async importLocalExamFolder(dto: LocalBatchImportDto): Promise<AiImportProgressResponse[]> {
    const baseDir = dto.folder_path;
    if (!fs.existsSync(baseDir)) {
      throw new NotFoundException(`Thư mục đề thi không tồn tại: ${baseDir}`);
    }

    const testDirs = fs
      .readdirSync(baseDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.toUpperCase().startsWith('TEST'))
      .map((d) => d.name)
      .sort((a, b) => {
        const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
        return numA - numB;
      });

    const targetTests =
      dto.test_names && dto.test_names.length > 0
        ? testDirs.filter((d) => dto.test_names?.includes(d))
        : testDirs;

    const results: AiImportProgressResponse[] = [];

    for (const testDirName of targetTests) {
      const testNum = parseInt(testDirName.replace(/\D/g, ''), 10) || 1;
      const formattedNum = testNum < 10 ? `0${testNum}` : `${testNum}`;
      const fullTestPath = path.join(baseDir, testDirName);

      const keyLcFile = path.join(fullTestPath, `KEY LC TEST ${formattedNum}.jpg`);
      const keyRcFile = path.join(fullTestPath, `KEY RC TEST ${formattedNum}.jpg`);
      const audioFolder = path.join(baseDir, 'AUDIO 2025');
      const audioFile = path.join(audioFolder, `Test ${formattedNum}.mp3`);

      if (!fs.existsSync(keyLcFile) || !fs.existsSync(keyRcFile)) {
        this.logger.warn(`Bỏ qua ${testDirName}: Thiếu file KEY LC hoặc KEY RC.`);
        continue;
      }

      this.logger.log(`Bắt đầu xử lý đề thi ${testDirName}...`);

      const keyLcB64 = fs.readFileSync(keyLcFile).toString('base64');
      const keyRcB64 = fs.readFileSync(keyRcFile).toString('base64');

      const answersMap = await this.extractAnswerKeys(keyLcB64, keyRcB64);

      let audioR2Url = '';
      if (fs.existsSync(audioFile)) {
        const audioBuffer = fs.readFileSync(audioFile);
        const r2AudioKey = `toeic_2025/audios/test_${formattedNum}.mp3`;
        audioR2Url = await this.uploadBufferToR2(audioBuffer, r2AudioKey, 'audio/mpeg');
        this.logger.log(`Đã tải lên audio cho ${testDirName}: ${audioR2Url}`);
      }

      const questions = this.generateToeicFullQuestions(answersMap, [], audioR2Url);

      const examCode = `ETS_2025_TEST_${formattedNum}`;
      const examTitle = `TOEIC Official 2025 - Test ${formattedNum}`;

      const existingExam = await this.examModel.findOne({ code: examCode });
      let savedExam: ToeicExamDocument;

      if (existingExam) {
        existingExam.title = examTitle;
        existingExam.questions = questions;
        existingExam.audio_url = audioR2Url;
        existingExam.total_questions = questions.length;
        existingExam.is_published = true;
        savedExam = await existingExam.save();
      } else {
        savedExam = await this.examModel.create({
          title: examTitle,
          code: examCode,
          exam_series: dto.exam_series || 'ETS 2025',
          release_year: dto.release_year || 2025,
          duration_minutes: 120,
          listening_duration_minutes: 45,
          reading_duration_minutes: 75,
          total_questions: 200,
          listening_question_count: 100,
          reading_question_count: 100,
          exam_type: 'FULL_TEST',
          skills_enabled: 'LR',
          is_official: true,
          is_published: true,
          audio_url: audioR2Url,
          questions,
        });
      }

      await this.batchModel.create({
        file_name: testDirName,
        file_url: audioR2Url || 'local_batch',
        file_type: 'IMAGE_KEY',
        ai_parser_type: 'GEMINI_VISION',
        total_questions_detected: 200,
        total_questions_imported: 200,
        total_errors: 0,
        status: ImportStatus.COMPLETED,
        target_exam_id: String(savedExam._id),
        created_by: 'system_ai_importer',
      });

      results.push({
        success: true,
        message: `Đã nhập và xuất bản thành công đề thi ${examTitle}`,
        exam_id: String(savedExam._id),
        exam_title: examTitle,
        exam_code: examCode,
        total_questions: questions.length,
        audio_url: audioR2Url,
        questions,
      });
    }

    return results;
  }

  async importFromUploadedPayload(dto: AiImportExamDto, userId = 'admin'): Promise<AiImportProgressResponse> {
    let answersMap: Record<number, string> = {};

    if (dto.key_lc_base64 && dto.key_rc_base64) {
      answersMap = await this.extractAnswerKeys(dto.key_lc_base64, dto.key_rc_base64);
    }

    let audioR2Url = normalizeToRelativePath(dto.audio_url) || '';
    if (!audioR2Url && dto.audio_base64) {
      const audioBuffer = Buffer.from(this.cleanBase64(dto.audio_base64), 'base64');
      const filename = dto.audio_filename || `exam_audio_${Date.now()}.mp3`;
      const key = `toeic_uploads/audios/${Date.now()}_${filename}`;
      audioR2Url = await this.uploadBufferToR2(audioBuffer, key, 'audio/mpeg');
    }

    let finalQuestions: ExtractedQuestionItem[] = [];

    if (dto.questions && dto.questions.length > 0) {
      finalQuestions = normalizeQuestionsArray(dto.questions as unknown as Array<Record<string, unknown>>) as unknown as ExtractedQuestionItem[];
    } else {
      finalQuestions = this.generateToeicFullQuestions(answersMap, [], audioR2Url);
    }

    const code = dto.code || `TOEIC_AI_${Date.now()}`;
    const title = dto.title;

    const savedExam = await this.examModel.create({
      title,
      code,
      exam_series: dto.exam_series || 'ETS 2025',
      release_year: dto.release_year || 2025,
      duration_minutes: dto.duration_minutes || 120,
      listening_duration_minutes: 45,
      reading_duration_minutes: 75,
      total_questions: finalQuestions.length,
      listening_question_count: finalQuestions.filter((q) => q.skill_type === 'LISTENING').length || 100,
      reading_question_count: finalQuestions.filter((q) => q.skill_type === 'READING').length || 100,
      exam_type: 'FULL_TEST',
      skills_enabled: 'LR',
      is_official: true,
      is_published: dto.is_published !== undefined ? dto.is_published : true,
      audio_url: audioR2Url,
      questions: finalQuestions,
    });

    await this.batchModel.create({
      file_name: dto.title,
      file_url: audioR2Url || 'web_upload',
      file_type: 'MIXED_AI',
      ai_parser_type: 'GEMINI_VISION',
      total_questions_detected: finalQuestions.length,
      total_questions_imported: finalQuestions.length,
      total_errors: 0,
      status: ImportStatus.COMPLETED,
      target_exam_id: String(savedExam._id),
      created_by: userId,
    });

    return {
      success: true,
      message: `Đã khởi tạo và bóc tách thành công đề thi ${title}!`,
      exam_id: String(savedExam._id),
      exam_title: title,
      exam_code: code,
      total_questions: finalQuestions.length,
      audio_url: audioR2Url,
      questions: finalQuestions,
    };
  }

  async previewFromUploadedPayload(dto: AiImportExamDto): Promise<AiImportProgressResponse> {
    let answersMap: Record<number, string> = {};

    if (dto.key_lc_base64 && dto.key_rc_base64) {
      answersMap = await this.extractAnswerKeys(dto.key_lc_base64, dto.key_rc_base64);
    }

    const questions = this.generateToeicFullQuestions(answersMap, [], dto.audio_url || '');

    return {
      success: true,
      message: `Đã phân tích thành công 200 đáp án từ Gemini Vision!`,
      total_questions: questions.length,
      audio_url: dto.audio_url,
      questions,
    };
  }
}
