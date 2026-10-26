import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { SaveListeningProgressDto } from './dto/listening-progress.dto';
import { ListeningProgressService } from './services/listening-progress.service';

@Controller('practice/listening/progress')
export class ListeningProgressController {
  constructor(private readonly service: ListeningProgressService) {}
  @Get() list(@Query('userId') userId?: string) {
    return this.service.list(userId);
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
