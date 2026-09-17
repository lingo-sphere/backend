// Facade Service điều phối các dịch vụ luyện tập, ôn tập SRS, kỹ năng và nhật ký.

import { Injectable } from '@nestjs/common';
import { CreatePracticeSetDto } from '@apps/practice-service/src/dto/practice-set.dto';
import { CreatePracticeQuestionDto } from '@apps/practice-service/src/dto/practice-question.dto';
import { StartPracticeSessionDto, SubmitPracticeSessionDto } from '@apps/practice-service/src/dto/practice-session.dto';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '@apps/practice-service/src/dto/spaced-repetition.dto';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '@apps/practice-service/src/dto/listening-exercise.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '@apps/practice-service/src/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '@apps/practice-service/src/dto/writing-exercise.dto';
import { SubmitDailyJournalDto } from '@apps/practice-service/src/dto/daily-journal.dto';
import { PracticeSetService } from '@apps/practice-service/src/services/practice-set.service';
import { SrsService } from '@apps/practice-service/src/services/srs.service';
import { ListeningPracticeService } from '@apps/practice-service/src/services/listening-practice.service';
import { SpeakingPracticeService } from '@apps/practice-service/src/services/speaking-practice.service';
import { WritingPracticeService } from '@apps/practice-service/src/services/writing-practice.service';
import { DailyJournalService } from '@apps/practice-service/src/services/daily-journal.service';
import { MistakeService } from '@apps/practice-service/src/services/mistake.service';
import { RecordMistakeItemDto } from '@apps/practice-service/src/dto/mistake/record-mistake.dto';
import { QueryMistakesDto } from '@apps/practice-service/src/dto/mistake/query-mistakes.dto';
import { ReviewMistakeDto } from '@apps/practice-service/src/dto/mistake/review-mistake.dto';

@Injectable()
export class PracticeServiceService {
  constructor(
    private readonly practiceSetService: PracticeSetService,
    private readonly srsService: SrsService,
    private readonly listeningService: ListeningPracticeService,
    private readonly speakingService: SpeakingPracticeService,
    private readonly writingService: WritingPracticeService,
    private readonly journalService: DailyJournalService,
    private readonly mistakeService: MistakeService,
  ) {}

  getHello(): string {
    return 'Practice Service Running!';
  }

  async createPracticeSet(dto: CreatePracticeSetDto, creatorId?: string) {
    return this.practiceSetService.createPracticeSet(dto, creatorId);
  }

  async getAllPracticeSets(domain?: string, cefrLevel?: string) {
    return this.practiceSetService.getAllPracticeSets(domain, cefrLevel);
  }

  async getPracticeSetById(id: string) {
    return this.practiceSetService.getPracticeSetById(id);
  }

  async createPracticeQuestion(dto: CreatePracticeQuestionDto, creatorId?: string) {
    return this.practiceSetService.createPracticeQuestion(dto, creatorId);
  }

  async getQuestionsBySetId(setId: string) {
    return this.practiceSetService.getQuestionsBySetId(setId);
  }

  async startPracticeSession(userId: string, dto: StartPracticeSessionDto) {
    return this.practiceSetService.startPracticeSession(userId, dto);
  }

  async submitPracticeSession(userId: string, sessionId: string, dto: SubmitPracticeSessionDto) {
    return this.practiceSetService.submitPracticeSession(userId, sessionId, dto);
  }

  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    return this.srsService.createSrsItem(userId, dto);
  }

  async getDueSrsItems(userId: string, contentType?: string) {
    return this.srsService.getDueSrsItems(userId, contentType);
  }

  async submitSrsReview(userId: string, dto: SubmitSrsReviewDto) {
    return this.srsService.submitSrsReview(userId, dto);
  }

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    return this.listeningService.createListeningExercise(dto, creatorId);
  }

  async getAllListeningExercises(toeicPart?: number, difficulty?: string) {
    return this.listeningService.getAllListeningExercises(toeicPart, difficulty);
  }

  async getListeningExerciseById(id: string) {
    return this.listeningService.getListeningExerciseById(id);
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    return this.listeningService.createTranscriptSegment(dto);
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    return this.listeningService.submitListeningDictation(userId, dto);
  }

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    return this.speakingService.createSpeakingExercise(dto, creatorId);
  }

  async getAllSpeakingExercises(exerciseType?: string) {
    return this.speakingService.getAllSpeakingExercises(exerciseType);
  }

  async getSpeakingExerciseById(id: string) {
    return this.speakingService.getSpeakingExerciseById(id);
  }

  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto) {
    return this.speakingService.submitSpeakingAttempt(userId, dto);
  }

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    return this.writingService.createWritingExercise(dto, creatorId);
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string) {
    return this.writingService.getAllWritingExercises(writingLevel, exerciseType);
  }

  async getWritingExerciseById(id: string) {
    return this.writingService.getWritingExerciseById(id);
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    return this.writingService.submitWritingSubmission(userId, dto);
  }

  async getDailyJournalPrompt() {
    return this.journalService.getDailyJournalPrompt();
  }

  async submitDailyJournal(userId: string, dto: SubmitDailyJournalDto) {
    return this.journalService.submitDailyJournal(userId, dto);
  }

  async getDailyJournalHistory(userId: string, limit: number = 30) {
    return this.journalService.getDailyJournalHistory(userId, limit);
  }

  async getUserPracticeProfile(userId: string) {
    return this.journalService.getUserPracticeProfile(userId);
  }

  async recordBatchMistakes(userId: string, mistakes: RecordMistakeItemDto[]) {
    return this.mistakeService.recordBatchMistakes(userId, mistakes);
  }

  async getMyMistakes(userId: string, query: QueryMistakesDto) {
    return this.mistakeService.getMyMistakes(userId, query);
  }

  async getDueMistakes(userId: string) {
    return this.mistakeService.getDueMistakes(userId);
  }

  async reviewMistake(userId: string, mistakeId: string, dto: ReviewMistakeDto) {
    return this.mistakeService.reviewMistake(userId, mistakeId, dto);
  }

  async getTopicDrillQuestions(userId: string, tag: string, limit?: number) {
    return this.mistakeService.getTopicDrillQuestions(userId, tag, limit);
  }
}
