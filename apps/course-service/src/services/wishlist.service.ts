/**
 * @file wishlist.service.ts
 * @description Service quản lý danh sách khóa học yêu thích của học viên
 */

import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { Wishlist, WishlistModel } from '@apps/course-service/src/schemas/wishlist.schema';

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);

  constructor(
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
  ) {}

  async getWishlist(userId: string) {
    if (!userId) {
      return {
        user_id: '',
        items: [],
        total_items: 0,
      };
    }
    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }
    return wishlist;
  }

  async addToWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích');
    }
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thêm vào danh sách yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existing = wishlist.items.find((item) => item.course_id === cId || item.course_id === courseId);
    if (!existing) {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || 'LingoSphere Academic Team',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        level: course.level,
        added_at: new Date(),
      });
      wishlist.total_items = wishlist.items.length;
      await wishlist.save();
    }
    return wishlist;
  }

  async removeFromWishlist(userId: string, courseId: string) {
    const wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      throw new NotFoundException('Không tìm thấy danh sách yêu thích');
    }

    wishlist.items = wishlist.items.filter((item) => item.course_id !== courseId);
    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return wishlist;
  }

  async toggleWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích');
    }
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thao tác yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existingIndex = wishlist.items.findIndex((item) => item.course_id === cId || item.course_id === courseId);
    let isWishlisted = false;

    if (existingIndex > -1) {
      wishlist.items.splice(existingIndex, 1);
      isWishlisted = false;
    } else {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || 'LingoSphere Academic Team',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        level: course.level,
        added_at: new Date(),
      });
      isWishlisted = true;
    }

    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return { is_wishlisted: isWishlisted, wishlist };
  }
}
