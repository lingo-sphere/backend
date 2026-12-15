// Service điều phối chính các nghiệp vụ đề thi, ngân hàng câu hỏi, lượt thi và hồ sơ năng lực học viên.

import { Injectable } from '@nestjs/common';
import { CreateToeicExamDto } from '@apps/exam-service/src/dto/exam/create-toeic-exam.dto';
import { UpdateToeicExamDto } from '@apps/exam-service/src/dto/exam/update-toeic-exam.dto';
import { AddQuestionsToExamDto } from '@apps/exam-service/src/dto/exam/add-questions-to-exam.dto';
import { StartExamAttemptDto } from '@apps/exam-service/src/dto/attempt/start-exam-attempt.dto';
import { SubmitExamAttemptDto } from '@apps/exam-service/src/dto/attempt/submit-exam-attempt.dto';
import { SyncExamAnswersDto } from '@apps/exam-service/src/dto/attempt/sync-exam-answers.dto';
import { UpdateAttemptScoreDto } from '@apps/exam-service/src/dto/attempt/update-attempt-score.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/part/create-toeic-part.dto';
import { CreateToeicPassageDto } from '@apps/exam-service/src/dto/passage/create-toeic-passage.dto';
import { CreateToeicQuestionDto } from '@apps/exam-service/src/dto/question/create-toeic-question.dto';
import { ExamService } from '@apps/exam-service/src/services/exam.service';
import { ExamContentService } from '@apps/exam-service/src/services/exam-content.service';
import { ExamAttemptService } from '@apps/exam-service/src/services/exam-attempt.service';
import { ExamProfileService } from '@apps/exam-service/src/services/exam-profile.service';
import { ExamAnalyticsService } from '@apps/exam-service/src/services/exam-analytics.service';

@Injectable()
export class ExamServiceService {
  constructor(
    private readonly examService: ExamService,
    private readonly examContentService: ExamContentService,
    private readonly examAttemptService: ExamAttemptService,
    private readonly examProfileService: ExamProfileService,
    private readonly examAnalyticsService: ExamAnalyticsService,
  ) {}

  async createExam(dto: CreateToeicExamDto) {
    return this.examService.createExam(dto);
  }

  async getAllExams(
    category?: string,
    examType?: string,
    releaseYear?: number,
    isOfficial?: boolean,
    isSystemPlacement?: boolean,
    skillsEnabled?: string,
    isPublished?: string,
  ) {
    return this.examService.getAllExams(category, examType, releaseYear, isOfficial, isSystemPlacement, skillsEnabled, isPublished);
  }

  async getExamById(id: string) {
    return this.examService.getExamById(id);
  }

  async getExamLockStatus(id: string) {
    return this.examService.getExamLockStatus(id);
  }

  async acquireEditLock(
    id: string,
    editor: { editor_id: string; editor_name?: string; editor_email?: string },
  ) {
    return this.examService.acquireEditLock(id, editor);
  }

  async releaseEditLock(id: string, editorId?: string) {
    return this.examService.releaseEditLock(id, editorId);
  }

  async updateExam(id: string, dto: UpdateToeicExamDto, editorId?: string) {
    return this.examService.updateExam(id, dto, editorId);
  }

  async deleteExam(id: string, editorId?: string) {
    return this.examService.deleteExam(id, editorId);
  }

  async getExamStructure(examId: string) {
    return this.examService.getExamStructure(examId);
  }

  async createPart(dto: CreateToeicPartDto) {
    return this.examContentService.createPart(dto);
  }

  async getAllParts() {
    return this.examContentService.getAllParts();
  }

  async createPassage(dto: CreateToeicPassageDto) {
    return this.examContentService.createPassage(dto);
  }

  async createQuestion(dto: CreateToeicQuestionDto) {
    return this.examContentService.createQuestion(dto);
  }

  async addQuestionsToExam(examId: string, dto: AddQuestionsToExamDto, editorId?: string) {
    return this.examContentService.addQuestionsToExam(examId, dto, editorId);
  }

  async startExamAttempt(examId: string, userId: string, dto?: StartExamAttemptDto) {
    return this.examAttemptService.startExamAttempt(examId, userId, dto);
  }

  async submitExamAttempt(attemptId: string, userId: string, dto: SubmitExamAttemptDto) {
    return this.examAttemptService.submitExamAttempt(attemptId, userId, dto);
  }

  async syncExamAnswers(attemptId: string, userId: string, dto: SyncExamAnswersDto) {
    return this.examAttemptService.syncExamAnswers(attemptId, userId, dto);
  }

  async getActiveExamAttempt(examId: string, userId: string) {
    return this.examAttemptService.getActiveExamAttempt(examId, userId);
  }

  async getAttemptResult(attemptId: string, userId: string) {
    return this.examAttemptService.getAttemptResult(attemptId, userId);
  }

  async getMyLearningProfile(userId: string) {
    return this.examProfileService.getMyLearningProfile(userId);
  }

  async getUserExamHistory(userId: string) {
    return this.examProfileService.getUserExamHistory(userId);
  }

  async getAnalyticsOverview() {
    return this.examAnalyticsService.getAnalyticsOverview();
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
    return this.examAttemptService.getAdminPlacementAttempts(query);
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
    return this.examAttemptService.getAdminToeicAttempts(query);
  }

  async getAdminAttemptResult(attemptId: string) {
    return this.examAttemptService.getAdminAttemptResult(attemptId);
  }

  async getAdminUserAttempts(userId: string) {
    return this.examAttemptService.getAdminUserAttempts(userId);
  }

  async updateAdminAttemptScore(
    attemptId: string,
    dto: UpdateAttemptScoreDto,
    adminUser: { user_id?: string; email?: string; full_name?: string },
  ) {
    return this.examAttemptService.updateAdminAttemptScore(attemptId, dto, adminUser);
  }

  async resetUserData(userId: string) {
    return this.examAttemptService.resetUserData(userId);
  }
}
