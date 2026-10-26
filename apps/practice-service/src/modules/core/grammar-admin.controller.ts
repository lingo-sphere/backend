import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IpaAdminQueryDto, IpaRevisionDto, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SaveGrammarQuestionDto, SaveGrammarTopicDto } from './dto/grammar-admin.dto';
import { GrammarAdminService } from './services/grammar-admin.service';
@Controller('practice/admin/grammar')
export class GrammarAdminController {
  constructor(private readonly service: GrammarAdminService) {}
  private kind(kind: string): 'topics' | 'questions' { if (kind !== 'topics' && kind !== 'questions') throw new BadRequestException('Tài nguyên Grammar không hợp lệ'); return kind; }
  @Get('tree') tree() { return this.service.tree(); }
  @Get(':kind') list(@Param('kind') kind: string, @Query() query: IpaAdminQueryDto) { return this.kind(kind) === 'topics' ? this.service.listTopics(query) : this.service.listQuestions(query); }
  @Get(':kind/:id') detail(@Param('kind') kind: string, @Param('id') id: string, @Query('trash') trash?: string) { return this.service.detail(this.kind(kind), id, trash === 'true'); }
  @Post('topics') createTopic(@Body() body: SaveGrammarTopicDto) { return this.service.saveTopic(null, body); }
  @Put('topics/:id') updateTopic(@Param('id') id: string, @Body() body: SaveGrammarTopicDto) { return this.service.saveTopic(id, body); }
  @Post('questions') createQuestion(@Body() body: SaveGrammarQuestionDto, @Query('creatorId') creatorId?: string) { return this.service.saveQuestion(null, body, creatorId); }
  @Put('questions/:id') updateQuestion(@Param('id') id: string, @Body() body: SaveGrammarQuestionDto) { return this.service.saveQuestion(id, body); }
  @Delete(':kind/:id') remove(@Param('kind') kind: string, @Param('id') id: string, @Query('revision') revision: string) { return this.service.removeOrRestore(this.kind(kind), id, validatedInput(IpaRevisionDto, { expected_revision: revision === undefined ? NaN : Number(revision) }).expected_revision, false); }
  @Post(':kind/:id/restore') restore(@Param('kind') kind: string, @Param('id') id: string, @Body() body: IpaRevisionDto) { return this.service.removeOrRestore(this.kind(kind), id, validatedInput(IpaRevisionDto, body).expected_revision, true); }
}
