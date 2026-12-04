// Service quản lý hồ sơ hiệu chuẩn đo lường khóa học và tổng hợp báo cáo điểm số.

import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { IUser, isStaffRole } from '@libs/common/src';
import { CourseMeasurementProfile } from '../schemas/course-measurement-profile.schema';
import { CourseTestSession } from '../schemas/course-test-session.schema';
import { CalibrationProfile, buildCourseMeasurementReport, measurementBlueprint, sameBlueprint, validateCalibration } from './course-measurement.util';

@Injectable()
export class CourseMeasurementService {
  constructor(
    @InjectModel(CourseMeasurementProfile.name) private readonly profiles: Model<any>,
    @InjectModel(CourseTestSession.name) private readonly sessions: Model<any>,
  ) {}
  async publish(actor: IUser, input: CalibrationProfile) {
    if (actor?.role !== 'ADMIN') throw new ForbiddenException('Chỉ admin được đăng ký hiệu chuẩn đã thẩm định');
    validateCalibration(input);
    try {
      return await this.profiles.create({ name: input.name.trim(), version: input.version.trim(), comparison_group: input.comparison_group,
        blueprint: input.blueprint, validation: input.validation, curves: input.curves, approved_by: actor.user_id, approved_at: new Date() });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) throw new BadRequestException('Tên và phiên bản hiệu chuẩn đã tồn tại. Hãy tạo phiên bản mới');
      throw error;
    }
  }
  list(actor: IUser) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException('Cần quyền giảng viên');
    return this.profiles.find().sort({ createdAt: -1 }).limit(200).lean();
  }
  async freeze(snapshot: any) {
    const id = snapshot.measurement_profile_id;
    if (!id) return snapshot;
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID hiệu chuẩn trong cấu hình bài kiểm tra không hợp lệ');
    const profile: any = await this.profiles.findById(id).lean();
    if (!profile || !sameBlueprint(profile.blueprint, measurementBlueprint(snapshot)) || profile.comparison_group !== snapshot.comparison_group)
      return { ...snapshot, measurement_warning: 'Hồ sơ hiệu chuẩn không khớp cấu trúc/nhóm đề. Kết quả nội bộ vẫn được chấm, chưa ước tính TOEIC.' };
    return { ...snapshot, measurement_profile: profile };
  }
  async report(progress: any) {
    if (!progress) throw new NotFoundException('Không tìm thấy tiến độ khóa học');
    const sessions = await this.sessions.find({ user_id: progress.user_id, course_id: progress.course_id, status: 'SUBMITTED' })
      .select('_id test_type started_at submitted_at status result assessment_snapshot').lean();
    return buildCourseMeasurementReport(progress.toObject ? progress.toObject() : progress, sessions);
  }
  async hasAssessments(userId: string, courseId: string) {
    return !!await this.sessions.exists({ user_id: userId, course_id: courseId });
  }
  async summaries(progresses: any[]) {
    if (!progresses.length) return new Map<string, any>();
    const rows = await this.sessions.find({ status: 'SUBMITTED', user_id: { $in: progresses.map(p => p.user_id) }, course_id: { $in: progresses.map(p => p.course_id) } })
      .select('_id user_id course_id test_type started_at submitted_at status result assessment_snapshot').lean();
    return new Map(progresses.map(progress => {
      const report = buildCourseMeasurementReport(progress.toObject ? progress.toObject() : progress, rows.filter(row => row.user_id === progress.user_id && row.course_id === progress.course_id));
      return [`${progress.course_id}:${progress.user_id}`, { internal_delta: report.internal.delta, comparable: report.internal.comparable,
        baseline_internal: report.internal.baseline?.score ?? null, latest_internal: report.internal.latest?.score ?? null,
        toeic: report.toeic.rows }];
    }));
  }
}
