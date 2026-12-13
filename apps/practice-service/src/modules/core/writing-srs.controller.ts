import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { WritingSrsService } from './services/writing-srs.service';
@Controller('practice/writing/srs')
export class WritingSrsController {
  constructor(private readonly service: WritingSrsService) {}
  @Get('user/:userId') list(
    @Param('userId') user: string,
    @Query() query: Record<string, string>,
  ) {
    return this.service.list(user, query);
  }
  @Post('user/:userId/sync') sync(@Param('userId') user: string) {
    return this.service.sync(user);
  }
  @Get('user/:userId/targets/:id') detail(
    @Param('userId') user: string,
    @Param('id') id: string,
  ) {
    return this.service.detail(user, id);
  }
  @Post('user/:userId/targets/:id/start') start(
    @Param('userId') user: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.service.start(user, id, body);
  }
  @Patch('user/:userId/targets/:id/pause') pause(
    @Param('userId') user: string,
    @Param('id') id: string,
    @Body('paused') paused: boolean,
  ) {
    return this.service.pause(user, id, paused);
  }
  @Get('user/:userId/sessions/:id') session(
    @Param('userId') user: string,
    @Param('id') id: string,
  ) {
    return this.service.session(user, id);
  }
  @Post('user/:userId/sessions/:id/hint') hint(
    @Param('userId') user: string,
    @Param('id') id: string,
  ) {
    return this.service.hint(user, id);
  }
  @Post('internal/ingest') ingestExternal(@Body() body: Record<string, any>) {
    return this.service.ingestExternal(body as any);
  }
}
