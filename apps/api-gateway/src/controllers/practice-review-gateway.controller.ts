import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { Roles, UserRole } from '@libs/common/src';
import { ApiGatewayService } from '../api-gateway.service';

@Controller('practice')
export class PracticeReviewGatewayController {
  constructor(private readonly gateway: ApiGatewayService) {}
  @Get('review-results/:skill/:id')
  own(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}`,
      undefined,
      headers,
    );
  }
  @Post('review-results/:skill/:id/request')
  request(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/request`,
      body,
      headers,
    );
  }
  @Get('review-results/:skill/:id/submission')
  submission(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/review-results/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/submission`,
      undefined,
      headers,
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/submissions/:skill')
  list(
    @Param('skill') skill: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}?${new URLSearchParams(query)}`,
      undefined,
      headers,
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/submissions/:skill/:id')
  detail(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'GET',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}`,
      undefined,
      headers,
    );
  }
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/submissions/:skill/:id/review')
  review(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/admin/submissions/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/review`,
      body,
      headers,
    );
  }
  @Roles(UserRole.ADMIN)
  @Post('admin/submission-requests/:skill/:id/retry')
  retry(
    @Param('skill') skill: string,
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.gateway.forwardRequest(
      'practice',
      'POST',
      `/practice/admin/submission-requests/${encodeURIComponent(
        skill,
      )}/${encodeURIComponent(id)}/retry`,
      {},
      headers,
    );
  }
}
