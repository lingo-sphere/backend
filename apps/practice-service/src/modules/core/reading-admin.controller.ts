import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SaveReadingAdminDto } from './dto/reading-admin.dto';
import { ReadingAdminService } from './services/reading-admin.service';
@Controller('practice/admin/reading')
export class ReadingAdminController {
  constructor(private readonly service: ReadingAdminService) {}
  @Get() list(@Query() query: IpaAdminQueryDto) { return this.service.list(query); }
  @Get('grammar-options') grammarOptions() { return this.service.grammarOptions(); }
  @Get(':id') detail(@Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(id, trash === 'true'); }
  @Post() create(@Body() body: SaveReadingAdminDto, @Query('creatorId') creatorId?: string) { return this.service.save(null, body, creatorId); }
  @Put(':id') update(@Param('id') id: string, @Body() body: SaveReadingAdminDto) { return this.service.save(id, body); }
  @Delete(':id') remove(@Param('id') id: string, @Query('revision') revision: string) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, { expected_revision: revision === undefined ? NaN : Number(revision) }).expected_revision, false); }
  @Post(':id/restore') restore(@Param('id') id: string, @Body() body: IpaRevisionDto) { return this.service.removeOrRestore(id, validatedInput(IpaRevisionDto, body).expected_revision, true); }
}
