import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SaveIpaExerciseDto } from './dto/ipa-admin.dto';
import { IpaAdminService } from './services/ipa-admin.service';

@Controller('practice/admin/ipa-exercises')
export class IpaAdminController {
  constructor(private readonly service: IpaAdminService) {}
  @Get() list(@Query() query: IpaAdminQueryDto) { return this.service.list(query); }
  @Get(':id') detail(@Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(id, trash === 'true'); }
  @Post() create(@Body() dto: SaveIpaExerciseDto, @Query('creatorId') creatorId?: string) { return this.service.save(null, dto, creatorId); }
  @Put(':id') update(@Param('id') id: string, @Body() dto: SaveIpaExerciseDto) { return this.service.save(id, dto); }
  @Delete(':id') remove(@Param('id') id: string, @Query('revision') revision: string) {
    const dto = validatedInput(IpaRevisionDto, { expected_revision: Number(revision) });
    return this.service.removeOrRestore(id, dto.expected_revision, false);
  }
  @Post(':id/restore') restore(@Param('id') id: string, @Body() dto: IpaRevisionDto) { return this.service.removeOrRestore(id, dto.expected_revision, true); }
}
