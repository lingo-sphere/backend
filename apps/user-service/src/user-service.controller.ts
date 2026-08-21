import { Body, Controller, Get, Headers, Param, Post, Put } from '@nestjs/common';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { AddXpDto } from '@apps/user-service/src/dto/update-gamification.dto';

@Controller('users')
export class UserServiceController {
  constructor(private readonly userServiceService: UserServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.userServiceService.getHello();
  }

  @Post('internal/create-profile')
  async createProfile(@Body() dto: CreateUserProfileDto) {
    return this.userServiceService.createProfile(dto);
  }

  @Get('profile/:userId')
  async getProfile(@Param('userId') userId: string, @Headers('x-user-email') userEmail?: string) {
    return this.userServiceService.getProfile(userId, userEmail);
  }

  @Put('profile/:userId')
  async updateProfile(@Param('userId') userId: string, @Body() dto: UpdateUserProfileDto) {
    return this.userServiceService.updateProfile(userId, dto);
  }

  @Get('settings/:userId')
  async getSettings(@Param('userId') userId: string) {
    return this.userServiceService.getSettings(userId);
  }

  @Put('settings/:userId')
  async updateSettings(@Param('userId') userId: string, @Body() dto: UpdateUserSettingsDto) {
    return this.userServiceService.updateSettings(userId, dto);
  }

  @Get('gamification/:userId')
  async getGamification(@Param('userId') userId: string) {
    return this.userServiceService.getGamification(userId);
  }

  @Post('gamification/:userId/xp')
  async addXp(@Param('userId') userId: string, @Body() dto: AddXpDto) {
    return this.userServiceService.addXp(userId, dto.xp_amount);
  }
}
