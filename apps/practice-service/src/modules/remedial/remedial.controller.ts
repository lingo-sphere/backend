/**
 * @file remedial.controller.ts
 * =============================================================================
 * CONTROLLER - REMEDIAL PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Controller for remedial practice APIs.
 *
 * VIETNAMESE:
 *   Controller cho các API remedial practice.
 *
 * =============================================================================
 */

import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { RemedialService } from './services/remedial.service';
import { StartRemedialDto, StartRemedialByTargetDto } from './dto/start-remedial.dto';
import { SubmitRemedialAnswerDto } from './dto/submit-remedial-answer.dto';

@Controller('practice/remedial')
export class RemedialController {
  constructor(private readonly remedialService: RemedialService) {}

  /**
   * Start remedial session từ mistakes
   *
   * POST /practice/remedial/start
   */
  @Post('start')
  async startRemedialSession(
    @Query('userId') userId: string,
    @Body() dto: StartRemedialDto,
  ) {
    return this.remedialService.startRemedialFromMistakes(
      userId,
      dto.mistake_ids,
      dto.question_count,
      dto.source_type,
      dto.source_id,
      dto.source_title,
    );
  }

  /**
   * Start remedial session từ target (domain + exercise_type + grammar, etc.)
   *
   * POST /practice/remedial/start-by-target
   */
  @Post('start-by-target')
  async startRemedialByTarget(
    @Query('userId') userId: string,
    @Body() dto: StartRemedialByTargetDto,
  ) {
    return this.remedialService.startRemedialFromTarget(
      userId,
      {
        domain: dto.domain,
        exercise_type: dto.exercise_type,
        context_id: dto.context_id,
        grammar_knowledge_id: dto.grammar_knowledge_id,
        cefr_level: dto.cefr_level,
      },
      dto.question_count,
    );
  }

  /**
   * Submit answer trong remedial session
   *
   * POST /practice/remedial/submit
   *
   * SECURITY: Server-side grading - KHÔNG tin is_correct từ client
   */
  @Post('submit')
  async submitAnswer(
    @Query('userId') userId: string,
    @Body() dto: SubmitRemedialAnswerDto,
  ) {
    return this.remedialService.submitAnswer(
      userId,
      dto.session_id,
      dto.question_id,
      dto.user_answer,
      dto.time_spent_seconds,
    );
  }

  /**
   * Get session details
   *
   * GET /practice/remedial/session/:sessionId
   */
  @Get('session/:sessionId')
  async getSession(
    @Query('userId') userId: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.remedialService.getSession(userId, sessionId);
  }
}
