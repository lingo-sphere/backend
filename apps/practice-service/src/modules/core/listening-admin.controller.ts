import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SaveListeningAdminDto } from './dto/listening-admin.dto';
import { ListeningAdminService } from './services/listening-admin.service';

@Controller('practice/admin/listening')
export class ListeningAdminController {
  constructor(private readonly service: ListeningAdminService) {}
  @Get(':type') list(@Param('type') type: string, @Query() query: IpaAdminQueryDto) { return this.service.list(type, query); }
  @Get(':type/:id') detail(@Param('type') type: string, @Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(type, id, trash === 'true'); }
  @Post(':type') create(@Param('type') type: string, @Body() body: SaveListeningAdminDto, @Query('creatorId') creatorId?: string) { return this.service.save(type, null, body, creatorId); }
  @Put(':type/:id') update(@Param('type') type: string, @Param('id') id: string, @Body() body: SaveListeningAdminDto) { return this.service.save(type, id, body); }
  @Delete(':type/:id') remove(@Param('type') type: string, @Param('id') id: string, @Query('revision') revision: string) { return this.service.removeOrRestore(type, id, validatedInput(IpaRevisionDto, { expected_revision: revision === undefined ? NaN : Number(revision) }).expected_revision, false); }
  @Post(':type/:id/restore') restore(@Param('type') type: string, @Param('id') id: string, @Body() body: IpaRevisionDto) { return this.service.removeOrRestore(type, id, validatedInput(IpaRevisionDto, body).expected_revision, true); }
}
