/**
 * @file roadmap.service.ts
 * @description Service quản lý các lộ trình học tập, các chặng học và thuật toán đề xuất lộ trình phù hợp với học viên
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { LearningRoadmap, LearningRoadmapModel } from '@apps/course-service/src/schemas/learning-roadmap.schema';
import { CreateLearningRoadmapDto } from '@apps/course-service/src/dto/course/create-learning-roadmap.dto';

@Injectable()
export class RoadmapService {
  constructor(
    @InjectModel(LearningRoadmap.name) private readonly roadmapModel: LearningRoadmapModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
  ) {}

  private async generateUniqueSlug(title: string): Promise<string> {
    const baseSlug = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');

    let slug = baseSlug;
    let counter = 1;

    while (await this.roadmapModel.collection.findOne({ slug })) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    return slug;
  }

  async createRoadmap(dto: CreateLearningRoadmapDto) {
    const slug = dto.slug || (await this.generateUniqueSlug(dto.title));
    const created = await this.roadmapModel.create({
      ...dto,
      slug,
      is_published: dto.is_published !== undefined ? dto.is_published : true,
    });
    return created;
  }

  async getAllRoadmaps(query?: { skills_focus?: string; target_score?: number }) {
    const filter: Record<string, unknown> = { is_published: true };
    if (query?.skills_focus) filter.skills_focus = query.skills_focus;
    if (query?.target_score) filter.target_score = { $gte: Number(query.target_score) };
    return this.roadmapModel.find(filter).sort({ target_score: 1, created_at: -1 }).exec();
  }

  async getRoadmapById(id: string) {
    const isObjectId = Types.ObjectId.isValid(id);
    const filter = isObjectId ? { $or: [{ _id: id }, { slug: id }] } : { slug: id };
    const roadmap = await this.roadmapModel.findOne(filter).exec();
    if (!roadmap) {
      throw new NotFoundException(`Không tìm thấy lộ trình cho ID: ${id}`);
    }

    const courseIds = (roadmap.stages || []).map((s) => s.course_id).filter(Boolean);
    const courses = await this.courseModel
      .find({ _id: { $in: courseIds } }, 'title slug thumbnail_url price discount_price target_score skills category')
      .exec();

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

    interface StageItem {
      course_id?: string;
      toObject?: () => Record<string, unknown>;
    }

    const populatedStages = (roadmap.stages || []).map((st: StageItem) => ({
      ...(st && typeof st.toObject === 'function' ? st.toObject() : st),
      course: st.course_id ? (courseMap.get(st.course_id) || null) : null,
    }));

    return {
      ...roadmap.toObject(),
      stages: populatedStages,
    };
  }

  async updateRoadmap(id: string, dto: Partial<CreateLearningRoadmapDto>) {
    const updated = await this.roadmapModel.findByIdAndUpdate(id, { $set: dto }, { new: true });
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy lộ trình: ${id}`);
    }
    return updated;
  }

  async deleteRoadmap(id: string) {
    const deleted = await this.roadmapModel.deleteOne({ _id: id });
    if (deleted.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy lộ trình cho ID: ${id}`);
    }
    return { message: 'Đã xóa vĩnh viễn lộ trình thành công' };
  }

  async getRecommendedRoadmap(query: {
    total_score?: number;
    listening_score?: number;
    reading_score?: number;
    speaking_score?: number;
    writing_score?: number;
    skills_type?: string;
  }) {
    const totalScore = Number(query.total_score || 0);
    const skillsType = (query.skills_type || '2SKILLS').toUpperCase();

    const candidateRoadmaps = await this.roadmapModel
      .find({
        is_published: true,
        skills_focus: skillsType,
        min_entry_score: { $lte: totalScore },
        max_entry_score: { $gte: totalScore },
      })
      .sort({ target_score: 1 })
      .exec();

    const selectedRoadmap = candidateRoadmaps[0] || null;

    let stagesWithCourses: unknown[] = [];
    let individualCourses: unknown[] = [];

    if (selectedRoadmap && selectedRoadmap.stages && selectedRoadmap.stages.length > 0) {
      const courseIds = selectedRoadmap.stages.map((s) => s.course_id);
      const courses = await this.courseModel
        .find({ _id: { $in: courseIds }, is_published: true })
        .exec();

      const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

      interface StageItem {
        course_id?: string;
        toObject?: () => Record<string, unknown>;
      }

      stagesWithCourses = selectedRoadmap.stages.map((s: StageItem) => ({
        ...(s && typeof s.toObject === 'function' ? s.toObject() : s),
        course: s.course_id ? (courseMap.get(s.course_id) || null) : null,
      }));

      individualCourses = courses;
    } else {
      individualCourses = await this.courseModel
        .find({ is_published: true, approval_status: 'PUBLISHED' })
        .sort({ target_score: 1 })
        .limit(6)
        .exec();
    }

    const weakSkills: string[] = [];
    if (query.listening_score && Number(query.listening_score) < 250) weakSkills.push('LISTENING');
    if (query.reading_score && Number(query.reading_score) < 250) weakSkills.push('READING');
    if (query.speaking_score && Number(query.speaking_score) < 120) weakSkills.push('SPEAKING');
    if (query.writing_score && Number(query.writing_score) < 120) weakSkills.push('WRITING');

    return {
      recommended_roadmap: selectedRoadmap
        ? {
            ...(selectedRoadmap.toObject ? selectedRoadmap.toObject() : selectedRoadmap),
            stages: stagesWithCourses,
            savings_percentage: 25,
          }
        : null,
      individual_courses: individualCourses,
      assessment_summary: {
        baseline_total: totalScore,
        target_goal: selectedRoadmap?.target_score ?? (totalScore > 0 ? Math.min(totalScore + 200, 990) : 650),
        estimated_study_months: stagesWithCourses.length > 0 ? stagesWithCourses.length * 2 : 3,
        weak_skills: weakSkills,
        skills_type: skillsType,
      },
    };
  }
}
