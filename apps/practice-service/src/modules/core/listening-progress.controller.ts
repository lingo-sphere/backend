import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ListeningPlaybackDto, SaveListeningProgressDto } from './dto/listening-progress.dto';
import { ListeningProgressService } from './services/listening-progress.service';

@Controller('practice/listening/progress')
export class ListeningProgressController {
  constructor(private readonly service: ListeningProgressService) {}
  @Post(':kind/:id/playback') playback(@Param('kind') kind: string, @Param('id') id: string, @Query('userId') userId: string, @Body() dto: ListeningPlaybackDto) {
    return this.service.playback(kind, id, userId, dto);
  }
  @Get() list(@Query('userId') userId?: string) {
    return this.service.list(userId);
  }
  @Get('history') history(
    @Query('userId') userId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('kind') kind?: string,
  ) {
    return this.service.history(userId, page === undefined ? 1 : Number(page), limit === undefined ? 20 : Number(limit), kind);
  }
  @Get(':kind/:id') get(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Query('userId') userId?: string,
  ) {
    return this.service.get(kind, id, userId);
  }
  @Put(':kind/:id') save(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Query('userId') userId: string,
    @Body() dto: SaveListeningProgressDto,
  ) {
    return this.service.save(kind, id, userId, dto);
  }
}
