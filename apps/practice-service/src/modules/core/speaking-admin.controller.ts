import { SpeakingTargetQueryDto } from './dto/speaking-target-query.dto';
import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SpeakingTtsDto } from '@libs/common/src/dto/speaking-tts.dto';
import { SaveSpeakingAdminDto } from './dto/speaking-admin.dto';
import { SpeakingAdminService } from './services/speaking-admin.service';
@Controller('practice/admin/speaking')
export class SpeakingAdminController {
  constructor(private readonly service: SpeakingAdminService) {}
  @Get() list(@Query() query: IpaAdminQueryDto) { return this.service.list(query); }
  @Post('tts') tts(@Body() body: SpeakingTtsDto) { return this.service.tts(body); }
  @Get('target-options/:kind') targets(@Param('kind') kind: string, @Query() query: SpeakingTargetQueryDto) { return this.service.targetOptions(kind, query); }
  @Get(':id') detail(@Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(id, trash === 'true'); }
  @Post() create(@Body() body: SaveSpeakingAdminDto, @Query('creatorId') creatorId?: string) { return this.service.save(null, body, creatorId); }
  @Put(':id') update(@Param('id') id: string, @Body() body: SaveSpeakingAdminDto) { return this.service.save(id, body); }
  @Delete(':id') remove(@Param('id') id: string, @Query('revision') revision: string) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, { expected_revision: revision === undefined ? NaN : Number(revision) }).expected_revision, false); }
  @Post(':id/restore') restore(@Param('id') id: string, @Body() body: IpaRevisionDto) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, body).expected_revision, true); }
}
