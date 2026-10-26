import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SaveWritingAdminDto } from './dto/writing-admin.dto';
import { WritingAdminService } from './services/writing-admin.service';
@Controller('practice/admin/writing')
export class WritingAdminController {
  constructor(private readonly service: WritingAdminService) {}
  @Get() list(@Query() query: IpaAdminQueryDto) { return this.service.list(query); }
  @Get('grammar-options') grammarOptions() { return this.service.grammarOptions(); }
  @Get(':id') detail(@Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(id, trash === 'true'); }
  @Post() create(@Body() body: SaveWritingAdminDto, @Query('creatorId') creatorId?: string) { return this.service.save(null, body, creatorId); }
  @Put(':id') update(@Param('id') id: string, @Body() body: SaveWritingAdminDto) { return this.service.save(id, body); }
  @Delete(':id') remove(@Param('id') id: string, @Query('revision') revision: string) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, { expected_revision: revision === undefined ? NaN : Number(revision) }).expected_revision, false); }
  @Post(':id/restore') restore(@Param('id') id: string, @Body() body: IpaRevisionDto) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, body).expected_revision, true); }
}
