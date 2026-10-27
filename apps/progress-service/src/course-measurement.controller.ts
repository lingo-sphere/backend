import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { IUser, JwtAuthGuard, User } from '@libs/common/src';
import { IsObject, IsString, MaxLength, MinLength } from 'class-validator';
import { CalibrationProfile } from './services/course-measurement.util';
import { CourseMeasurementService } from './services/course-measurement.service';

export class PublishCalibrationDto implements CalibrationProfile {
  @IsString() @MinLength(3) @MaxLength(150) name: string;
  @IsString() @MinLength(1) @MaxLength(50) version: string;
  @IsString() @MaxLength(100) comparison_group: string;
  @IsObject() blueprint: CalibrationProfile['blueprint'];
  @IsObject() validation: CalibrationProfile['validation'];
  @IsObject() curves: CalibrationProfile['curves'];
}
@UseGuards(JwtAuthGuard)
@Controller('progress/measurement-profiles')
export class CourseMeasurementController {
  constructor(private readonly measurements: CourseMeasurementService) {}
  @Get() list(@User() actor: IUser) { return this.measurements.list(actor); }
  @Post() publish(@User() actor: IUser, @Body() dto: PublishCalibrationDto) { return this.measurements.publish(actor, dto); }
}
