// Module cấu hình các thành phần controllers, providers và schemas cho course-service.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { CourseServiceController } from '@apps/course-service/src/course-service.controller';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { CourseService } from '@apps/course-service/src/services/course.service';
import { LessonService } from '@apps/course-service/src/services/lesson.service';
import { QuizService } from '@apps/course-service/src/services/quiz.service';
import { CartService } from '@apps/course-service/src/services/cart.service';
import { WishlistService } from '@apps/course-service/src/services/wishlist.service';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import { CourseReviewService } from '@apps/course-service/src/services/course-review.service';
import { CourseNoteService } from '@apps/course-service/src/services/course-note.service';
import { CourseQnAService } from '@apps/course-service/src/services/course-qna.service';
import { RoadmapService } from '@apps/course-service/src/services/roadmap.service';
import { CourseEventConsumer } from '@apps/course-service/src/services/course-event.consumer';
import { configOptions } from '@libs/config/configuration';
import { COURSE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyModule, OutboxModule, RabbitMQModule, RedisModule } from '@libs/common/src';

import { Course, CourseSchema } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleSchema } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonSchema } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionSchema } from '@apps/course-service/src/schemas/lesson-question.schema';
import { Cart, CartSchema } from '@apps/course-service/src/schemas/cart.schema';
import { Wishlist, WishlistSchema } from '@apps/course-service/src/schemas/wishlist.schema';
import { CourseReview, CourseReviewSchema } from '@apps/course-service/src/schemas/course-review.schema';
import { CourseNote, CourseNoteSchema } from '@apps/course-service/src/schemas/course-note.schema';
import { CourseQnA, CourseQnASchema } from '@apps/course-service/src/schemas/course-qna.schema';
import { CourseEnrollment, CourseEnrollmentSchema } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { LearningRoadmap, LearningRoadmapSchema } from '@apps/course-service/src/schemas/learning-roadmap.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [COURSE_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: Course.name, schema: CourseSchema },
      { name: CourseModule.name, schema: CourseModuleSchema },
      { name: CourseLesson.name, schema: CourseLessonSchema },
      { name: LessonQuestion.name, schema: LessonQuestionSchema },
      { name: Cart.name, schema: CartSchema },
      { name: Wishlist.name, schema: WishlistSchema },
      { name: CourseReview.name, schema: CourseReviewSchema },
      { name: CourseNote.name, schema: CourseNoteSchema },
      { name: CourseQnA.name, schema: CourseQnASchema },
      { name: CourseEnrollment.name, schema: CourseEnrollmentSchema },
      { name: LearningRoadmap.name, schema: LearningRoadmapSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
    IdempotencyModule,
  ],
  controllers: [CourseServiceController],
  providers: [
    CourseService,
    LessonService,
    QuizService,
    CartService,
    WishlistService,
    EnrollmentService,
    CourseReviewService,
    CourseNoteService,
    CourseQnAService,
    RoadmapService,
    CourseServiceService,
    CourseEventConsumer,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'course'),
      inject: [ConfigService],
    },
  ],
  exports: [
    CourseService,
    LessonService,
    QuizService,
    CartService,
    WishlistService,
    EnrollmentService,
    CourseReviewService,
    CourseNoteService,
    CourseQnAService,
    RoadmapService,
    CourseServiceService,
  ],
})
export class CourseServiceModule {}
