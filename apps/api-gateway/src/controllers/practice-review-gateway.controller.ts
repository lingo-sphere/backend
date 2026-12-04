import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { IUser, Roles, User, UserRole } from '@libs/common/src';
import { ApiGatewayService } from '../api-gateway.service';

@Controller('practice')
export class PracticeReviewGatewayController {
  constructor(private readonly gateway: ApiGatewayService) {}

  // The internal JWT guard uses the gateway actor headers. Never forward
  // client-supplied actor claims or let this request become internal_service.
  private actorHeaders(headers: IncomingHttpHeaders, actor: IUser): IncomingHttpHeaders {
    if (!actor?.user_id || !actor.role) throw new UnauthorizedException();
    return {
      ...headers,
      'x-user-id': actor.user_id,
      'x-user-email': actor.email || '',
      'x-user-role': actor.role,
    };
  }
  @Get('grading-jobs/:skill')
  gradingJobs(@Param('skill') skill: string, @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.gateway.forwardRequest('practice', 'GET', `/practice/grading-jobs/${encodeURIComponent(skill)}`, undefined, this.actorHeaders(headers, actor));
  }
  @Post('grading-jobs/:skill/:id/:action')
  gradingJobAction(@Param('skill') skill: string, @Param('id') id: string, @Param('action') action: string,
    @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    if (!['retry', 'support'].includes(action)) throw new UnauthorizedException();
    return this.gateway.forwardRequest('practice', 'POST', `/practice/grading-jobs/${encodeURIComponent(skill)}/${encodeURIComponent(id)}/${action}`, {}, this.actorHeaders(headers, actor));
  }
  @Get('review-results/:skill/:id')
  own(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}`,
      undefined,
      this.actorHeaders(headers, actor),
    );
  }
  @Post('review-results/:skill/:id/request')
  request(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/request`,
      body,
      this.actorHeaders(headers, actor),
    );
  }
  @Get('review-results/:skill/:id/submission')
  submission(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/submission`,
      undefined,
      this.actorHeaders(headers, actor),
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/submissions/:skill/:id/claim')
  claim(@Param('skill') skill: string, @Param('id') id: string, @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser, @Body() body: { release?: boolean; expected_revision?: number }) {
    return this.gateway.forwardRequest('practice', 'POST', `/practice/admin/submissions/${encodeURIComponent(skill)}/${encodeURIComponent(id)}/claim`,
      { release: body.release === true, expected_revision: body.expected_revision }, this.actorHeaders(headers, actor));
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/work-queue')
  workQueue(@Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.gateway.forwardRequest('practice', 'GET', '/practice/admin/work-queue', undefined, this.actorHeaders(headers, actor));
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/independent-queue')
  independentQueue(@Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.gateway.forwardRequest('practice', 'GET', '/practice/admin/independent-queue', undefined, this.actorHeaders(headers, actor));
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/grading-preview')
  preview(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.gateway.forwardRequest('practice', 'POST', '/practice/admin/grading-preview', body, this.actorHeaders(headers, actor));
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/submissions/:skill/:id/independent/:action')
  independentAssessment(@Param('skill') skill: string, @Param('id') id: string, @Param('action') action: string,
    @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.gateway.forwardRequest('practice', 'POST', `/practice/admin/submissions/${encodeURIComponent(skill)}/${encodeURIComponent(id)}/independent/${encodeURIComponent(action)}`,
      body, this.actorHeaders(headers, actor));
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/submissions/:skill')
  list(
    @Param('skill') skill: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}?${new URLSearchParams(query)}`,
      undefined,
      this.actorHeaders(headers, actor),
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/submissions/:skill/:id')
  detail(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}`,
      undefined,
      this.actorHeaders(headers, actor),
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/submissions/:skill/:id/review')
  review(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/review`,
      body,
      this.actorHeaders(headers, actor),
    );
  }
  @Roles(UserRole.ADMIN)
  @Post('admin/submission-requests/:skill/:id/retry')
  retry(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/admin/submission-requests/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/retry`,
      {},
      this.actorHeaders(headers, actor),
    );
  }
}
