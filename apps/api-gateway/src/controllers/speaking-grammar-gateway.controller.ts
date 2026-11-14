import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { IsString, Matches } from 'class-validator';
import { IncomingHttpHeaders } from 'http';
import { IUser, User } from '@libs/common/src';
import type { SpeakingGrammarEvidence } from '@libs/common/src/utils/speaking-grammar.util';
import { ApiGatewayService } from '../api-gateway.service';

export class StartSpeakingGrammarRequestDto {
  @IsString() @Matches(/^[a-zA-Z0-9_-]{8,100}$/) session_key: string;
}
interface Topic {
  _id: string;
  code: string;
  name_en: string;
  name_vi?: string;
  cefr_level: string;
  total_questions: number;
  is_unlocked: boolean;
}
type Source = SpeakingGrammarEvidence;
const unwrap = <T>(response: unknown): T =>
  response && typeof response === 'object' && 'data' in response
    ? (response as { data: T }).data
    : (response as T);

@Controller('practice/speaking/attempts')
export class SpeakingGrammarGatewayController {
  protected readonly kind: 'SPEAKING' | 'WRITING' = 'SPEAKING';
  constructor(private readonly gateway: ApiGatewayService) {}
  private get sourcePath() {
    return this.kind === 'WRITING'
      ? 'writing/submissions'
      : 'speaking/attempts';
  }

  private async resolve(
    attemptId: string,
    user: IUser,
    headers: IncomingHttpHeaders,
  ) {
    if (!/^[a-f\d]{24}$/i.test(attemptId))
      throw new BadRequestException('Mã bài nguồn không hợp lệ');
    const source = unwrap<Source>(
      await this.gateway.forwardRequest(
        'practice',
        'GET',
        `/practice/${
          this.sourcePath
        }/${attemptId}/grammar-remediation/${encodeURIComponent(user.user_id)}`,
        undefined,
        headers,
      ),
    );
    if (
      source.attempt_id !== attemptId ||
      (source.source_kind || 'SPEAKING') !== this.kind ||
      !Array.isArray(source.issues)
    )
      throw new BadGatewayException('Nguồn lỗi không hợp lệ');
    const topics = source.issues.some((i) => i.target)
      ? unwrap<Topic[]>(
          await this.gateway.forwardRequest(
            'practice',
            'GET',
            `/practice/grammar/topics?userId=${encodeURIComponent(
              user.user_id,
            )}`,
            undefined,
            headers,
          ),
        )
      : [];
    if (!Array.isArray(topics))
      throw new BadGatewayException('Không đọc được chủ điểm Grammar');
    // Re-check publication and stored links; a registry entry alone cannot publish a theory.
    const slugs = [
      ...new Set(
        source.issues.flatMap((i) =>
          i.target?.theory_slug ? [i.target.theory_slug] : [],
        ),
      ),
    ];
    const theories = new Map<string, { available: boolean; links: string[] }>();
    await Promise.all(
      slugs.map(async (slug) => {
        try {
          const theory = unwrap<{
            slug: string;
            practice_links?: Array<{ topic_code: string }>;
          }>(
            await this.gateway.forwardRequest(
              'vocabulary',
              'GET',
              `/vocabulary/grammar-points/by-slug/${encodeURIComponent(slug)}`,
              undefined,
              headers,
            ),
          );
          theories.set(slug, {
            available: theory?.slug === slug,
            links: (theory?.practice_links || []).map((l) => l.topic_code),
          });
        } catch {
          theories.set(slug, { available: false, links: [] });
        }
      }),
    );
    return {
      ...source,
      issues: source.issues.map((issue) => {
        const matches = issue.target
          ? topics.filter((t) => t.code === issue.target.topic_code)
          : [];
        const topic = matches.length === 1 ? matches[0] : null;
        const theory = issue.target?.theory_slug
          ? theories.get(issue.target.theory_slug)
          : null;
        const theoryAvailable = Boolean(
          theory?.available && theory.links.includes(issue.target!.topic_code),
        );
        // A deleted or changed reviewed theory link blocks this mapped route.
        const availability = !issue.target
          ? issue.mapping_status
          : !topic
          ? 'CONTENT_UNAVAILABLE'
          : issue.target.theory_slug && !theoryAvailable
          ? 'THEORY_UNAVAILABLE'
          : !topic.is_unlocked
          ? 'LOCKED'
          : topic.total_questions < 10
          ? 'INSUFFICIENT_QUESTIONS'
          : 'READY';
        return {
          ...issue,
          topic,
          theory_available: theoryAvailable,
          availability,
        };
      }),
    };
  }

  @Get(':attemptId/grammar-remediation')
  get(
    @Param('attemptId') attemptId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.resolve(attemptId, user, headers);
  }

  @Post(':attemptId/grammar-remediation/:issueId/sessions')
  async start(
    @Param('attemptId') attemptId: string,
    @Param('issueId') issueId: string,
    @Body() body: StartSpeakingGrammarRequestDto,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (
      !/^[a-f\d]{24}$/i.test(issueId) ||
      !/^[a-zA-Z0-9_-]{8,100}$/.test(body.session_key || '')
    )
      throw new BadRequestException('Yêu cầu mở bài luyện không hợp lệ');
    const resolved = await this.resolve(attemptId, user, headers),
      issue = resolved.issues.find((i) => i.issue_id === issueId);
    if (!issue?.target || !issue.topic)
      throw new NotFoundException('Chưa có bài luyện phù hợp với lỗi này');
    if (issue.availability === 'LOCKED')
      throw new ForbiddenException('Cấp độ bài luyện chưa được mở khóa');
    if (issue.availability !== 'READY')
      throw new BadRequestException(
        'Bài luyện hoặc liên kết lý thuyết hiện chưa sẵn sàng',
      );
    const result = unwrap<{
      session_id: string;
      grammar_knowledge_id: string;
      total_questions: number;
      speaking_grammar_source?: {
        source_kind?: 'SPEAKING' | 'WRITING';
        attempt_id: string;
        issue_id: string;
      };
    }>(
      await this.gateway.forwardRequest(
        'practice',
        'POST',
        `/practice/${
          this.sourcePath
        }/${attemptId}/grammar-remediation/${issueId}/sessions/${encodeURIComponent(
          user.user_id,
        )}`,
        { session_key: body.session_key, topic_code: issue.target.topic_code },
        headers,
      ),
    );
    if (
      !result?.session_id ||
      result.grammar_knowledge_id !== issue.topic._id ||
      result.total_questions !== 10 ||
      (result.speaking_grammar_source?.source_kind || 'SPEAKING') !==
        this.kind ||
      result.speaking_grammar_source?.attempt_id !== attemptId ||
      result.speaking_grammar_source?.issue_id !== issueId
    )
      throw new BadGatewayException('Phiên luyện không khớp bài nguồn');
    return result;
  }
}

@Controller('practice/writing/submissions')
export class WritingGrammarGatewayController extends SpeakingGrammarGatewayController {
  protected readonly kind = 'WRITING' as const;
  constructor(gateway: ApiGatewayService) {
    super(gateway);
  }
}
