import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { CreateCourseDto, UpdateCourseDto } from '@apps/course-service/src/dto/create-course.dto';
import { CreateLessonDto, CreateModuleDto, UpdateLessonDto } from '@apps/course-service/src/dto/module-lesson.dto';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('courses')
export class CourseServiceController {
  constructor(private readonly courseServiceService: CourseServiceService) {}

  @ResponseMessage('Tạo khóa học thành công')
  @Post()
  async createCourse(@Body() dto: CreateCourseDto, @User() user: IUser) {
    return this.courseServiceService.createCourse(dto, user?.user_id);
  }

  @ResponseMessage('Lấy danh sách khóa học thành công')
  @Get()
  async getAllCourses(@Query('category') category?: string, @Query('targetScore') targetScore?: number) {
    return this.courseServiceService.getAllCourses(category, targetScore);
  }

  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get(':id')
  async getCourseById(@Param('id') id: string) {
    return this.courseServiceService.getCourseById(id);
  }

  @ResponseMessage('Lấy cấu trúc chương trình học của khóa học thành công')
  @Get(':id/curriculum')
  async getCourseCurriculum(@Param('id') id: string) {
    return this.courseServiceService.getCourseCurriculum(id);
  }

  @ResponseMessage('Cập nhật khóa học thành công')
  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.courseServiceService.updateCourse(id, dto);
  }

  @ResponseMessage('Xóa khóa học thành công')
  @Delete(':id')
  async deleteCourse(@Param('id') id: string) {
    return this.courseServiceService.deleteCourse(id);
  }

  // =========================================================================
  // MODULE (CHƯƠNG HỌC) ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo chương học thành công')
  @Post(':courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() dto: CreateModuleDto) {
    return this.courseServiceService.createModule(courseId, dto);
  }

  @ResponseMessage('Lấy danh sách chương học thành công')
  @Get(':courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string) {
    return this.courseServiceService.getCourseModules(courseId);
  }

  @ResponseMessage('Xóa chương học thành công')
  @Delete('modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.deleteModule(moduleId);
  }

  // =========================================================================
  // LESSON & VIDEO (BÀI HỌC & VIDEO BÀI GIẢNG) ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo bài học/video thành công')
  @Post(':courseId/modules/:moduleId/lessons')
  async createLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: CreateLessonDto,
  ) {
    return this.courseServiceService.createLesson(courseId, moduleId, dto);
  }

  @ResponseMessage('Lấy danh sách bài học của chương thành công')
  @Get('modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.getModuleLessons(moduleId);
  }

  @ResponseMessage('Lấy chi tiết bài học thành công')
  @Get('lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.getLessonById(lessonId);
  }

  @ResponseMessage('Cập nhật bài học/video thành công')
  @Put('lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() dto: UpdateLessonDto) {
    return this.courseServiceService.updateLesson(lessonId, dto);
  }

  @ResponseMessage('Xóa bài học thành công')
  @Delete('lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.deleteLesson(lessonId);
  }
}
