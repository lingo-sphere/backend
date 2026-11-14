import { BadGatewayException, BadRequestException, Body, Controller, ForbiddenException, Get, Headers, NotFoundException, Param, Post } from '@nestjs/common';
import { IsString, Matches } from 'class-validator';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '../api-gateway.service';
import { IUser, User } from '@libs/common/src';

export class StartTheoryPracticeDto {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,99}$/)
  topic_code: string;

  @IsString() @Matches(/^[a-zA-Z0-9_-]{8,100}$/)
  session_key: string;
}

interface TheoryLink { topic_code: string; scope_vi?: string; scope_en?: string }
interface Theory { slug: string; practice_links?: TheoryLink[] }
interface PracticeTopic {
  _id: string; code: string; cefr_level: string;
  total_questions: number; is_unlocked: boolean;
  name_en: string; name_vi?: string;
}

// Theory and practice live in separate services. Resolve the reviewed, stored code
// server-side before creating a session; never infer a topic from titles or levels.
@Controller('practice/grammar/theory')
export class GrammarTheoryGatewayController {
  constructor(private readonly gateway: ApiGatewayService) {}

  private unwrap<T>(response: unknown): T {
    return response && typeof response === 'object' && 'data' in response
      ? (response as { data: T }).data : response as T;
  }

  private async resolve(slug: string, user: IUser, headers: IncomingHttpHeaders) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new BadRequestException('Slug lý thuyết không hợp lệ');
    const theory = this.unwrap<Theory>(await this.gateway.forwardRequest(
      'vocabulary', 'GET', `/vocabulary/grammar-points/by-slug/${encodeURIComponent(slug)}`, undefined, headers,
    ));
    if (!theory || theory.slug !== slug) throw new NotFoundException('Không tìm thấy cấu trúc lý thuyết');
    const links = theory.practice_links ?? [];
    if (!Array.isArray(links) || links.some(link => !link || !/^[A-Z][A-Z0-9_]{1,99}$/.test(link.topic_code)) || new Set(links.map(link => link.topic_code)).size !== links.length)
      throw new BadGatewayException('Liên kết bài luyện của cấu trúc chưa hợp lệ');
    if (!links.length) return { theory_slug: slug, links: [] };
    const topics = this.unwrap<PracticeTopic[]>(await this.gateway.forwardRequest(
      'practice', 'GET', `/practice/grammar/topics?userId=${encodeURIComponent(user.user_id)}`, undefined, headers,
    ));
    if (!Array.isArray(topics)) throw new BadGatewayException('Không đọc được danh sách chủ điểm luyện tập');
    return {
      theory_slug: slug,
      links: links.map(link => {
        const matches = topics.filter(topic => topic.code === link.topic_code);
        return { topic_code: link.topic_code, scope_vi: link.scope_vi, scope_en: link.scope_en, topic: matches.length === 1 ? matches[0] : null };
      }),
    };
  }

  @Get(':slug/topics')
  getTargets(@Param('slug') slug: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.resolve(slug, user, headers);
  }

  @Post(':slug/sessions')
  async start(@Param('slug') slug: string, @Body() body: StartTheoryPracticeDto, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const resolved = await this.resolve(slug, user, headers);
    const link = resolved.links.find(item => item.topic_code === body.topic_code);
    if (!link) throw new BadRequestException('Bài luyện không thuộc cấu trúc lý thuyết này');
    const topic = link.topic;
    if (!topic) throw new NotFoundException('Bài luyện tương ứng hiện chưa được xuất bản');
    if (!topic.is_unlocked) throw new ForbiddenException('Cấp độ của bài luyện này chưa được mở khóa');
    if (topic.total_questions < 6) throw new BadRequestException('Bài luyện cần ít nhất 6 câu hỏi đã xuất bản');
    const session = this.unwrap<{ grammar_knowledge_id: string; session_id: string }>(await this.gateway.forwardRequest(
      'practice', 'POST', `/practice/grammar/sessions?userId=${encodeURIComponent(user.user_id)}`,
      { grammar_knowledge_id: topic._id, cefr_level: topic.cefr_level, question_count: 10, session_key: body.session_key }, headers,
    ));
    if (!session?.session_id || session.grammar_knowledge_id !== topic._id) throw new BadGatewayException('Phiên luyện không khớp chủ điểm đã chọn');
    return session;
  }
}
